import { useCallback, useState } from 'react';
import { api, Booking } from './api';
import { Dialog, KIND, MoneyForm, PageProps, Phone, ReplyForm, rupees, timeOf, useData, useWork } from './common';

type Line = { label: string; amount: string };
const noLine: Line = { label: '', amount: '' };

export default function BookingDialog({ number, onClose, onLoggedOut }: { number: number; onClose: () => void } & PageProps) {
  const ask = useCallback(() => api.booking(number), [number]);
  const { data, error: problem, reload } = useData(ask, onLoggedOut);
  /** The answer to the last change; newer than what was loaded. */
  const [changed, setChanged] = useState<Booking | null>(null);
  const b = changed ?? data;
  const refresh = () => {
    setChanged(null);
    reload();
  };
  return (
    <Dialog title={b ? `${b.id}: ${b.title}` : `AD${number}`} onClose={onClose}>
      {problem && <p role="alert" className="error">{problem}</p>}
      {b && <Work b={b} onChange={setChanged} onStale={refresh} onLoggedOut={onLoggedOut} />}
    </Dialog>
  );
}

function Work({ b, onChange, onStale, onLoggedOut }: {
  b: Booking;
  onChange: (b: Booking) => void;
  onStale: () => void;
} & PageProps) {
  const { busy, error, run } = useWork(onLoggedOut);
  const [visit, setVisit] = useState('');
  const [reason, setReason] = useState('');
  const [lines, setLines] = useState<Line[]>([noLine]);
  const [note, setNote] = useState('');
  const work = (what: string, body: object) =>
    run(
      async () => onChange(await api.work(b.number, what, body)),
      // Someone else was faster: show how it is now, with the message.
      problem => problem.status === 409 && onStale(),
    );
  const kept = b.received - b.refunded;
  const due = b.cancelled ? 0 : b.total - b.received;
  const changeLine = (i: number, change: Partial<Line>) =>
    setLines(lines.map((line, n) => (n === i ? { ...line, ...change } : line)));

  return (
    <>
      <p>
        <strong className={`state ${b.cancelled ? 'cancelled' : b.open ? 'open' : 'done'}`}>{b.status}</strong>{' '}
        <span className="quiet">{KIND[b.kind]}, booked {timeOf(b.createdAt)}</span>
      </p>
      <ol className="steps" aria-label="Steps">
        {b.steps.map((step, i) => (
          <li key={step} className={i <= b.step ? 'reached' : ''} aria-current={i === b.step ? 'step' : undefined}>{step}</li>
        ))}
      </ol>
      {error && <p role="alert" className="error">{error}</p>}
      {b.next && (
        <button disabled={busy} onClick={() => work('step', { from: b.step })}>Move to: {b.next}</button>
      )}
      {b.open && b.quote?.status === 'sent' && <p className="quiet">Waiting for the customer to answer the quotation.</p>}

      <section>
        <h3>Customer and booking</h3>
        <dl>
          <dt>Customer</dt><dd>{b.user.name ?? 'No name'} ({b.user.kind}), <Phone number={b.user.mobile} /></dd>
          <dt>When</dt><dd>{b.when}</dd>
          <dt>Address</dt><dd>{b.address}</dd>
          {b.details.map(([key, value]) => [<dt key={key}>{key}</dt>, <dd key={key + ' value'}>{value}</dd>])}
        </dl>
      </section>

      {b.open && (
        <section>
          <h3>Vendor</h3>
          {b.vendors.length === 0 && !b.vendorId ? (
            <p className="quiet">No approved vendor takes this kind of booking yet. Add one in <a href="#vendors">Vendors</a>.</p>
          ) : (
            <select
              aria-label="Vendor"
              disabled={busy}
              value={b.vendorId ?? ''}
              onChange={e => work('vendor', { vendorId: e.target.value || null })}
            >
              <option value="">Not given to a vendor</option>
              {b.vendorId && !b.vendors.some(v => v.id === b.vendorId) && (
                <option value={b.vendorId}>{b.vendorName} (no longer approved)</option>
              )}
              {b.vendors.map(v => <option key={v.id} value={v.id}>{v.name}, {v.city}</option>)}
            </select>
          )}
        </section>
      )}
      {!b.open && b.vendorName && <section><h3>Vendor</h3><p>{b.vendorName}</p></section>}

      {b.quote && (
        <section>
          <h3>Quotation {b.quote.version}</h3>
          <p>{{ sent: 'Sent to the customer', change: 'The customer asked for a change', approved: 'Approved by the customer' }[b.quote.status]}</p>
          {b.quote.message && <blockquote>{b.quote.message}</blockquote>}
          <p className="quiet">{b.quote.note}</p>
        </section>
      )}
      {b.canQuote && (
        <section>
          <h3>{b.quote ? 'Send a new quotation' : 'Send a quotation'}</h3>
          <form
            className="stack"
            onSubmit={async event => {
              event.preventDefault();
              const bill = lines.map(({ label, amount }) => ({ label, amount: Number(amount) }));
              if (await work('quote', { bill, note })) {
                setLines([noLine]);
                setNote('');
              }
            }}
          >
            {lines.map((line, i) => (
              <div className="row line" key={i}>
                <input aria-label={`Work ${i + 1}`} placeholder="Work or material" data-typed="" required maxLength={60} value={line.label} onChange={e => changeLine(i, { label: e.target.value })} />
                <input aria-label={`Amount ${i + 1} in rupees`} placeholder="₹" data-typed="" type="number" min={1} step={1} required value={line.amount} onChange={e => changeLine(i, { amount: e.target.value })} onWheel={e => e.currentTarget.blur()} />
                <button type="button" className="plain" aria-label={`Remove line ${i + 1}`} disabled={lines.length === 1} onClick={() => setLines(lines.filter((_, n) => n !== i))}>Remove</button>
              </div>
            ))}
            <p>
              <button type="button" className="outline" disabled={lines.length >= 20} onClick={() => setLines([...lines, noLine])}>Add a line</button>{' '}
              Total {rupees(lines.reduce((sum, line) => sum + Number(line.amount), 0))}
            </p>
            <textarea aria-label="Note for the customer" placeholder="Note for the customer: what is included and how long it takes" rows={2} required maxLength={500} value={note} onChange={e => setNote(e.target.value)} />
            <button disabled={busy}>Send quotation</button>
          </form>
        </section>
      )}

      {b.visitsTotal !== null && (
        <section>
          <h3>Visits: {b.visits.length} of {b.visitsTotal}</h3>
          {b.visits.length > 0 && <ul className="log">{b.visits.map(v => <li key={v.id}><small>{timeOf(v.at)}</small>{v.text}</li>)}</ul>}
          {b.canVisit ? (
            <form
              className="stack"
              onSubmit={async event => {
                event.preventDefault();
                if (await work('visit', { text: visit })) {
                  setVisit('');
                }
              }}
            >
              <textarea aria-label="Visit report" placeholder="What was done on this visit" rows={2} required maxLength={500} value={visit} onChange={e => setVisit(e.target.value)} />
              <button className="outline" disabled={busy}>Add visit report</button>
            </form>
          ) : b.open && b.visits.length < b.visitsTotal && <p className="quiet">Reports can be added once visits are running.</p>}
        </section>
      )}

      <section>
        <h3>Bill and payments</h3>
        {b.bill.length === 0 ? <p className="quiet">No price yet.</p> : (
          <dl className="bill">
            {b.bill.map((line, i) => [<dt key={i}>{line.label}</dt>, <dd key={i + ' amount'}>{rupees(line.amount)}</dd>])}
            <dt><strong>Total</strong></dt><dd><strong>{rupees(b.total)}</strong></dd>
            <dt>Received</dt><dd>{rupees(b.received)}</dd>
            {b.refunded > 0 && [<dt key="r">Returned</dt>, <dd key="ra">{rupees(b.refunded)}</dd>]}
            {due > 0 && [<dt key="d">Still to receive</dt>, <dd key="da">{rupees(due)}</dd>]}
          </dl>
        )}
        {b.payment && <p className="quiet">The customer chose {b.payment}. Online payments appear here by themselves. Write down only money that you received or returned in another way.</p>}
        {b.payments.length > 0 && (
          <ul className="log">
            {b.payments.map(p => (
              <li key={p.id}>
                <small>{timeOf(p.at)}, {p.by}</small>
                {p.kind === 'refund' ? 'Returned' : 'Received'} {rupees(p.amount)}, {p.method}{p.note && `, ${p.note}`}
              </li>
            ))}
          </ul>
        )}
        {b.payments.some(p => p.by === 'Razorpay') && kept > 0 && (
          <p className="quiet">To return an online payment, refund it in the Razorpay Dashboard first, then record it here.</p>
        )}
        {due > 0 && (
          <details>
            <summary>Record a payment received</summary>
            <MoneyForm
              key={due} label="Save payment" amount={due} onLoggedOut={onLoggedOut}
              onSave={async body => onChange(await api.work(b.number, 'payment', { kind: 'received', ...body }))}
            />
          </details>
        )}
        {kept > 0 && (
          <details>
            <summary>Record money returned</summary>
            <MoneyForm
              key={kept} label="Save refund" amount={b.cancelled ? kept : Math.min(kept, b.deposit || kept)} onLoggedOut={onLoggedOut}
              onSave={async body => onChange(await api.work(b.number, 'payment', { kind: 'refund', ...body }))}
            />
          </details>
        )}
      </section>

      {b.requests.length > 0 && (
        <section>
          <h3>Requests about this booking</h3>
          {b.requests.map(r => (
            <div key={r.id} className="request">
              <p>{r.text}</p>
              {r.reply ? <blockquote>{r.reply}</blockquote> : <ReplyForm id={r.id} onDone={onStale} onLoggedOut={onLoggedOut} />}
            </div>
          ))}
        </section>
      )}
      {b.rating !== null && <section><h3>Rating: {b.rating} of 5</h3><p>{b.review || <span className="quiet">No words written.</span>}</p></section>}

      <section>
        <h3>History</h3>
        <ul className="log">
          {[...b.events].reverse().map(e => <li key={e.id}><small>{timeOf(e.at)}{e.own && ', customer'}</small>{e.text}</li>)}
          <li><small>{timeOf(b.createdAt)}, customer</small>{b.steps[0]}</li>
        </ul>
      </section>

      {b.open && (
        <details>
          <summary className="danger">Cancel this booking</summary>
          <form
            className="stack"
            onSubmit={async event => {
              event.preventDefault();
              if (confirm(`Cancel ${b.id}? This cannot be undone.`) && (await work('cancel', { reason }))) {
                setReason('');
              }
            }}
          >
            <textarea aria-label="Reason" placeholder="Reason. The customer sees it." rows={2} required maxLength={200} value={reason} onChange={e => setReason(e.target.value)} />
            <button className="outline danger" disabled={busy}>Cancel booking</button>
          </form>
        </details>
      )}
    </>
  );
}
