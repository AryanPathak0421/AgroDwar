import { useState } from 'react';
import { api } from './api';
import BookingDialog from './BookingDialog';
import { PageProps, rupees, timeOf, usePages } from './common';

const names = { received: 'Received', refund: 'Returned to customer', payout: 'Paid to vendor', payin: 'Received from vendor', subscription: 'Subscription of vendor' };

export default function Payments({ onLoggedOut }: PageProps) {
  const { data, busy, more, problem, reload } = usePages(api.payments, x => x.id, onLoggedOut);
  const [open, setOpen] = useState<number | null>(null);
  return (
    <main>
      <h1>Payments</h1>
      <p className="quiet">Online payments and refunds through Razorpay appear by themselves. Cash and payouts are written down by hand.</p>
      {problem}
      {data && (
        <>
          <div className="counts">
            {[
              ['Received', data.received, 'From customers, in all'],
              ['Still to receive', data.due, 'For finished bookings'],
              ['Returned', data.refunded, 'To customers, in all'],
              ['Still to return', data.toReturn, 'For cancelled bookings'],
              ['Paid to vendors', data.paidOut, 'In all'],
              ['Subscriptions', data.subscriptions, 'From vendors, in all'],
            ].map(([title, n, note]) => (
              <div key={title} className="panel"><span>{title}</span><strong>{rupees(n)}</strong><small>{note}</small></div>
            ))}
          </div>
          <p className="quiet">What each vendor gets and owes is in <a href="#payouts">Payouts</a>, and every movement in the <a href="#ledger">Ledger</a>.</p>
          <h2 className="block-title">All payments</h2>
          {data.rows.length === 0 ? <p className="quiet">No payments yet.</p> : (
            <table>
              <thead><tr><th>Payment</th><th>For</th><th>Method</th><th>Written by</th><th className="number">Amount</th></tr></thead>
              <tbody>
                {data.rows.map(p => (
                  <tr key={p.id}>
                    <td><strong>{names[p.kind]}</strong><small>{timeOf(p.at)}</small></td>
                    <td data-label="For">
                      {p.bookingId ? (
                        <><button className="link" onClick={() => setOpen(Number(p.bookingId!.slice(2)))}>{p.bookingId}</button><small>{p.booking?.title}, {p.booking?.user.name}</small></>
                      ) : p.vendor?.name}
                    </td>
                    <td data-label="Method">{p.method}{p.note && <small>{p.note}</small>}</td>
                    <td data-label="Written by">{p.by}</td>
                    <td data-label="Amount" className="number">{['received', 'payin', 'subscription'].includes(p.kind) ? '' : '− '}{rupees(p.amount)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
          {more}
        </>
      )}
      {!data && busy && <p className="quiet">Please wait</p>}
      {open && <BookingDialog number={open} onLoggedOut={onLoggedOut} onClose={() => { setOpen(null); reload(); }} />}
    </main>
  );
}
