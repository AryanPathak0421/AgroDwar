import { useCallback, useState } from 'react';
import { api } from './api';
import { KIND, PageProps, rupees, useData } from './common';
import { month, saveFile } from './Reports';

export default function FinanceReport({ onLoggedOut }: PageProps) {
  const [{ from, to }, setPeriod] = useState(() => month(0));
  const ask = useCallback(async () => ({ from, to, ...(await api.financeReport(from, to)) }), [from, to]);
  const { data, error } = useData(ask, onLoggedOut);
  const r = data?.from === from && data.to === to ? data : null;
  const save = () => r && saveFile([
    ['Finance report', from, to],
    [],
    ['Sales of vendors', r.sales], ['Commission', r.commission], ['Coupons paid by the office', r.coupons], ['Share of vendors', r.share],
    ['Own sales', r.own], ['Subscriptions', r.subscriptions], ['Income', r.income],
    ['Received', r.received], ['Returned', r.refunded], ['Paid to vendors', r.paidOut], ['Commission paid in', r.payins],
    [],
    ['Category', 'Kind', 'Bookings', 'Sales of vendors', 'Commission', 'Own sales'],
    ...r.categories.map(c => [c.name, KIND[c.kind], c.bookings, c.sales, c.commission, c.own]),
    [],
    ['Vendor', 'Bookings', 'Sales', 'Commission', 'Share'],
    ...r.vendors.map(v => [v.name, v.bookings, v.sales, v.commission, v.share]),
  ], `agro-total-finance-${from}-to-${to}.csv`);
  return (
    <main>
      <div className="page-head">
        <h1>Finance report</h1>
        <button disabled={!r} onClick={save}>Download for Excel</button>
      </div>
      <p className="quiet">A booking counts on the day it was finished and paid. Refunds are already taken off.</p>
      <div className="filters">
        <label>From <input type="date" value={from} max={to} onChange={e => e.target.value && setPeriod({ from: e.target.value, to })} /></label>
        <label>To <input type="date" value={to} min={from} onChange={e => e.target.value && setPeriod({ from, to: e.target.value })} /></label>
        <button className="outline" onClick={() => setPeriod(month(0))}>This month</button>
        <button className="outline" onClick={() => setPeriod(month(-1))}>Last month</button>
      </div>
      {!r && <p role="alert" className="message bad">{error}</p>}
      {r && (
        <>
          <div className="counts five spaced">
            {[
              ['Income', rupees(r.income), 'Commission less coupons, own sales and subscriptions'],
              ['Commission', rupees(r.commission), `Of ${rupees(r.sales)} sold by vendors`],
              ['Share of vendors', rupees(r.share), r.coupons ? `${rupees(r.coupons)} of coupons paid by the office` : 'After commission'],
              ['Own sales', rupees(r.own), 'Bookings without a vendor'],
              ['Received', rupees(r.received), `${rupees(r.refunded)} returned, ${rupees(r.paidOut)} to vendors`],
            ].map(([title, n, note]) => (
              <div key={title} className="panel"><span>{title}</span><strong>{n}</strong><small>{note}</small></div>
            ))}
          </div>
          <h2 className="block-title">By category</h2>
          {r.categories.length === 0 ? <p className="quiet">Nothing was finished and paid in this period.</p> : (
            <table>
              <thead><tr><th>Category</th><th className="number">Bookings</th><th className="number">Sold by vendors</th><th className="number">Commission</th><th className="number">Own sales</th></tr></thead>
              <tbody>
                {r.categories.map(c => (
                  <tr key={`${c.kind} ${c.name}`}>
                    <td><strong>{c.name}</strong><small>{KIND[c.kind]}</small></td>
                    <td data-label="Bookings" className="number">{c.bookings}</td>
                    <td data-label="Sold by vendors" className="number">{rupees(c.sales)}</td>
                    <td data-label="Commission" className="number"><strong>{rupees(c.commission)}</strong></td>
                    <td data-label="Own sales" className="number">{rupees(c.own)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
          {r.vendors.length > 0 && (
            <>
              <h2 className="block-title">By vendor</h2>
              <table>
                <thead><tr><th>Vendor</th><th className="number">Bookings</th><th className="number">Sales</th><th className="number">Commission</th><th className="number">Share</th></tr></thead>
                <tbody>
                  {r.vendors.map(v => (
                    <tr key={v.id}>
                      <td><a href={`#ledger/${v.id}`}>{v.name}</a></td>
                      <td data-label="Bookings" className="number">{v.bookings}</td>
                      <td data-label="Sales" className="number">{rupees(v.sales)}</td>
                      <td data-label="Commission" className="number">{rupees(v.commission)}</td>
                      <td data-label="Share" className="number">{rupees(v.share)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </>
          )}
          {r.methods.length > 0 && (
            <>
              <h2 className="block-title">How customers paid</h2>
              <table>
                <thead><tr><th>Method</th><th className="number">Payments</th><th className="number">Amount</th></tr></thead>
                <tbody>{r.methods.map(m => <tr key={m.method}><td>{m.method}</td><td data-label="Payments" className="number">{m.count}</td><td data-label="Amount" className="number">{rupees(m.amount)}</td></tr>)}</tbody>
              </table>
            </>
          )}
          <h2 className="block-title">Open today</h2>
          <div className="counts">
            {[
              ['In wallets', r.now.wallets, 'To pay to vendors'],
              ['Asked for', r.now.withdrawals.amount, `${r.now.withdrawals.count} payout ${r.now.withdrawals.count === 1 ? 'request' : 'requests'}`],
              ['Commission owed', r.now.owed, `By ${r.now.owing.length} ${r.now.owing.length === 1 ? 'vendor' : 'vendors'}, from cash jobs`],
            ].map(([title, n, note]) => (
              <div key={title} className="panel"><span>{title}</span><strong>{rupees(n)}</strong><small>{note}</small></div>
            ))}
          </div>
          {r.now.owing.length > 0 && (
            <ul className="log">
              {r.now.owing.map(v => <li key={v.id}><a href={`#ledger/${v.id}`}>{v.name}</a> owes {rupees(v.owed)} {v.blocked && <span className="state cancelled">Payouts stopped</span>}</li>)}
            </ul>
          )}
        </>
      )}
    </main>
  );
}
