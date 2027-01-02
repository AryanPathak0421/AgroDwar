import { useCallback, useState } from 'react';
import { api, VendorMoney, Withdrawal } from './api';
import { Settle } from './Vendors';
import { Dialog, METHODS, MoneyForm, PageProps, Phone, rupees, timeOf, usePages, useWork } from './common';

const STATES = {
  pending: { label: 'Waiting', color: 'new' },
  approved: { label: 'Approved, to be sent', color: 'open' },
  paid: { label: 'Paid', color: '' },
  rejected: { label: 'Refused', color: 'cancelled' },
};

export default function Payouts({ status, onLoggedOut }: { status: string } & PageProps) {
  const [state, setState] = useState(status);
  const ask = useCallback((page: number) => api.withdrawals(state, page), [state]);
  const { data, busy, more, problem, reload } = usePages(ask, x => x.id, onLoggedOut);
  const [open, setOpen] = useState<Withdrawal | null>(null);
  const [vendor, setVendor] = useState<VendorMoney | null>(null);
  const sum = (key: 'wallet' | 'owed' | 'paid') => data!.vendors.reduce((n, v) => n + v[key], 0);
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
              ['In wallets', sum('wallet'), 'To pay to all vendors'],
              ['Vendors owe', sum('owed'), 'Commission of cash bookings'],
              ['Paid', sum('paid'), 'In all'],
            ].map(([title, n, note]) => (
              <div key={title} className="panel"><span>{title}</span><strong>{rupees(n)}</strong><small>{note}</small></div>
            ))}
          </div>
          <h2 className="block-title">Requests</h2>
          <div className="filters">
            <select aria-label="Status" value={state} onChange={e => setState(e.target.value)}>
              <option value="">Any status</option>
              <option value="open">Not paid yet</option>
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
                    <td><strong>{w.vendor.name}</strong>{w.changed && ['pending', 'approved'].includes(w.status) && <> <span className="state new">New account</span></>}<small>{w.vendor.city}</small></td>
                    <td data-label="Asked on">{timeOf(w.createdAt)}</td>
                    <td data-label="Status"><span className={`state ${STATES[w.status].color}`}>{STATES[w.status].label}</span><small>{w.payment ? `${w.payment.method}, ${w.payment.note}` : w.reason}</small></td>
                    <td data-label="Amount" className="number"><strong>{rupees(w.amount)}</strong></td>
                    <td className="edit"><button className="outline" aria-label={`Open the request of ${w.vendor.name}`} onClick={() => setOpen(w)}>{w.status === 'pending' ? 'Check' : w.status === 'approved' ? 'Pay' : 'Open'}</button></td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
          {more}
          <h2 className="block-title">Balance of each vendor</h2>
          {data.vendors.length === 0 ? <p className="quiet">A vendor appears here after the first finished booking.</p> : (
            <table>
              <thead><tr><th>Vendor</th><th className="number">Earned</th><th className="number">Paid</th><th className="number">Wallet</th><th className="number">Owes</th><th><span className="sr">Record</span></th></tr></thead>
              <tbody>
                {data.vendors.map(v => (
                  <tr key={v.id}>
                    <td><a href={`#ledger/${v.id}`}><strong>{v.name}</strong></a><small>{v.jobs} finished</small></td>
                    <td data-label="Earned after commission" className="number">{rupees(v.earned)}</td>
                    <td data-label="Paid" className="number">{rupees(v.paid)}</td>
                    <td data-label="Wallet" className="number"><strong>{rupees(v.wallet)}</strong>{v.waiting > 0 && <small>{rupees(v.waiting)} more when customers have paid</small>}</td>
                    <td data-label="Owes" className="number">{v.owed ? rupees(v.owed) : '–'}{v.blocked && <small>Payouts stopped</small>}</td>
                    <td className="edit">{(v.free > 0 || v.owed > 0) && <button className="outline" aria-label={`Settle with ${v.name}`} onClick={() => setVendor(v)}>Settle</button>}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </>
      )}
      {open && <RequestDialog w={open} onLoggedOut={onLoggedOut} onClose={() => { setOpen(null); reload(); }} />}
      {vendor && (
        <Dialog title={`Settle with ${vendor.name}`} onClose={() => setVendor(null)}>
          <dl className="bill">
            <dt>In the wallet</dt><dd>{rupees(vendor.wallet)}</dd>
            {vendor.requested > 0 && <><dt>Of this asked for above</dt><dd>{rupees(vendor.requested)}</dd></>}
            <dt>Commission owed</dt><dd>{rupees(vendor.owed)}</dd>
          </dl>
          {vendor.owed > 0 && <Settle vendor={vendor} onDone={() => { setVendor(null); reload(); }} onLoggedOut={onLoggedOut} />}
          {vendor.free > 0 && (
            <details>
              <summary>Record a payout without a request</summary>
              <p>Pay the vendor first, then write it down here. No money is sent from this page.</p>
              <MoneyForm
                label="Save payout" amount={vendor.free} onLoggedOut={onLoggedOut}
                onSave={async body => {
                  await api.payout({ vendorId: vendor.id, ...body });
                  setVendor(null);
                  reload();
                }}
              />
            </details>
          )}
        </Dialog>
      )}
    </main>
  );
}

function RequestDialog({ w, onClose, onLoggedOut }: { w: Withdrawal; onClose: () => void } & PageProps) {
  const [method, setMethod] = useState(w.account ? 'Net banking' : 'UPI');
  const [reference, setReference] = useState('');
  const [reason, setReason] = useState('');
  const { busy, error, run } = useWork(onLoggedOut);
  const open = w.status === 'pending' || w.status === 'approved';
  const answer = (body: object | null) =>
    run(async () => {
      await (body ? api.decideWithdrawal(w.id, body) : api.approveWithdrawal(w.id));
      onClose();
    });
  return (
    <Dialog title={`${rupees(w.amount)} to ${w.vendor.name}`} onClose={onClose}>
      <p><span className={`state ${STATES[w.status].color}`}>{STATES[w.status].label}</span> Asked on {timeOf(w.createdAt)}</p>
      <dl>
        <dt>Name</dt><dd>{w.holder}</dd>
        {w.account && <><dt>Account number</dt><dd>{w.account}</dd><dt>IFSC</dt><dd>{w.ifsc}</dd></>}
        {w.upi && <><dt>UPI ID</dt><dd>{w.upi}</dd></>}
        <dt>Mobile</dt><dd><Phone number={w.mobile || w.vendor.mobile} /></dd>
        {w.payment && <><dt>Paid by</dt><dd>{w.payment.method}, {w.payment.note}</dd></>}
        {w.reason && <><dt>Refused</dt><dd>{w.reason}</dd></>}
        {w.decidedAt && <><dt>Answered</dt><dd>{timeOf(w.decidedAt)}</dd></>}
      </dl>
      {w.qr && <a href={`/v1/admin/papers/${w.qr}`} target="_blank" rel="noreferrer"><img className="offer-photo" src={`/v1/admin/papers/${w.qr}`} alt="QR code of the vendor" /></a>}
      {w.changed && open && <p className="notice">The account, UPI ID or QR code is another one than in the payout before. Call the vendor before you pay.</p>}
      {open && (
        <section>
          <h3>Your answer</h3>
          {w.status === 'pending' && (
            <div className="stack">
              <p>Tell the vendor that it is right, if the money goes out later.</p>
              <button className="outline" disabled={busy} onClick={() => answer(null)}>Approve, pay later</button>
            </div>
          )}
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
