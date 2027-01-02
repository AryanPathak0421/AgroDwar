import { useCallback, useMemo, useState } from 'react';
import { api, Entry, EntryType } from './api';
import BookingDialog from './BookingDialog';
import { PageProps, rupees, timeOf, useData, usePages, useSearch, useWork } from './common';
import { saveFile } from './Reports';

export const TYPES: Record<EntryType, string> = {
  received: 'From customer', refund: 'Refund', sale: 'Booking finished', payout: 'Paid to vendor', payin: 'Commission paid in',
  offset: 'Commission from wallet', subscription: 'Subscription',
};
const ACCOUNTS = [
  ['bank', 'Bank'], ['held', 'Customers'], ['wallet', 'Wallets'], ['owed', 'Owed by vendors'], ['income', 'Income'],
] as const;
const signed = (n: number) => (n ? `${n > 0 ? '+' : '−'} ${rupees(Math.abs(n))}` : '–');

/** Every movement of money. With `vendorId` it is the statement of one vendor. */
export default function Ledger({ vendorId, onLoggedOut }: { vendorId: string } & PageProps) {
  const { text, setText, words } = useSearch();
  const [type, setType] = useState('');
  const [period, setPeriod] = useState({ from: '', to: '' });
  const filter = useMemo(() => ({
    q: words, type, vendorId, ...(period.from && period.to && period),
  }), [words, type, vendorId, period]);
  const ask = useCallback((page: number) => api.ledger(filter, page), [filter]);
  const { data, busy, more, problem, reload } = usePages(ask, x => x.id, onLoggedOut);
  const vendorOf = useCallback(async () => (vendorId ? api.vendor(vendorId) : null), [vendorId]);
  const { data: vendor } = useData(vendorOf, onLoggedOut);
  const [open, setOpen] = useState<number | null>(null);
  const file = useWork(onLoggedOut);
  const save = () =>
    file.run(async () => {
      const { rows } = await api.ledger({ ...filter, all: '1' }, 0);
      saveFile([
        ['Entry', 'Date', 'Kind', 'Text', 'Booking', 'Vendor', 'Written by', ...ACCOUNTS.map(([, title]) => title)],
        ...rows.map((e: Entry) => [
          e.id, timeOf(e.at), TYPES[e.type], e.text, e.bookingId, e.vendor?.name, e.by, ...ACCOUNTS.map(([key]) => e[key]),
        ]),
      ], `ledger${vendor ? `-${vendor.name.replace(/\W+/g, '-')}` : ''}.csv`);
    });
  const cards: [string, number, string][] = !data ? [] : vendorId
    ? [
        ['Wallet', vendor?.money?.wallet ?? 0, 'The office owes it to the vendor'],
        ['Commission owed', vendor?.money?.owed ?? 0, 'From cash jobs, the vendor owes it'],
      ]
    : [
        ['In the bank', data.balance.bank, 'All that came in, less what went out'],
        ['Of customers', data.balance.held, 'For bookings that are not finished'],
        ['In wallets', data.balance.wallet, 'To pay to vendors'],
        ['Owed by vendors', data.balance.owed, 'Commission of cash jobs'],
        ['Income', data.balance.income, 'Commission, own sales, subscriptions'],
      ];
  return (
    <main>
      <div className="page-head">
        <h1>{vendorId ? `Statement of ${vendor?.name ?? 'vendor'}` : 'Ledger'}</h1>
        <button disabled={!data?.total || file.busy} onClick={save}>Download for Excel</button>
      </div>
      <p className="quiet">
        {vendorId ? <a href="#ledger">Back to the whole ledger</a> : 'Every movement of money. An entry is never changed or deleted; a mistake is put right by another entry.'}
      </p>
      {file.error && <p role="alert" className="error">{file.error}</p>}
      {data && !data.matches && <p role="alert" className="message bad">The ledger and the list of payments are not the same. Please tell your developer.</p>}
      <div className="counts five spaced">
        {cards.map(([title, n, note]) => (
          <div key={title} className="panel"><span>{title}</span><strong>{rupees(n)}</strong><small>{note}</small></div>
        ))}
      </div>
      <div className="filters">
        <input type="search" aria-label="Search" placeholder={vendorId ? 'Booking number or text' : 'Booking number, vendor or text'} value={text} onChange={e => setText(e.target.value)} />
        <select aria-label="Kind" value={type} onChange={e => setType(e.target.value)}>
          <option value="">All kinds</option>
          {Object.entries(TYPES).map(([id, title]) => <option key={id} value={id}>{title}</option>)}
        </select>
        <label>From <input type="date" value={period.from} max={period.to || undefined} onChange={e => setPeriod({ ...period, from: e.target.value })} /></label>
        <label>To <input type="date" value={period.to} min={period.from || undefined} onChange={e => setPeriod({ ...period, to: e.target.value })} /></label>
      </div>
      {problem}
      {data && <p className="count" role="status">{data.total.toLocaleString('en-IN')} {data.total === 1 ? 'entry' : 'entries'}</p>}
      {data?.rows.length === 0 && !busy && <p className="empty">No entries here.</p>}
      {data && data.rows.length > 0 && (
        <table className="spaced ledger">
          <thead>
            <tr><th>Entry</th><th>For</th>{ACCOUNTS.map(([key, title]) => (!vendorId || key === 'wallet' || key === 'owed') && <th key={key} className="number">{title}</th>)}</tr>
          </thead>
          <tbody>
            {data.rows.map(e => (
              <tr key={e.id}>
                <td><strong>{TYPES[e.type]}</strong><small>{timeOf(e.at)}, {e.by}</small></td>
                <td data-label="For">
                  {e.bookingId && <><button className="link" onClick={() => setOpen(Number(e.bookingId!.slice(2)))}>{e.bookingId}</button> </>}
                  {!vendorId && e.vendor && <a href={`#ledger/${e.vendor.id}`}>{e.vendor.name}</a>}
                  <small>{e.text}</small>
                </td>
                {ACCOUNTS.map(([key, title]) => (!vendorId || key === 'wallet' || key === 'owed') && <td key={key} data-label={title} className="number">{signed(e[key])}</td>)}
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
