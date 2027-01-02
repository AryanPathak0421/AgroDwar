import { useCallback, useState } from 'react';
import { api, Report } from './api';
import { KIND, PageProps, rupees, useData } from './common';

/** Days are days in India, such as 2027-01-31. */
export const today = () => new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Kolkata' }).format(new Date());
const pad = (n: number) => String(n).padStart(2, '0');
/** First and last day of a month; 0 is this month, -1 the one before. */
export function month(back: number) {
  const [year, now] = today().split('-').map(Number);
  const first = new Date(Date.UTC(year, now - 1 + back, 1));
  const last = new Date(Date.UTC(year, now + back, 0));
  const start = `${first.getUTCFullYear()}-${pad(first.getUTCMonth() + 1)}`;
  return { from: `${start}-01`, to: `${start}-${pad(last.getUTCDate())}` };
}

/** Text that a spreadsheet would run as a formula gets a ' in front. */
export const cell = (value: unknown) => {
  const text = String(value ?? '');
  const safe = typeof value === 'string' && /^[=+\-@\t\r]/.test(text) ? `'${text}` : text;
  return /[",\r\n]/.test(safe) ? `"${safe.replaceAll('"', '""')}"` : safe;
};
function download({ rows }: Report, name: string) {
  const day = new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Kolkata' });
  const lines = [
    ['Booking', 'Date', 'Kind', 'Title', 'Customer', 'Mobile', 'Vendor', 'Status', 'Bill', 'Deposit in bill', 'Received', 'Returned'],
    ...rows.map(x => [
      x.id, day.format(new Date(x.createdAt)), KIND[x.kind], x.title, x.customer, x.mobile, x.vendor, x.status, x.total, x.deposit, x.received, x.refunded,
    ]),
  ];
  saveFile(lines, name);
}
export function saveFile(lines: unknown[][], name: string) {
  // The first character makes Excel read it as UTF-8.
  const file = new Blob(['\ufeff' + lines.map(line => line.map(cell).join(',')).join('\r\n')], { type: 'text/csv' });
  const link = document.createElement('a');
  link.href = URL.createObjectURL(file);
  link.download = name;
  link.click();
  setTimeout(() => URL.revokeObjectURL(link.href), 1000);
}

export default function Reports({ onLoggedOut }: PageProps) {
  const [{ from, to }, setPeriod] = useState(() => month(0));
  const ask = useCallback(async () => ({ from, to, ...(await api.report(from, to)) }), [from, to]);
  const { data, error } = useData(ask, onLoggedOut);
  // The numbers of another period are never shown under these dates.
  const report = data?.from === from && data.to === to ? data : null;
  const sum = (key: 'count' | 'done' | 'open' | 'cancelled' | 'value' | 'commission') =>
    report!.kinds.reduce((n, x) => n + x[key], 0);
  return (
    <main>
      <div className="page-head">
        <h1>Booking report</h1>
        <button disabled={!report?.rows.length} onClick={() => download(report!, `agro-total-${from}-to-${to}.csv`)}>Download for Excel</button>
      </div>
      <div className="filters">
        <label>From <input type="date" value={from} max={to} onChange={e => e.target.value && setPeriod({ from: e.target.value, to })} /></label>
        <label>To <input type="date" value={to} min={from} onChange={e => e.target.value && setPeriod({ from, to: e.target.value })} /></label>
        <button className="outline" onClick={() => setPeriod(month(0))}>This month</button>
        <button className="outline" onClick={() => setPeriod(month(-1))}>Last month</button>
      </div>
      {!report && <p role="alert" className="message bad">{error}</p>}
      {report && (
        <>
          <div className="counts spaced">
            {[
              ['Bookings', sum('count').toLocaleString('en-IN'), `${sum('cancelled')} cancelled`],
              ['Value', rupees(sum('value')), 'Without cancelled ones and deposits'],
              ['Commission', rupees(sum('commission')), 'Finished and paid in this period'],
              ['Received', rupees(report.received), `${rupees(report.refunded)} returned, ${rupees(report.paidOut)} to vendors`],
              ['Subscriptions', rupees(report.subscriptions), 'Received from vendors'],
            ].map(([title, n, note]) => (
              <div key={title} className="panel"><span>{title}</span><strong>{n}</strong><small>{note}</small></div>
            ))}
          </div>
          <h2 className="block-title">By kind</h2>
          <table>
            <thead><tr><th>Kind</th><th className="number">Bookings</th><th className="number">Not finished</th><th className="number">Finished</th><th className="number">Cancelled</th><th className="number">Value</th></tr></thead>
            <tbody>
              {report.kinds.map(x => (
                <tr key={x.kind}>
                  <td><strong>{KIND[x.kind]}</strong></td>
                  <td data-label="Bookings" className="number">{x.count}</td>
                  <td data-label="Not finished" className="number">{x.open}</td>
                  <td data-label="Finished" className="number">{x.done}</td>
                  <td data-label="Cancelled" className="number">{x.cancelled}</td>
                  <td data-label="Value" className="number">{rupees(x.value)}</td>
                </tr>
              ))}
            </tbody>
          </table>
          <h2 className="block-title">Booked most</h2>
          {report.top.length === 0 ? <p className="quiet">No bookings in this period.</p> : (
            <table>
              <thead><tr><th>Name</th><th className="number">Times or pieces</th></tr></thead>
              <tbody>{report.top.map(x => <tr key={x.name}><td>{x.name}</td><td data-label="Times or pieces" className="number">{x.count}</td></tr>)}</tbody>
            </table>
          )}
        </>
      )}
    </main>
  );
}
