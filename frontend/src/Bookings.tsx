import { useCallback, useState } from 'react';
import { api, BookingKind } from './api';
import BookingDialog from './BookingDialog';
import { dateOf, KIND, PageProps, Phone, rupees, usePages, useSearch } from './common';

type Props = { title: string; kinds: BookingKind[]; status: string; search: string } & PageProps;
const states = [['', 'Any status'], ['new', 'New'], ['open', 'Not finished'], ['done', 'Finished'], ['cancelled', 'Cancelled']];

export default function Bookings({ title, kinds, status, search, onLoggedOut }: Props) {
  const { text, setText, words } = useSearch(search);
  const [state, setState] = useState(states.some(([id]) => id === status) ? status : '');
  const [kind, setKind] = useState('');
  const [open, setOpen] = useState<number | null>(null);
  const wanted = kind || kinds.join(',');
  const ask = useCallback((page: number) => api.bookings(wanted, state, words, page), [wanted, state, words]);
  const { data, busy, more, problem, reload } = usePages(ask, x => x.number, onLoggedOut);
  return (
    <main>
      <div className="page-head">
        <h1>{title}</h1>
        <button className="outline" disabled={busy} onClick={reload}>Refresh</button>
      </div>
      <div className="filters">
        <input type="search" aria-label="Search number, customer or title" placeholder="Search number, customer or title" value={text} onChange={e => setText(e.target.value)} />
        {kinds.length > 1 && (
          <select aria-label="Kind" value={kind} onChange={e => setKind(e.target.value)}>
            <option value="">All kinds</option>
            {kinds.map(k => <option key={k} value={k}>{KIND[k]}</option>)}
          </select>
        )}
        <select aria-label="Status" value={state} onChange={e => setState(e.target.value)}>
          {states.map(([id, name]) => <option key={id} value={id}>{name}</option>)}
        </select>
        {data && <span className="count" role="status">{data.total.toLocaleString('en-IN')} found</span>}
      </div>
      {problem}
      {data?.rows.length === 0 && !busy && (
        <p className="empty">{words || state || kind ? 'Nothing found. Try another word or status.' : 'Nothing here yet. Bookings made in the app appear here.'}</p>
      )}
      {data && data.rows.length > 0 && (
        <table>
          <thead>
            <tr><th>Booking</th><th>Customer</th><th>When</th><th>Vendor</th><th>Status</th><th className="number">Bill</th><th><span className="sr">Open</span></th></tr>
          </thead>
          <tbody>
            {data.rows.map(x => (
              <tr key={x.number}>
                <td><strong>{x.title}</strong><small>{x.id}, {dateOf(x.createdAt)}</small></td>
                <td data-label="Customer">{x.customer.name}<small><Phone number={x.customer.mobile} /></small></td>
                <td data-label="When">{x.when}</td>
                <td data-label="Vendor">{x.vendor ?? '–'}</td>
                <td data-label="Status"><span className={`state ${x.state}`}>{x.status}</span></td>
                <td data-label="Bill" className="number">
                  {x.total ? rupees(x.total) : '–'}
                  {x.total > 0 && <small>{x.paid >= x.total ? 'Paid' : x.paid > 0 ? `${rupees(x.paid)} paid` : 'Not paid'}</small>}
                </td>
                <td className="edit"><button className="outline" aria-label={`Open ${x.id}`} onClick={() => setOpen(x.number)}>Open</button></td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
      {more}
      {open && <BookingDialog number={open} onLoggedOut={onLoggedOut} onClose={() => { setOpen(null); reload(); }} />}
    </main>
  );
}
