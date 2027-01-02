import { FormEvent, useState } from 'react';
import { api, Subscriber, Subscriptions as Data, VendorPlan } from './api';
import { dateOf, Dialog, METHODS, MoneyForm, PageProps, Phone, rupees, useData, useWork } from './common';

const STATES: Record<Subscriber['state'], { text: string; look: string }> = {
  active: { text: 'Active', look: 'done' },
  ending: { text: 'Ends soon', look: 'new' },
  upcoming: { text: 'Starts later', look: 'open' },
  ended: { text: 'Ended', look: 'cancelled' },
  none: { text: 'No subscription', look: 'off' },
};
type Filter = '' | 'active' | 'ending' | 'due' | 'ended' | 'none';
const fits = (v: Subscriber, filter: Filter) =>
  !filter || (filter === 'due' ? v.due > 0 : filter === 'active' ? v.state === 'active' || v.state === 'ending' : v.state === filter);
const State = ({ state }: { state: Subscriber['state'] }) => (
  <span className={`state ${STATES[state].look}`}>{STATES[state].text}</span>
);
/** The term that runs today, else the newest one that was not stopped. */
const mainTerm = (v: Subscriber, today: string) => {
  const live = v.terms.filter(t => !t.cancelledOn);
  return live.find(t => t.startsOn <= today && today <= t.endsOn) ?? live[0];
};

function StartForm({ vendor, plans, onSave, onLoggedOut }: {
  vendor: Subscriber; plans: VendorPlan[]; onSave: (body: object) => Promise<unknown>;
} & PageProps) {
  const last = vendor.terms[0];
  const [planId, setPlanId] = useState((plans.find(p => p.name === last?.plan) ?? plans[0]).id);
  const [period, setPeriod] = useState(last?.period ?? 'Monthly');
  const [startsOn, setStartsOn] = useState(vendor.next);
  const [method, setMethod] = useState('');
  const [note, setNote] = useState('');
  const { busy, error, run } = useWork(onLoggedOut);
  const plan = plans.find(p => p.id === planId) ?? plans[0];
  const price = period === 'Yearly' ? plan.yearly : plan.monthly;
  const saving = plan.monthly * 12 - plan.yearly;
  const save = (event: FormEvent) => {
    event.preventDefault();
    run(() => onSave({ planId: plan.id, period, price, startsOn, paid: method ? { method, note } : null }));
  };
  return (
    <form className="stack" onSubmit={save}>
      <div className="row">
        <label>
          Plan
          <select value={plan.id} onChange={e => setPlanId(e.target.value)}>
            {plans.map(p => <option key={p.id} value={p.id}>{p.name}</option>)}
          </select>
        </label>
        <label>
          Period
          <select value={period} onChange={e => setPeriod(e.target.value as typeof period)}>
            <option value="Monthly">1 month, {rupees(plan.monthly)}</option>
            <option value="Yearly">1 year, {rupees(plan.yearly)}</option>
          </select>
        </label>
        <label>
          First day
          <input type="date" required value={startsOn} onChange={e => setStartsOn(e.target.value)} />
        </label>
        <label>
          Payment
          <select value={method} onChange={e => setMethod(e.target.value)}>
            <option value="">Not paid yet</option>
            {METHODS.map(m => <option key={m} value={m}>Paid by {m === 'UPI' ? m : m.toLowerCase()}</option>)}
          </select>
        </label>
      </div>
      {method && (
        <label>
          Note
          <input data-typed="" maxLength={200} placeholder="Such as the UPI reference number" value={note} onChange={e => setNote(e.target.value)} />
        </label>
      )}
      {(plan.points.length > 0 || (period === 'Yearly' && saving > 0)) && (
        <p className="quiet">
          {plan.points.join(', ')}{plan.points.length > 0 && '. '}
          {period === 'Yearly' && saving > 0 && `Saves ${rupees(saving)} compared with 12 single months.`}
        </p>
      )}
      {error && <p role="alert" className="error">{error}</p>}
      <button disabled={busy}>{last ? 'Renew' : 'Start'} for {rupees(price)}</button>
    </form>
  );
}

function Stop({ id, name, onDone, onLoggedOut }: { id: number; name: string; onDone: (data: Data) => void } & PageProps) {
  const [reason, setReason] = useState('');
  const { busy, error, run } = useWork(onLoggedOut);
  return (
    <details>
      <summary className="danger">Stop {name}</summary>
      <form
        className="stack"
        onSubmit={event => {
          event.preventDefault();
          run(async () => onDone(await api.stopSubscription(id, reason)));
        }}
      >
        <p>It ends today and cannot be brought back. Money already received stays in the accounts.</p>
        <label>Reason<input data-typed="" required maxLength={200} value={reason} onChange={e => setReason(e.target.value)} /></label>
        {error && <p role="alert" className="error">{error}</p>}
        <button className="danger solid" disabled={busy}>Stop subscription</button>
      </form>
    </details>
  );
}

function Details({ vendor: v, data, onChange, onLoggedOut }: {
  vendor: Subscriber; data: Data; onChange: (data: Data) => void;
} & PageProps) {
  const open = v.terms.filter(t => !t.cancelledOn && t.endsOn >= data.today);
  const form = data.plans.length ? (
    <StartForm
      key={v.terms.length + v.next} vendor={v} plans={data.plans} onLoggedOut={onLoggedOut}
      onSave={async body => onChange(await api.subscribe(v.id, body))}
    />
  ) : <p>No plan is offered now. <a href="#vendorplans">Add a vendor plan</a> first.</p>;
  return (
    <>
      <p>
        <State state={v.state} /> <span className="quiet">{v.until && `Last day ${dateOf(v.until)}`}</span>
      </p>
      <p><Phone number={v.mobile} />, {v.city}{!v.active && ', not approved'}</p>
      {v.terms.filter(t => t.due > 0).map(t => (
        <section key={t.id}>
          <h3>{rupees(t.due)} still to receive</h3>
          <p className="quiet">{t.plan}, {dateOf(t.startsOn)} to {dateOf(t.endsOn)}. Write it down after the vendor has paid.</p>
          <MoneyForm
            key={t.due} label="Save payment" amount={t.due} onLoggedOut={onLoggedOut}
            onSave={async body => onChange(await api.paySubscription(t.id, body))}
          />
        </section>
      ))}
      <section>
        <h3>{v.terms.length ? 'Renew' : 'Start a subscription'}</h3>
        {v.state === 'active' || v.state === 'upcoming' ? (
          // Folded, so a second press right after a renewal does not add another one.
          <details key={v.terms.length}>
            <summary>Renew early, from {dateOf(v.next)}</summary>
            {form}
          </details>
        ) : form}
      </section>
      {v.terms.length > 0 && (
        <section>
          <h3>History</h3>
          <ul className="log">
            {v.terms.map(t => (
              <li key={t.id}>
                <strong>{t.plan}, {t.period.toLowerCase()}, {rupees(t.price)}</strong>
                <small>{dateOf(t.startsOn)} to {dateOf(t.endsOn)}, added by {t.by}</small>
                {t.cancelledOn && <small>Stopped on {dateOf(t.cancelledOn)}: {t.reason}</small>}
                {t.payments.map(p => (
                  <small key={p.id}>{rupees(p.amount)} received by {p.method} on {dateOf(p.at)}{p.note && `, ${p.note}`}</small>
                ))}
                {t.due > 0 && <small>{rupees(t.due)} not paid</small>}
              </li>
            ))}
          </ul>
          {open.map(t => (
            <Stop key={t.id} id={t.id} name={`${t.plan} (${dateOf(t.startsOn)} to ${dateOf(t.endsOn)})`} onDone={onChange} onLoggedOut={onLoggedOut} />
          ))}
        </section>
      )}
    </>
  );
}

export default function Subscriptions({ status, onLoggedOut }: { status: string } & PageProps) {
  const { data: loaded, error, reload } = useData(api.subscriptions, onLoggedOut);
  /** The answer to the last change; newer than what was loaded. */
  const [changed, setChanged] = useState<Data | null>(null);
  const [filter, setFilter] = useState<Filter>(status as Filter);
  const [query, setQuery] = useState('');
  const [open, setOpen] = useState<string | null>(null);
  const data = changed ?? loaded;
  const vendor = data?.vendors.find(v => v.id === open);
  const words = query.trim().toLowerCase();
  const list = data?.vendors.filter(
    v => fits(v, filter) && `${v.name} ${v.mobile} ${v.city} ${v.terms[0]?.plan ?? ''}`.toLowerCase().includes(words),
  ) ?? [];
  const count = (f: Filter) => data!.vendors.filter(v => fits(v, f)).length;
  return (
    <main>
      <div className="page-head">
        <h1>Subscriptions</h1>
        <a className="button outline" href="#vendorplans">Vendor plans</a>
      </div>
      <p className="quiet">What vendors pay Agro Total for a month or a year. Payments are written down by hand. A vendor whose subscription has ended can still be given bookings.</p>
      {error && <p role="alert" className="message bad">{error} <button className="outline" onClick={reload}>Try again</button></p>}
      {data && data.vendors.length === 0 && <p className="empty">No vendors yet. <a href="#vendors">Add a vendor</a> first.</p>}
      {data && data.vendors.length > 0 && (
        <>
          <div className="counts use">
            {([
              ['active', 'Active', count('active'), `of ${data.vendors.length} vendors`],
              ['ending', 'Ends soon', count('ending'), 'Within 7 days, not renewed'],
              ['due', 'Still to receive', rupees(data.vendors.reduce((n, v) => n + v.due, 0)), count('due') === 1 ? 'From 1 vendor' : `From ${count('due')} vendors`],
            ] as [Filter, string, number | string, string][]).map(([f, name, n, note]) => (
              <button key={f} className="panel" aria-pressed={filter === f} onClick={() => setFilter(filter === f ? '' : f)}>
                {name}<strong>{n}</strong><small>{note}</small>
              </button>
            ))}
            <a className="panel" href="#payments">Received<strong>{rupees(data.received)}</strong><small>From vendors, in all</small></a>
          </div>
          <div className="filters">
            <input type="search" aria-label="Search vendors" placeholder="Search name, number, city or plan" value={query} onChange={e => setQuery(e.target.value)} />
            <select aria-label="Status" value={filter} onChange={e => setFilter(e.target.value as Filter)}>
              <option value="">All vendors</option>
              <option value="active">Active</option>
              <option value="ending">Ends soon</option>
              <option value="due">Payment open</option>
              <option value="ended">Ended</option>
              <option value="none">No subscription</option>
            </select>
            <span className="count" role="status">{list.length} of {data.vendors.length}</span>
          </div>
          {list.length === 0 ? <p className="empty">Nobody found. Try another word or status.</p> : (
            <table className="spaced">
              <thead><tr><th>Vendor</th><th>Plan</th><th>Status</th><th>Valid until</th><th className="number">To receive</th><th><span className="sr">Manage</span></th></tr></thead>
              <tbody>
                {list.map(v => {
                  const term = mainTerm(v, data.today);
                  return (
                    <tr key={v.id}>
                      <td><strong>{v.name}</strong><small>+91 {v.mobile}, {v.city}</small></td>
                      <td data-label="Plan">{term ? <>{term.plan}<small>{term.period}, {rupees(term.price)}</small></> : '–'}</td>
                      <td data-label="Status"><State state={v.state} /></td>
                      <td data-label="Valid until">{v.until ? dateOf(v.until) : '–'}</td>
                      <td data-label="To receive" className="number">{v.due > 0 ? <strong>{rupees(v.due)}</strong> : '–'}</td>
                      <td className="edit">
                        <button className="outline" aria-label={`Manage ${v.name}`} onClick={() => setOpen(v.id)}>
                          {v.state === 'none' ? 'Start' : v.state === 'ending' || v.state === 'ended' ? 'Renew' : 'Manage'}
                        </button>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          )}
        </>
      )}
      {data && vendor && (
        <Dialog title={vendor.name} onClose={() => { setOpen(null); setChanged(null); reload(); }}>
          <Details vendor={vendor} data={data} onChange={setChanged} onLoggedOut={onLoggedOut} />
        </Dialog>
      )}
    </main>
  );
}
