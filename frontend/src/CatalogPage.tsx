import { useCallback, useEffect, useRef, useState } from 'react';
import { api, ApiError, Item, Kind, MachineUse } from './api';
import { rupees } from './common';
import { kinds } from './fields';
import ItemForm from './ItemForm';
import Photo from './Photo';

const byOrder = (a: Item, b: Item) =>
  Number(a.position) - Number(b.position) || (a.id < b.id ? -1 : 1);

/** Asks before something is deleted for good. */
function AskDelete({ item, busy, onHide, onDelete, onClose }: {
  item: Item; busy: boolean; onHide: () => void; onDelete: () => void; onClose: () => void;
}) {
  const dialog = useRef<HTMLDialogElement>(null);
  useEffect(() => dialog.current?.showModal(), []);
  return (
    <dialog
      ref={dialog} className="ask" aria-labelledby="ask-title" aria-describedby="ask-text"
      onCancel={event => {
        event.preventDefault();
        if (!busy) {
          onClose();
        }
      }}
    >
      <h2 id="ask-title">Delete {item.name}?</h2>
      <p id="ask-text">
        It goes away for good and cannot be brought back. Bookings already made keep its name and price.
        {item.active && ' If it may come back, hide it from the app instead.'}
      </p>
      <div className="answers">
        <button className="outline" disabled={busy} onClick={onClose} autoFocus>Cancel</button>
        {item.active && <button className="outline" disabled={busy} onClick={onHide}>Hide instead</button>}
        <button className="danger solid" disabled={busy} onClick={onDelete}>{busy ? 'Please wait' : 'Delete'}</button>
      </div>
    </dialog>
  );
}

type Props = {
  kind: Kind;
  /** The status filter to start with: '', 'out', 'hidden' or 'todo'. */
  status: string;
  onLoggedOut: () => void;
};

export default function CatalogPage({ kind, status, onLoggedOut }: Props) {
  const info = kinds[kind];
  const shown = info.shown ?? { label: 'In the app', no: 'Hidden from the app' };
  const [all, setAll] = useState<Item[] | null>(null);
  const [use, setUse] = useState<MachineUse | null>(null);
  const [query, setQuery] = useState('');
  const [group, setGroup] = useState('');
  const [state, setState] = useState(status);
  const [open, setOpen] = useState<Item | 'new' | null>(null);
  const [asked, setAsked] = useState<Item | null>(null);
  const [saving, setSaving] = useState<string | null>(null);
  const [message, setMessage] = useState<{ text: string; bad?: boolean } | null>(null);

  const fail = useCallback(
    (error: unknown) => {
      if (!(error instanceof ApiError)) {
        throw error;
      }
      if (error.status === 401) {
        onLoggedOut();
      }
      setMessage({ text: error.message, bad: true });
    },
    [onLoggedOut],
  );
  const load = useCallback(() => {
    api.list(kind).then(setAll, fail);
    if (info.use) {
      api.machineUse().then(setUse, fail);
    }
  }, [fail, info, kind]);
  useEffect(() => {
    load();
  }, [load]);
  useEffect(() => {
    if (message && !message.bad) {
      const timer = setTimeout(() => setMessage(null), 4000);
      return () => clearTimeout(timer);
    }
  }, [message]);

  const rows = all ?? [];
  const inStock = (x: Item) => !info.stock || x[info.stock.key] === info.stock.yes;
  const priceLabel = info.fields.find(f => f.key === info.price)?.label;
  const words = query.trim().toLowerCase();
  const list = rows.filter(
    x =>
      `${x.name} ${info.note(x)}`.toLowerCase().includes(words) &&
      (!group || x.group === group) &&
      (!state || (state === 'hidden' ? !x.active : state === 'todo' ? !!info.todo?.open(x) : !inStock(x))),
  );
  const groups = [...new Set(rows.map(x => x.group).filter(g => g !== undefined))];

  const put = (item: Item) =>
    setAll(now => {
      if (kind === 'notices') {
        // Newest first, as from the server.
        return now && (now.some(x => x.id === item.id) ? now.map(x => (x.id === item.id ? item : x)) : [item, ...now]);
      }
      return now && [...now.filter(x => x.id !== item.id), item].sort(byOrder);
    });
  const flip = async (item: Item, key: string, text: string) => {
    setSaving(item.id);
    setMessage(null);
    try {
      put(await api.change(kind, item.id, { ...item, [key]: !item[key] }));
      setMessage({ text });
    } catch (error) {
      if (error instanceof ApiError && error.status === 409) {
        load();
      }
      fail(error);
    } finally {
      setSaving(null);
    }
  };

  const remove = async (item: Item) => {
    setSaving(item.id);
    setMessage(null);
    try {
      await api.remove(kind, item.id);
      setAll(now => now && now.filter(x => x.id !== item.id));
      setMessage({ text: `${item.name} deleted` });
    } catch (error) {
      load();
      fail(error);
    } finally {
      setSaving(null);
      setAsked(null);
    }
  };

  return (
    <main>
      <div className="page-head">
        <h1>{info.title}</h1>
        <button onClick={() => setOpen('new')} disabled={!all}>Add {info.one}</button>
      </div>
      {info.help && <p className="quiet">{info.help}</p>}
      {info.use && all && use && (
        <div className="counts use">
          {[
            { state: '', name: 'All machines', n: rows.length, note: `${rows.filter(x => x.active).length} in the app` },
            { state: 'out', name: 'Booked', n: rows.filter(x => !inStock(x)).length, note: `${rows.filter(x => use[x.id]?.now).length} on rent now` },
            { state: 'todo', name: 'Papers not checked', n: rows.filter(x => info.todo!.open(x)).length, note: 'Ownership and insurance' },
          ].map(x => (
            <button key={x.name} className="panel" aria-pressed={state === x.state} onClick={() => setState(x.state)}>
              {x.name}<strong>{x.n}</strong><small>{x.note}</small>
            </button>
          ))}
          <a className="panel" href="#rentals">Rent earned<strong>{rupees(Object.values(use).reduce((sum, x) => sum + x.earned, 0))}</strong><small>Returned rentals, without deposits</small></a>
        </div>
      )}
      <div className="filters">
        <input
          type="search"
          aria-label={`Search ${info.title}`}
          placeholder={`Search ${info.title.toLowerCase().replace('amc','AMC')}`}
          value={query}
          onChange={e => setQuery(e.target.value)}
        />
        {groups.length > 0 && (
          <select aria-label="Category" value={group} onChange={e => setGroup(e.target.value)}>
            <option value="">All categories</option>
            {groups.map(g => <option key={g}>{g}</option>)}
          </select>
        )}
        <select aria-label="Status" value={state} onChange={e => setState(e.target.value)}>
          <option value="">Any status</option>
          {info.stock && <option value="out">{info.stock.no}</option>}
          <option value="hidden">{shown.no}</option>
          {info.todo && <option value="todo">{info.todo.label}</option>}
        </select>
        <span className="count">{list.length} of {rows.length}</span>
      </div>
      <p role="status" className={message?.bad ? 'message bad' : 'message'}>{message?.text}</p>

      {all && list.length === 0 && (
        <p className="empty">
          {rows.length ? 'Nothing found. Try another word or status.' : `Nothing here yet. Use "Add ${info.one}" to make the first one.`}
        </p>
      )}
      {list.length > 0 && (
        <table>
          <thead>
            <tr>
              <th>Name</th>
              <th>{info.side.label}</th>
              {info.price && <th className="number">{priceLabel}</th>}
              {info.use && <th>Rentals</th>}
              {info.stock && <th>{info.stock.label}</th>}
              <th>{shown.label}</th>
              <th><span className="sr">Edit</span></th>
            </tr>
          </thead>
          <tbody>
            {list.map(x => (
              <tr key={x.id} className={x.active ? '' : 'hidden-item'}>
                <td>
                  <span className="name">
                    {info.photo && <Photo photo={x.photo ?? null} name={x.name} />}
                    <span>
                      <strong>{x.name}</strong>
                      <small>{info.note(x)}</small>
                      {info.todo?.open(x) && <span className="state new">{info.todo.label}</span>}
                    </span>
                  </span>
                </td>
                <td data-label={info.side.label}>{info.side.text(x)}</td>
                {info.price && (
                  <td data-label={priceLabel} className="number">
                    {rupees(x[info.price])}
                    {x.mrp !== undefined && Number(x.mrp) > Number(x.price) && <s>{rupees(x.mrp)}</s>}
                    {info.priceNote && <small>{info.priceNote(x)}</small>}
                  </td>
                )}
                {info.use && (
                  <td data-label="Rentals">
                    {use?.[x.id] ? (
                      <>
                        <a href={`#rentals//${encodeURIComponent(x.name)}`}>{use[x.id].rentals === 1 ? '1 rental' : `${use[x.id].rentals} rentals`}</a>
                        <small>{rupees(use[x.id].earned)} earned</small>
                        {use[x.id].now && <small>On rent: {use[x.id].now!.id}, {use[x.id].now!.customer ?? 'no name'}</small>}
                        {use[x.id].waiting > 0 && <small>{use[x.id].waiting} waiting to be accepted</small>}
                      </>
                    ) : <span className="quiet">None yet</span>}
                  </td>
                )}
                {info.stock && (
                  <td data-label={info.stock.label}>
                    <input
                      type="checkbox"
                      role="switch"
                      aria-label={`${x.name}: ${info.stock.label}`}
                      checked={inStock(x)}
                      disabled={saving !== null}
                      onChange={() =>
                        flip(x, info.stock!.key, `${x.name}: ${inStock(x) ? info.stock!.no : info.stock!.label}`)
                      }
                    />
                  </td>
                )}
                <td data-label={shown.label}>
                  <input
                    type="checkbox"
                    role="switch"
                    aria-label={`${x.name}: ${shown.label}`}
                    checked={x.active}
                    disabled={saving !== null}
                    onChange={() => flip(x, 'active', `${x.name}: ${x.active ? shown.no : shown.label}`)}
                  />
                </td>
                <td className="edit">
                  <button className="outline" aria-label={`Edit ${x.name}`} onClick={() => setOpen(x)}>Edit</button>
                  {info.canDelete && (
                    <button className="outline danger" aria-label={`Delete ${x.name}`} disabled={saving !== null} onClick={() => setAsked(x)}>Delete</button>
                  )}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
      {asked && (
        <AskDelete
          item={asked}
          busy={saving !== null}
          onClose={() => setAsked(null)}
          onDelete={() => remove(asked)}
          onHide={() => flip(asked, 'active', `${asked.name}: ${shown.no}`).then(() => setAsked(null))}
        />
      )}
      {open && (
        <ItemForm
          kind={kind}
          item={open === 'new' ? undefined : open}
          others={rows}
          onLoggedOut={onLoggedOut}
          onClose={() => {
            setOpen(null);
            load();
          }}
          onSaved={item => {
            put(item);
            setOpen(null);
            setMessage({ text: `${item.name} saved` });
          }}
        />
      )}
    </main>
  );
}
