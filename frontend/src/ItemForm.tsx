import { FormEvent, Fragment, SyntheticEvent, useEffect, useRef, useState } from 'react';
import { api, ApiError, Item, Kind } from './api';
import { askFirst } from './common';
import { Field, kinds } from './fields';
import Photo from './Photo';

type Props = {
  kind: Kind;
  /** Empty for a new one. */
  item?: Item;
  others: Item[];
  onClose: () => void;
  onSaved: (item: Item) => void;
  onLoggedOut: () => void;
};

const asText = (value: unknown) =>
  value === null || value === undefined ? '' : Array.isArray(value) ? value.join('\n') : String(value);

function fromText(field: Field, text: string) {
  if (field.type === 'yes') {
    return text === 'true';
  }
  if (field.type === 'many') {
    return text.split('\n').filter(Boolean);
  }
  if (field.type === 'date' || (field.type === 'select' && field.optional)) {
    return text || null;
  }
  if (field.type === 'lines') {
    return text.split('\n').map(line => line.trim()).filter(Boolean);
  }
  if (field.type === 'rupees' || field.type === 'number') {
    // The server explains what is wrong with a missing number.
    return text.trim() === '' ? null : Number(text);
  }
  return text;
}

export default function ItemForm({ kind, item, others, onClose, onSaved, onLoggedOut }: Props) {
  const info = kinds[kind];
  const dialog = useRef<HTMLDialogElement>(null);
  const [start] = useState(() => {
    const values = Object.fromEntries(
      info.fields.map(f => [
        f.key,
        asText(item ? item[f.key] : f.start ?? (f.type === 'select' ? f.options![0]?.[0] : undefined)),
      ]),
    );
    if (!item) {
      values.position = String(Math.max(0, ...others.map(x => Number(x.position))) + 10);
    }
    return values;
  });
  const [values, setValues] = useState(start);
  const [photo, setPhoto] = useState(item?.photo ?? null);
  const [active, setActive] = useState(item?.active ?? (kind !== 'vendors' && !info.startHidden));
  const [stock, setStock] = useState(
    !info.stock || (item ? item[info.stock.key] === info.stock.yes : kind !== 'vendors'),
  );
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  /** Vendors to choose from, for a field that needs them. */
  const [vendors, setVendors] = useState<Item[]>([]);
  const vendorKind = info.fields.find(f => f.vendors)?.vendors;
  useEffect(() => {
    if (vendorKind) {
      api.list('vendors').then(
        list => setVendors(list.filter(v => (v.kinds as string[]).includes(vendorKind))),
        problem => setError(problem.message),
      );
    }
  }, [vendorKind]);
  const optionsOf = (f: Field): [string, string][] => {
    if (!f.vendors) {
      return f.options!;
    }
    const known = vendors.map(v => [v.id, v.active ? v.name : `${v.name} (not approved)`] as [string, string]);
    const now = values[f.key];
    return [
      ['', 'Not a vendor'],
      ...(now && !known.some(([id]) => id === now) ? [[now, String(item?.owner)] as [string, string]] : []),
      ...known,
    ];
  };

  useEffect(() => dialog.current?.showModal(), []);

  const first = useRef(JSON.stringify([start, photo, active, stock]));
  const close = async () => {
    const changed = JSON.stringify([values, photo, active, stock]) !== first.current;
    if (!busy && (!changed || (await askFirst('Close without saving?', 'Your changes will be lost.', 'Close', 'Keep editing')))) {
      onClose();
    }
  };
  const onCancel = (event: SyntheticEvent) => {
    event.preventDefault();
    close();
  };

  const run = async (work: () => Promise<void>) => {
    setBusy(true);
    setError('');
    try {
      await work();
    } catch (problem) {
      if (!(problem instanceof ApiError)) {
        throw problem;
      }
      if (problem.status === 401) {
        onLoggedOut();
      }
      setError(problem.message);
    } finally {
      setBusy(false);
    }
  };
  const choosePhoto = (file?: File) => {
    if (!file) {
      return;
    }
    if (file.size > 3 * 1024 * 1024) {
      setError('The photo is too big. Choose one below 3 MB.');
      return;
    }
    run(async () => setPhoto((await api.savePhoto(file)).photo));
  };
  const save = (event: FormEvent) => {
    event.preventDefault();
    const body: Record<string, unknown> = {
      active,
      position: 0,
      updatedAt: item?.updatedAt,
      ...(info.photo && { photo }),
    };
    info.fields.forEach(f => {
      body[f.key] = fromText(f, values[f.key]);
    });
    if (info.stock) {
      body[info.stock.key] = stock === info.stock.yes;
    }
    run(async () => onSaved(item ? await api.change(kind, item.id, body) : await api.add(kind, body)));
  };

  return (
    <dialog ref={dialog} onCancel={onCancel} aria-labelledby="form-title">
      <form onSubmit={save}>
        <header>
          <h2 id="form-title">{item ? `Edit ${item.name}` : `Add a ${info.one}`}</h2>
          <button type="button" className="plain" onClick={close}>Close</button>
        </header>
        <div className="form-body">
          {info.photo && <div className="photo-row wide">
            <Photo photo={photo} name={values.name} large />
            <div>
              <label className="button outline">
                {photo ? 'Change photo' : 'Add photo'}
                <input
                  type="file"
                  accept="image/jpeg,image/png,image/webp"
                  disabled={busy}
                  onChange={e => {
                    choosePhoto(e.target.files?.[0]);
                    e.target.value = '';
                  }}
                />
              </label>
              <small>JPG, PNG or WebP, below 3 MB</small>
              {photo && <button type="button" className="plain" disabled={busy} onClick={() => setPhoto(null)}>Remove</button>}
            </div>
          </div>}
          {info.fields.filter(f => !f.unless || !values[f.unless]).map(f => {
            const title = f.title && <h3 className="wide form-title">{f.title}</h3>;
            const hint = typeof f.hint === 'function' ? f.hint(values) : f.hint;
            const common = {
              id: `field-${f.key}`,
              value: values[f.key],
              'aria-describedby': hint && `hint-${f.key}`,
              onChange: (e: { target: { value: string } }) =>
                setValues({ ...values, [f.key]: e.target.value }),
            };
            if (f.type === 'yes') {
              return (
                <label key={f.key} className={f.wide ? 'check wide' : 'check'}>
                  <input
                    type="checkbox"
                    checked={values[f.key] === 'true'}
                    onChange={e => setValues({ ...values, [f.key]: String(e.target.checked) })}
                  />
                  {f.label}
                </label>
              );
            }
            if (f.type === 'many') {
              const on = values[f.key].split('\n').filter(Boolean);
              return (
                <fieldset key={f.key} className="wide">
                  <legend>{f.label}</legend>
                  {f.options!.map(([value, text]) => (
                    <label key={value} className="check">
                      <input
                        type="checkbox"
                        checked={on.includes(value)}
                        onChange={e =>
                          setValues({
                            ...values,
                            [f.key]: (e.target.checked ? [...on, value] : on.filter(x => x !== value)).join('\n'),
                          })
                        }
                      />
                      {text}
                    </label>
                  ))}
                </fieldset>
              );
            }
            const numeric = f.type === 'rupees' || f.type === 'number';
            return (
              <Fragment key={f.key}>
              {title}
              <div className={f.wide ? 'field wide' : 'field'}>
                <label htmlFor={common.id}>
                  {f.label}
                  {f.type === 'rupees' && ' (₹)'}
                </label>
                {f.type === 'long' || f.type === 'lines' ? (
                  <textarea {...common} rows={f.type === 'lines' ? 4 : 3} required={f.type === 'long' && !f.optional} />
                ) : f.type === 'select' ? (
                  <select {...common}>
                    {optionsOf(f).map(([value, text]) => <option key={value} value={value}>{text}</option>)}
                  </select>
                ) : (
                  <input
                    {...common}
                    type={numeric ? 'number' : f.type === 'date' ? 'date' : 'text'}
                    step={numeric ? 'any' : undefined}
                    required={!f.optional}
                    list={f.suggest ? `list-${f.key}` : undefined}
                    onWheel={e => e.currentTarget.blur()}
                  />
                )}
                {hint && <small id={`hint-${f.key}`}>{hint}</small>}
                {f.suggest && (
                  <datalist id={`list-${f.key}`}>
                    {[...new Set(others.map(x => String(x[f.key])))].map(x => <option key={x} value={x} />)}
                  </datalist>
                )}
              </div>
              </Fragment>
            );
          })}
          <div className="switches wide">
            {info.stock && (
              <label className="check">
                <input type="checkbox" checked={stock} onChange={e => setStock(e.target.checked)} />
                {info.stock.label}
              </label>
            )}
            <label className="check">
              <input type="checkbox" checked={active} onChange={e => setActive(e.target.checked)} />
              {info.shown?.label ?? 'Shown in the app'}
            </label>
          </div>
        </div>
        <footer>
          <p role="alert" className="error">{error}</p>
          <button disabled={busy}>{busy ? 'Please wait' : 'Save'}</button>
        </footer>
      </form>
    </dialog>
  );
}
