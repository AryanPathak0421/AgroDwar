import { useCallback, useState } from 'react';
import { api, VendorMoney, Withdrawal } from './api';
import { Dialog, METHODS, MoneyForm, PageProps, Phone, rupees, timeOf, usePages, useWork } from './common';

const STATES = {
  pending: { label: 'Waiting', color: 'new' },
  paid: { label: 'Paid', color: '' },
  rejected: { label: 'Refused', color: 'cancelled' },
};

export default function Payouts({ status, onLoggedOut }: { status: string } & PageProps) {
  const [state, setState] = useState(status);
  const ask = useCallback((page: number) => api.withdrawals(state, page), [state]);
  const { data, busy, more, problem, reload } = usePages(ask, x => x.id, onLoggedOut);
  const [open, setOpen] = useState<Withdrawal | null>(null);
  const [vendor, setVendor] = useState<VendorMoney | null>(null);
  const sum = (key: 'due' | 'earned' | 'paid', sign = 1) =>
    data!.vendors.reduce((n, v) => n + Math.max(0, sign * v[key]), 0);
  return (
    <main>
      <h1>Payouts</h1>
      <p className="quiet">Vendors ask for their money in the vendor app. Send it from your bank first, then write down the transaction number here.</p>
      {problem}
      {data && (
        <>
          <div className="counts spaced">
            {[
              ['Asked for', data.waiting.amount, data.waiting.count === 1 ? '1 request waiting' : `${data.waiting.count} requests waiting`],
              ['Still to pay', sum('due'), 'To all vendors, after commission'],
              ['Vendors owe', sum('due', -1), 'Commission of cash bookings'],
              ['Paid', sum('paid'), 'In all'],
            ].map(([title, n, note]) => (
              <div key={title} className="panel"><span>{title}</span><strong>{rupees(n)}</strong><small>{note}</small></div>
            ))}
          </div>
          <h2 className="block-title">Requests</h2>
          <div className="filters">
            <select aria-label="Status" value={state} onChange={e => setState(e.target.value)}>
              <option value="">Any status</option>
              {Object.entries(STATES).map(([id, { label }]) => <option key={id} value={id}>{label}</option>)}
            </select>
          </div>
          {data.rows.length === 0 && !busy && <p className="empty">No payout requests here.</p>}
          {data.rows.length > 0 && (
            <table>
              <thead><tr><th>Vendor</th><th>Asked on</th><th>Status</th><th className="number">Amount</th><th><span className="sr">Open</span></th></tr></thead>
              <tbody>
                {data.rows.map(w => (
                  <tr key={w.id}>
                    <td><strong>{w.vendor.name}</strong><small>{w.vendor.city}</small></td>
                    <td data-label="Asked on">{timeOf(w.createdAt)}</td>
                    <td data-label="Status"><span className={`state ${STATES[w.status].color}`}>{STATES[w.status].label}</span><small>{w.payment ? `${w.payment.method}, ${w.payment.note}` : w.reason}</small></td>
                    <td data-label="Amount" className="number"><strong>{rupees(w.amount)}</strong></td>
                    <td className="edit"><button className="outline" aria-label={`Open the request of ${w.vendor.name}`} onClick={() => setOpen(w)}>{w.status === 'pending' ? 'Pay or refuse' : 'Open'}</button></td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
          {more}
          <h2 className="block-title">Balance of each vendor</h2>
          {data.vendors.length === 0 ? <p className="quiet">A vendor appears here after the first finished booking.</p> : (
            <table>
              <thead><tr><th>Vendor</th><th className="number">Earned</th><th className="number">Cash taken</th><th className="number">Paid</th><th className="number">To pay</th><th><span className="sr">Record</span></th></tr></thead>
              <tbody>
                {data.vendors.map(v => (
                  <tr key={v.id}>
                    <td><strong>{v.name}</strong><small>{v.jobs} finished</small></td>
                    <td data-label="Earned after commission" className="number">{rupees(v.earned)}</td>
                    <td data-label="Cash taken" className="number">{rupees(v.cash)}</td>
                    <td data-label="Paid" className="number">{rupees(v.paid)}</td>
                    <td data-label="To pay" className="number"><strong>{v.due < 0 ? `Owes ${rupees(-v.due)}` : rupees(v.due)}</strong>{v.waiting > 0 && <small>{rupees(v.waiting)} not paid by customers yet</small>}</td>
                    <td className="edit">{v.due !== 0 && <button className="outline" aria-label={`${v.due > 0 ? 'Record payout to' : 'Record money from'} ${v.name}`} onClick={() => setVendor(v)}>{v.due > 0 ? 'Record payout' : 'Record money in'}</button>}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </>
      )}
      {open && <RequestDialog w={open} onLoggedOut={onLoggedOut} onClose={() => { setOpen(null); reload(); }} />}
      {vendor && (
        <Dialog title={vendor.due > 0 ? `Payout to ${vendor.name}` : `Money from ${vendor.name}`} onClose={() => setVendor(null)}>
          <p>{vendor.due > 0 ? 'Pay the vendor first, then write it down here. No money is sent from this page.' : 'Write down commission that the vendor has paid to you.'}</p>
          {vendor.due > 0 && vendor.requested > 0 && <p className="notice">This vendor has asked for {rupees(vendor.requested)}. Answer that request above, so it is not paid twice.</p>}
          <MoneyForm
            label={vendor.due > 0 ? 'Save payout' : 'Save'} amount={Math.abs(vendor.due)} onLoggedOut={onLoggedOut}
            onSave={async body => {
              await (vendor.due > 0 ? api.payout({ vendorId: vendor.id, ...body }) : api.payin(vendor.id, body));
              setVendor(null);
              reload();
            }}
          />
        </Dialog>
      )}
    </main>
  );
}

function RequestDialog({ w, onClose, onLoggedOut }: { w: Withdrawal; onClose: () => void } & PageProps) {
  const [method, setMethod] = useState('Net banking');
  const [reference, setReference] = useState('');
  const [reason, setReason] = useState('');
  const { busy, error, run } = useWork(onLoggedOut);
  const answer = (body: object) =>
    run(async () => {
      await api.decideWithdrawal(w.id, body);
      onClose();
    });
  return (
    <Dialog title={`${rupees(w.amount)} to ${w.vendor.name}`} onClose={onClose}>
      <p><span className={`state ${STATES[w.status].color}`}>{STATES[w.status].label}</span> Asked on {timeOf(w.createdAt)}</p>
      <dl>
        <dt>Account holder</dt><dd>{w.holder}</dd>
        <dt>Account number</dt><dd>{w.account}</dd>
        <dt>IFSC</dt><dd>{w.ifsc}</dd>
        <dt>Mobile</dt><dd><Phone number={w.vendor.mobile} /></dd>
        {w.payment && <><dt>Paid by</dt><dd>{w.payment.method}, {w.payment.note}</dd></>}
        {w.reason && <><dt>Refused</dt><dd>{w.reason}</dd></>}
        {w.decidedAt && <><dt>Answered</dt><dd>{timeOf(w.decidedAt)}</dd></>}
      </dl>
      {w.status === 'pending' && (
        <section>
          <h3>Your answer</h3>
          <form className="stack" onSubmit={event => { event.preventDefault(); answer({ pay: true, method, reference }); }}>
            <p>Send {rupees(w.amount)} to this account first. No money is sent from this page.</p>
            <div className="row">
              <label>Method<select value={method} onChange={e => setMethod(e.target.value)}>{METHODS.map(m => <option key={m}>{m}</option>)}</select></label>
              <label>Transaction number<input data-typed="" required maxLength={100} placeholder="UTR or reference" value={reference} onChange={e => setReference(e.target.value)} /></label>
            </div>
            <button disabled={busy}>I have paid it</button>
          </form>
          <form className="stack" onSubmit={event => { event.preventDefault(); answer({ pay: false, reason }); }}>
            <label>
              Or refuse, with a reason
              <textarea rows={2} maxLength={300} required placeholder="The vendor sees it in the app" value={reason} onChange={e => setReason(e.target.value)} />
            </label>
            <button className="outline danger" disabled={busy}>Refuse</button>
          </form>
          {error && <p role="alert" className="error">{error}</p>}
        </section>
      )}
    </Dialog>
  );
}
