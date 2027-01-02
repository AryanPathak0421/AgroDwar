import { useCallback, useState } from 'react';
import { api, Booking } from './api';
import { askFirst, Dialog, KIND, MoneyForm, PageProps, Phone, ReplyForm, rupees, timeOf, useData, useMay, useWork } from './common';

type Line = { label: string; amount: string };
/** The same reasons as on the server. */
const CHARGES = ['Extra time', 'Late return', 'Damage', 'Fuel', 'Cleaning', 'Other'];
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

function Charge({ deposit, busy, onSave }: { deposit: number; busy: boolean; onSave: (body: object) => void }) {
  const [reason, setReason] = useState(CHARGES[0]);
  const [from, setFrom] = useState('bill');
  const [amount, setAmount] = useState('');
  const [note, setNote] = useState('');
  return (
    <form
      className="stack"
      onSubmit={event => {
        event.preventDefault();
        onSave({ reason, from, amount: Number(amount), note });
      }}
    >
      <div className="row">
        <label>
          Reason
          <select
            value={reason}
            onChange={e => {
              setReason(e.target.value);
              // More days are paid like rent; the rest usually comes out of the deposit.
              setFrom(e.target.value === 'Extra time' || !deposit ? 'bill' : 'deposit');
            }}
          >
            {CHARGES.map(x => <option key={x}>{x}</option>)}
          </select>
        </label>
        <label>
          Amount (₹)
          <input type="number" min={1} step={1} max={from === 'deposit' ? deposit : undefined} required data-typed="" value={amount} onChange={e => setAmount(e.target.value)} onWheel={e => e.currentTarget.blur()} />
        </label>
      </div>
      <label>
        How it is paid
        <select value={from} onChange={e => setFrom(e.target.value)}>
          <option value="bill">Added to the bill, the customer pays it</option>
          {deposit > 0 && <option value="deposit">Taken from the deposit</option>}
        </select>
      </label>
      <label>
        Note for the customer
        <input data-typed="" maxLength={80} required={reason === 'Other'} placeholder='Such as "2 more days" or "Broken lamp"' value={note} onChange={e => setNote(e.target.value)} />
      </label>
      <button className="outline" disabled={busy}>Add charge</button>
    </form>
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
  const may = useMay('bookings');
  const money = useMay('money');
  const kept = b.received - b.refunded;
  const due = b.cancelled ? 0 : b.total - b.received;
  /** What goes back now: all of a cancelled booking, else what is left of the deposit. */
  const toReturn = b.cancelled ? kept : b.deposit ? Math.max(0, kept - (b.total - b.deposit)) : 0;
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
      {may && b.next && (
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

      {may && b.open && (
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
      {!(may && b.open) && b.vendorName && <section><h3>Vendor</h3><p>{b.vendorName}</p></section>}
      {money && b.split && b.bill.length > 0 && <Share b={b} />}

      {b.quote && (
        <section>
          <h3>Quotation {b.quote.version}</h3>
          <p>{{ sent: 'Sent to the customer', change: 'The customer asked for a change', approved: 'Approved by the customer' }[b.quote.status]}</p>
          {b.quote.message && <blockquote>{b.quote.message}</blockquote>}
          <p className="quiet">{b.quote.note}</p>
        </section>
      )}
      {may && b.canQuote && (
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
          {may && b.canVisit ? (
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

      {may && b.canCharge && (
        <section>
          <h3>Extra time, damage and other charges</h3>
          <p className="quiet">Look at the machine when it comes back. {b.deposit ? `${rupees(b.deposit)} of the deposit can be used.` : 'No deposit is left.'}</p>
          <details>
            <summary>Add a charge</summary>
            <Charge key={`${b.total} ${b.deposit}`} deposit={b.refunded ? 0 : b.deposit} busy={busy} onSave={body => work('charge', body)} />
          </details>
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
        {b.refunds.some(r => r.status !== 'done') && (
          <ul className="log">
            {b.refunds.filter(r => r.status !== 'done').map(r => (
              <li key={r.id}>
                <small>{timeOf(r.createdAt)}, {r.by}</small>
                Refund of {rupees(r.amount)} {r.status === 'failed' ? <strong className="error">failed: {r.problem}</strong> : 'is on its way at Razorpay'}
              </li>
            ))}
          </ul>
        )}
        {money && due > 0 && (
          <details>
            <summary>Record a payment received</summary>
            <MoneyForm
              key={due} label="Save payment" amount={due} onLoggedOut={onLoggedOut}
              onSave={async body => onChange(await api.work(b.number, 'payment', { kind: 'received', ...body }))}
            />
          </details>
        )}
        {toReturn > 0 && (b.cancelled || b.kind === 'rental') && (
          <p className="notice">{b.cancelled ? 'To return to the customer' : 'Deposit to return after the check'}: <strong>{rupees(toReturn)}</strong></p>
        )}
        {money && b.refundable > 0 && (
          <details>
            <summary>Refund through Razorpay</summary>
            <Refund key={b.refundable} b={b} start={Math.min(toReturn || b.refundable, b.refundable)} onChange={onChange} onLoggedOut={onLoggedOut} />
          </details>
        )}
        {money && kept > 0 && (
          <details>
            <summary>Record money returned by hand</summary>
            {b.refundable > 0 && <p className="quiet">For money that you gave back in another way. Use the refund above for online payments.</p>}
            <MoneyForm
              key={`${kept} ${toReturn}`} label="Save refund" amount={toReturn || kept} onLoggedOut={onLoggedOut}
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
          {[...b.events].reverse().map(e => <li key={e.id}><small>{timeOf(e.at)}{e.own && ', customer'}{e.office && ', only the office sees this'}</small>{e.text}</li>)}
          <li><small>{timeOf(b.createdAt)}, customer</small>{b.steps[0]}</li>
        </ul>
      </section>

      {may && b.open && (
        <details>
          <summary className="danger">Cancel this booking</summary>
          <form
            className="stack"
            onSubmit={async event => {
              event.preventDefault();
              const sure = await askFirst(`Cancel ${b.id}?`, 'The customer sees the reason. This cannot be undone.', 'Cancel booking', 'Keep it');
              if (sure && (await work('cancel', { reason }))) {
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

/** Who gets what, line by line. */
function Share({ b }: { b: Booking }) {
  const { vendor, platform } = b.split!;
  const taken = b.lines.reduce((sum, l) => sum + (l.commission ?? 0), 0);
  return (
    <section>
      <h3>Commission</h3>
      <dl className="bill">
        {b.lines.length === 0 && <><dt>{b.commission}% of everything, as agreed before there were categories</dt><dd>{rupees(platform)}</dd></>}
        {b.lines.map(l => [
          <dt key={l.id}>{l.name}{l.quantity > 1 && ` x ${l.quantity}`}<small>{l.category}, {l.rate}% of {rupees(l.amount)}</small></dt>,
          <dd key={`${l.id} amount`}>{rupees(l.commission ?? 0)}</dd>,
        ])}
        {b.lines.length > 0 && taken !== platform && <><dt>Coupon, paid by the office</dt><dd>− {rupees(taken - platform)}</dd></>}
        <dt><strong>The office keeps</strong></dt><dd><strong>{rupees(platform)}</strong></dd>
        <dt><strong>The vendor gets</strong></dt><dd><strong>{rupees(vendor)}</strong></dd>
      </dl>
      <p className="quiet">
        {b.settledAt ? `In the ledger since ${timeOf(b.settledAt)}.` : b.cancelled ? 'Cancelled, so nothing is shared.' : 'Goes to the ledger once it is finished and paid.'}
        {b.specialRate !== null && ` ${b.specialRate}% was agreed with this vendor.`}
      </p>
    </section>
  );
}

function Refund({ b, start, onChange, onLoggedOut }: { b: Booking; start: number; onChange: (b: Booking) => void } & PageProps) {
  const [amount, setAmount] = useState(String(start));
  const [reason, setReason] = useState('');
  const { busy, error, run } = useWork(onLoggedOut);
  return (
    <form
      className="stack"
      onSubmit={async event => {
        event.preventDefault();
        const text = `${rupees(amount)} goes back to ${b.user.name ?? 'the customer'} right away. This cannot be undone.`;
        if (await askFirst('Refund this money?', text, 'Refund', 'Not yet')) {
          await run(async () => onChange(await api.refund(b.number, Number(amount), reason)));
        }
      }}
    >
      <p className="quiet">
        Up to {rupees(b.refundable)}, to the account the customer paid from.
        {b.settledAt && b.vendorId && ' The vendor and the office both give back their part.'}
      </p>
      <label>
        Amount (₹)
        <input
          type="number" min={1} max={b.refundable} step={1} required data-typed={start} value={amount}
          onChange={e => setAmount(e.target.value)} onWheel={e => e.currentTarget.blur()}
        />
      </label>
      <label>Reason<input data-typed="" required maxLength={200} value={reason} onChange={e => setReason(e.target.value)} /></label>
      {error && <p role="alert" className="error">{error}</p>}
      <button disabled={busy}>{busy ? 'Please wait' : 'Refund'}</button>
    </form>
  );
}
