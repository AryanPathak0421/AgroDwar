import { FormEvent, useState } from 'react';
import { api, BookingKind, Category, Me } from './api';
import { dateOf, Dialog, PageProps, useData, useWork } from './common';

const KINDS: [BookingKind, string][] = [
  ['service', 'Services'], ['order', 'Products'], ['rental', 'Machines'], ['drone', 'Drone spraying'], ['amc', 'AMC plans'], ['b2b', 'Business projects'],
];
const OWN: BookingKind[] = ['service', 'order', 'rental'];

/** What the office keeps, by category. */
export default function Categories({ me, onLoggedOut }: { me: Me } & PageProps) {
  const { data, error, reload } = useData(api.categories, onLoggedOut);
  const [open, setOpen] = useState<Category | null>(null);
  const [adding, setAdding] = useState(false);
  const money = me.areas.includes('money');
  return (
    <main>
      <div className="page-head">
        <h1>Categories</h1>
        {money && <button onClick={() => setAdding(true)}>Add category</button>}
      </div>
      <p className="quiet">
        The office keeps this percent of each item. Delivery, deposit and damage are never counted, and coupons are paid by the office.
        A change counts for new bookings only.
      </p>
      {error && <p role="alert" className="message bad">{error} <button className="outline" onClick={reload}>Try again</button></p>}
      {data && KINDS.map(([kind, title]) => {
        const rows = data.filter(c => c.kind === kind);
        return rows.length > 0 && (
          <section key={kind}>
            <h2 className="block-title">{title}</h2>
            <table>
              <thead><tr><th>Category</th><th className="number">In the app</th><th>Last change</th><th className="number">Commission</th>{money && <th><span className="sr">Change</span></th>}</tr></thead>
              <tbody>
                {rows.map(c => (
                  <tr key={c.id}>
                    <td><strong>{c.name}</strong> {!c.active && <span className="state off">Not for new items</span>}</td>
                    <td data-label="In the app" className="number">{c.items ?? 'All'}</td>
                    <td data-label="Last change">{c.changes[0] ? <>{c.changes[0].from}% to {c.changes[0].to}%<small>{dateOf(c.changes[0].at)}, {c.changes[0].by}</small></> : 'None'}</td>
                    <td data-label="Commission" className="number"><strong>{c.commission}%</strong></td>
                    {money && <td className="edit"><button className="outline" aria-label={`Change ${c.name}`} onClick={() => setOpen(c)}>Change</button></td>}
                  </tr>
                ))}
              </tbody>
            </table>
          </section>
        );
      })}
      {open && <Change c={open} onLoggedOut={onLoggedOut} onClose={() => { setOpen(null); reload(); }} />}
      {adding && <Add onLoggedOut={onLoggedOut} onClose={() => { setAdding(false); reload(); }} />}
    </main>
  );
}

const Percent = ({ value, start, onChange }: { value: string; start: string; onChange: (text: string) => void }) => (
  <label>
    Commission in percent
    <input
      type="number" min={0} max={100} step={1} required data-typed={start} value={value}
      onChange={e => onChange(e.target.value)} onWheel={e => e.currentTarget.blur()}
    />
  </label>
);

function Change({ c, onClose, onLoggedOut }: { c: Category; onClose: () => void } & PageProps) {
  const [percent, setPercent] = useState(String(c.commission));
  const [active, setActive] = useState(c.active);
  const { busy, error, run } = useWork(onLoggedOut);
  const save = (event: FormEvent) => {
    event.preventDefault();
    run(async () => {
      await api.changeCategory(c.id, { commission: Number(percent), active, before: c.commission });
      onClose();
    });
  };
  const keep = Math.round((1000 * Number(percent)) / 100);
  return (
    <Dialog title={c.name} onClose={onClose}>
      <form className="stack" onSubmit={save}>
        <Percent value={percent} start={String(c.commission)} onChange={setPercent} />
        <p className="quiet">Of ₹1,000 the office keeps ₹{keep.toLocaleString('en-IN')} and the vendor gets ₹{(1000 - keep).toLocaleString('en-IN')}.</p>
        {OWN.includes(c.kind) && (
          <label className="check"><input type="checkbox" checked={active} onChange={e => setActive(e.target.checked)} /> Vendors can choose it for new items</label>
        )}
        {error && <p role="alert" className="error">{error}</p>}
        <button disabled={busy}>{busy ? 'Please wait' : 'Save'}</button>
      </form>
      {c.changes.length > 0 && (
        <section>
          <h3>Changes before</h3>
          <ul className="log">{c.changes.map(x => <li key={x.id}>{x.from}% to {x.to}%<small>{dateOf(x.at)}, {x.by}</small></li>)}</ul>
        </section>
      )}
    </Dialog>
  );
}

function Add({ onClose, onLoggedOut }: { onClose: () => void } & PageProps) {
  const [kind, setKind] = useState<BookingKind>('order');
  const [name, setName] = useState('');
  const [percent, setPercent] = useState('10');
  const { busy, error, run } = useWork(onLoggedOut);
  return (
    <Dialog title="New category" onClose={onClose}>
      <form
        className="stack"
        onSubmit={event => {
          event.preventDefault();
          run(async () => {
            await api.addCategory({ kind, name, commission: Number(percent) });
            onClose();
          });
        }}
      >
        <label>
          For
          <select value={kind} onChange={e => setKind(e.target.value as BookingKind)}>
            {KINDS.filter(([id]) => OWN.includes(id)).map(([id, title]) => <option key={id} value={id}>{title}</option>)}
          </select>
        </label>
        <label>Name<input data-typed="" required maxLength={30} value={name} onChange={e => setName(e.target.value)} /></label>
        <Percent value={percent} start="10" onChange={setPercent} />
        {error && <p role="alert" className="error">{error}</p>}
        <button disabled={busy}>{busy ? 'Please wait' : 'Add'}</button>
      </form>
    </Dialog>
  );
}
