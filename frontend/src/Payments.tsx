import { useState } from 'react';
import { api, VendorMoney } from './api';
import BookingDialog from './BookingDialog';
import { Dialog, MoneyForm, PageProps, rupees, timeOf, usePages } from './common';

const names = { received: 'Received', refund: 'Returned to customer', payout: 'Paid to vendor', payin: 'Received from vendor', subscription: 'Subscription of vendor' };

export default function Payments({ onLoggedOut }: PageProps) {
  const { data, busy, more, problem, reload } = usePages(api.payments, x => x.id, onLoggedOut);
  const [open, setOpen] = useState<number | null>(null);
  const [vendor, setVendor] = useState<VendorMoney | null>(null);
  return (
    <main>
      <h1>Payments</h1>
      <p className="quiet">Online payments through Razorpay appear by themselves. Cash, refunds and payouts are written down by hand.</p>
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
          <h2 className="block-title">Vendors</h2>
          {data.vendors.length === 0 ? <p className="quiet">A vendor appears here after the first finished booking.</p> : (
            <table>
              <thead><tr><th>Vendor</th><th className="number">Finished</th><th className="number">Earned</th><th className="number">Paid</th><th className="number">To pay</th><th><span className="sr">Pay</span></th></tr></thead>
              <tbody>
                {data.vendors.map(v => (
                  <tr key={v.id}>
                    <td><strong>{v.name}</strong></td>
                    <td data-label="Finished" className="number">{v.jobs}</td>
                    <td data-label="Earned after commission" className="number">{rupees(v.earned)}</td>
                    <td data-label="Paid" className="number">{rupees(v.paid)}</td>
                    <td data-label="To pay" className="number"><strong>{v.due < 0 ? `Owes ${rupees(-v.due)}` : rupees(v.due)}</strong></td>
                    <td className="edit">{v.due > 0 && <button className="outline" aria-label={`Record payout to ${v.name}`} onClick={() => setVendor(v)}>Record payout</button>}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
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
      {vendor && (
        <Dialog title={`Payout to ${vendor.name}`} onClose={() => setVendor(null)}>
          <p>Pay the vendor first, then write it down here. No money is sent from this page.</p>
          <MoneyForm
            label="Save payout" amount={vendor.due} onLoggedOut={onLoggedOut}
            onSave={async body => {
              await api.payout({ vendorId: vendor.id, ...body });
              setVendor(null);
              reload();
            }}
          />
        </Dialog>
      )}
    </main>
  );
}
