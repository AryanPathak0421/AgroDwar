import { useCallback, useState } from 'react';
import { api, Item, Me, Vendor, VendorMoney, VendorRow, VendorStatus } from './api';
import BookingDialog from './BookingDialog';
import { dateOf, Dialog, MoneyForm, PageProps, Phone, rupees, timeOf, useData, useMay, usePages, useSearch, useWork } from './common';
import ItemForm from './ItemForm';
import { itemState, OfferDialog, OfferText } from './VendorItems';

const STATES: Record<VendorStatus, { label: string; color: string }> = {
  review: { label: 'Waiting for approval', color: 'new' },
  approved: { label: 'Approved', color: '' },
  suspended: { label: 'Suspended', color: 'cancelled' },
  rejected: { label: 'Refused', color: 'cancelled' },
  registering: { label: 'Profile not finished', color: 'open' },
};
const KINDS: Record<string, string> = { service: 'Services', order: 'Products', rental: 'Machine rental', drone: 'Drone spraying' };
const kindsOf = (list: string[]) => list.map(k => KINDS[k] ?? k).join(', ') || '–';

function State({ v }: { v: { status: VendorStatus; asksAgain: boolean } }) {
  return (
    <>
      <span className={`state ${STATES[v.status].color}`}>{STATES[v.status].label}</span>
      {v.asksAgain && <> <span className="state new">Changes to check</span></>}
    </>
  );
}

export default function Vendors({ status, me, onLoggedOut }: { status: string; me: Me } & PageProps) {
  const [state, setState] = useState(status in STATES ? status : '');
  const { text, setText, words } = useSearch();
  const ask = useCallback((page: number) => api.vendors(state, words, page), [state, words]);
  const { data, busy, more, problem, reload } = usePages(ask, x => x.id, onLoggedOut);
  const [open, setOpen] = useState<VendorRow | null>(null);
  const [form, setForm] = useState<{ item?: Item } | null>(null);
  return (
    <main>
      <div className="page-head">
        <h1>Vendors</h1>
        {me.areas.includes('vendors') && <button onClick={() => setForm({})}>Add vendor</button>}
      </div>
      <p className="quiet">Vendors register in the vendor app. Check their papers here and approve them; then they can offer things and get bookings.</p>
      <div className="filters">
        <input
          type="search" aria-label="Search vendors" placeholder="Search name, city or mobile number"
          value={text} onChange={e => setText(e.target.value)}
        />
        <select aria-label="Status" value={state} onChange={e => setState(e.target.value)}>
          <option value="">Any status</option>
          {Object.entries(STATES).map(([id, { label }]) => (
            <option key={id} value={id}>{label}{id === 'review' && data?.waiting ? ` (${data.waiting})` : ''}</option>
          ))}
        </select>
        {data && <span className="count" role="status">{data.total.toLocaleString('en-IN')} found</span>}
      </div>
      {problem}
      {data?.rows.length === 0 && !busy && (
        <p className="empty">{state || words ? 'No vendor found. Try another word or status.' : 'No vendors yet. They appear here after their first login in the vendor app.'}</p>
      )}
      {data && data.rows.length > 0 && (
        <table>
          <thead><tr><th>Vendor</th><th>Status</th><th>Takes</th><th className="number">Commission</th><th className="number">Bookings</th><th><span className="sr">Open</span></th></tr></thead>
          <tbody>
            {data.rows.map(v => (
              <tr key={v.id}>
                <td>{v.name ? <strong>{v.name}</strong> : <span className="quiet">No name yet</span>}<small>{[v.ownerName, v.city, `+91 ${v.mobile}`].filter(Boolean).join(', ')}</small></td>
                <td data-label="Status"><State v={v} />{v.status === 'approved' && <small>{v.online ? 'Online' : 'Offline'}</small>}</td>
                <td data-label="Takes">{kindsOf(v.kinds)}</td>
                <td data-label="Commission" className="number">{v.specialRate === null ? 'By category' : `${v.specialRate}%`}</td>
                <td data-label="Bookings" className="number">{v.bookings}</td>
                <td className="edit"><button className="outline" aria-label={`Open ${v.name || v.mobile}`} onClick={() => setOpen(v)}>{v.status === 'review' || v.asksAgain ? 'Check' : 'Open'}</button></td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
      {more}
      {open && (
        <VendorDialog
          row={open} onLoggedOut={onLoggedOut}
          onClose={() => { setOpen(null); reload(); }}
          onEdit={item => { setOpen(null); setForm({ item }); }}
        />
      )}
      {form && (
        <ItemForm
          kind="vendors" item={form.item} others={[]} onLoggedOut={onLoggedOut}
          onClose={() => { setForm(null); reload(); }}
          onSaved={() => { setForm(null); reload(); }}
        />
      )}
    </main>
  );
}

function VendorDialog({ row, onClose, onEdit, onLoggedOut }: {
  row: VendorRow; onClose: () => void; onEdit: (item: Item) => void;
} & PageProps) {
  const ask = useCallback(() => api.vendor(row.id), [row.id]);
  const { data: v, error, reload } = useData(ask, onLoggedOut);
  const [offer, setOffer] = useState<Vendor['items'][number] | null>(null);
  const [booking, setBooking] = useState<number | null>(null);
  const edit = useWork(onLoggedOut);
  const may = useMay('vendors');
  const finance = useMay('money');
  return (
    <Dialog title={row.name || `+91 ${row.mobile}`} onClose={onClose}>
      {error && <p role="alert" className="message bad">{error}</p>}
      {!v && !error && <p className="quiet">Please wait</p>}
      {v && (
        <>
          <p><State v={v} /> {v.status === 'approved' && <span className="quiet">{v.online ? 'Online now' : 'Offline now'}</span>}</p>
          {v.rejected && <p>Reason given: {v.rejected}</p>}
          <dl>
            <dt>Owner</dt><dd>{v.ownerName || '–'}</dd>
            <dt>Mobile</dt><dd><Phone number={v.mobile} /></dd>
            <dt>Takes</dt><dd>{kindsOf(v.kinds)}</dd>
            {v.askedKinds.length > 0 && <><dt>Wants to take</dt><dd><strong>{kindsOf(v.askedKinds)}</strong></dd></>}
            <dt>Address</dt><dd>{[v.address, v.city, v.pin].filter(Boolean).join(', ') || '–'}</dd>
            <dt>Works</dt><dd>{v.days.length ? `${v.days.join(', ')}, ${v.opens} to ${v.closes}, within ${v.radius} km` : '–'}</dd>
            {finance && (
              <>
                <dt>Bank account</dt><dd>{v.account ? <>{v.holder}<br />{v.account}, {v.ifsc}</> : '–'}</dd>
                <dt>UPI ID</dt><dd>{v.upi || '–'}</dd>
              </>
            )}
            <dt>GST number</dt><dd>{v.gst || 'None'}</dd>
            {v.submittedAt && <><dt>Sent</dt><dd>{timeOf(v.submittedAt)}</dd></>}
            {v.note && <><dt>Note</dt><dd className="words">{v.note}</dd></>}
          </dl>
          {may && <button
            className="outline" disabled={edit.busy}
            onClick={() => edit.run(async () => {
              const item = (await api.list('vendors')).find(x => x.id === v.id);
              if (item) {
                onEdit(item);
              }
            })}
          >
            Edit name, city or note
          </button>}
          {edit.error && <p role="alert" className="error">{edit.error}</p>}

          {may && <section>
            <h3>Papers</h3>
            {v.papers.length === 0 && <p className="quiet">None sent in the app.</p>}
            <div className="papers">
              {v.papers.map(p => (
                <a key={p.id} href={`/v1/admin/papers/${p.file}`} target="_blank" rel="noreferrer">
                  <img src={`/v1/admin/papers/${p.file}`} alt="" />{p.title}
                </a>
              ))}
            </div>
            {v.papers.length > 0 && v.missing.length > 0 && <p className="notice">Missing: {v.missing.join(', ')}</p>}
          </section>}

          {finance && <Special key={`rate ${v.updatedAt}`} v={v} onDone={reload} onLoggedOut={onLoggedOut} />}
          {may && <Decision key={v.updatedAt} v={v} onDone={reload} onLoggedOut={onLoggedOut} />}

          <section>
            <h3>Offers</h3>
            {v.items.length === 0 ? <p className="quiet">Nothing added in the app yet.</p> : (
              <ul className="log">
                {v.items.map(x => (
                  <li key={x.id}>
                    {may ? <button className="link" onClick={() => setOffer(x)}>{x.name}</button> : x.name}{' '}
                    <span className={`state ${itemState[x.status].color}`}>{itemState[x.status].label}</span>
                    <small><OfferText item={x} /></small>
                  </li>
                ))}
              </ul>
            )}
          </section>

          {finance && <section>
            <h3>Money</h3>
            {v.money ? <MoneyPart v={v} money={v.money} onDone={reload} onLoggedOut={onLoggedOut} /> : <p className="quiet">No finished booking yet.</p>}
          </section>}

          <section>
            <h3>Latest bookings</h3>
            {v.bookings.length === 0 ? <p className="quiet">None yet.</p> : (
              <ul className="log">
                {v.bookings.map(b => (
                  <li key={b.number}>
                    <button className="link" onClick={() => setBooking(b.number)}>{b.id}</button> {b.title}, {rupees(b.total)}
                    <small>{b.status}, {dateOf(b.createdAt)}</small>
                  </li>
                ))}
              </ul>
            )}
          </section>
        </>
      )}
      {offer && v && (
        <OfferDialog item={offer} vendor={v} onLoggedOut={onLoggedOut} onClose={() => { setOffer(null); reload(); }} />
      )}
      {booking && <BookingDialog number={booking} onLoggedOut={onLoggedOut} onClose={() => { setBooking(null); reload(); }} />}
    </Dialog>
  );
}

/** One percent for this vendor in place of those of the categories. */
function Special({ v, onDone, onLoggedOut }: { v: Vendor; onDone: () => void } & PageProps) {
  const [rate, setRate] = useState(v.specialRate === null ? '' : String(v.specialRate));
  const { busy, error, run } = useWork(onLoggedOut);
  return (
    <section>
      <h3>Commission</h3>
      <p>{v.specialRate === null ? <>By category, as set in <a href="#categories">Categories</a>.</> : <><strong>{v.specialRate}%</strong> of everything, agreed with this vendor.</>}</p>
      <details>
        <summary>{v.specialRate === null ? 'Agree on another percent' : 'Change it'}</summary>
        <form
          className="stack"
          onSubmit={event => {
            event.preventDefault();
            run(async () => {
              await api.setCommission(v.id, rate === '' ? null : Number(rate));
              onDone();
            });
          }}
        >
          <label>
            Special commission in percent
            <input
              type="number" min={0} max={100} step={1} data-typed={v.specialRate ?? ''} value={rate}
              onChange={e => setRate(e.target.value)} onWheel={e => e.currentTarget.blur()}
            />
            <small>Empty: the percents of the categories. Counts for new bookings.</small>
          </label>
          <button disabled={busy}>Save commission</button>
        </form>
        {error && <p role="alert" className="error">{error}</p>}
      </details>
    </section>
  );
}

/** Approve, refuse or suspend. */
function Decision({ v, onDone, onLoggedOut }: { v: Vendor; onDone: () => void } & PageProps) {
  const [reason, setReason] = useState('');
  const { busy, error, run } = useWork(onLoggedOut);
  const waits = v.status !== 'approved' || v.asksAgain;
  const decide = (decision: string) =>
    run(async () => {
      await api.decideVendor(v.id, { decision, reason, updatedAt: v.updatedAt });
      onDone();
    }, problem => problem.status === 409 && onDone());
  return (
    <section>
      <h3>{waits ? 'Your decision' : 'Approval'}</h3>
      {waits && <button disabled={busy} onClick={() => decide('approve')}>{v.status === 'approved' ? 'Approve changes' : 'Approve vendor'}</button>}
      <form
        className="stack"
        onSubmit={event => {
          event.preventDefault();
          decide((event.nativeEvent as SubmitEvent).submitter!.dataset.decision!);
        }}
      >
        <label>
          {waits ? 'Or refuse, with a reason' : 'Reason to suspend'}
          <textarea rows={2} maxLength={300} required placeholder="The vendor sees it in the app" value={reason} onChange={e => setReason(e.target.value)} />
        </label>
        <div className="answers">
          {waits && v.status !== 'rejected' && v.status !== 'suspended' && (
            <button className="outline danger" data-decision="reject" disabled={busy}>{v.status === 'approved' ? 'Refuse changes' : 'Refuse vendor'}</button>
          )}
          {v.status === 'approved' && <button className="outline danger" data-decision="suspend" disabled={busy}>Suspend vendor</button>}
        </div>
      </form>
      {error && <p role="alert" className="error">{error}</p>}
    </section>
  );
}

function MoneyPart({ v, money, onDone, onLoggedOut }: {
  v: Vendor; money: NonNullable<Vendor['money']>; onDone: () => void;
} & PageProps) {
  return (
    <>
      <dl className="bill">
        <dt>Earned after commission, {money.jobs} finished</dt><dd>{rupees(money.earned)}</dd>
        <dt>Paid to the vendor</dt><dd>{rupees(money.paid)}</dd>
        <dt><strong>In the wallet</strong></dt><dd><strong>{rupees(money.wallet)}</strong></dd>
        {money.requested > 0 && <><dt>Of this asked for in <a href="#payouts">Payouts</a></dt><dd>{rupees(money.requested)}</dd></>}
        {money.waiting > 0 && <><dt>Comes when customers have paid</dt><dd>{rupees(money.waiting)}</dd></>}
        <dt><strong>Commission the vendor owes</strong></dt><dd><strong>{rupees(money.owed)}</strong></dd>
      </dl>
      {money.blocked && <p className="notice">More than allowed is owed, so the vendor cannot ask for a payout.</p>}
      <p><a href={`#ledger/${v.id}`}>Open the statement</a></p>
      {money.owed > 0 && <Settle vendor={money} onDone={onDone} onLoggedOut={onLoggedOut} />}
    </>
  );
}

/** Commission of cash jobs: paid in, or taken out of the wallet. */
export function Settle({ vendor: v, onDone, onLoggedOut }: { vendor: VendorMoney; onDone: () => void } & PageProps) {
  const most = Math.min(v.owed, v.free);
  const [amount, setAmount] = useState(String(most));
  const { busy, error, run } = useWork(onLoggedOut);
  return (
    <>
      <details>
        <summary>The vendor has paid commission</summary>
        <MoneyForm
          key={v.owed} label="Save" amount={v.owed} onLoggedOut={onLoggedOut}
          onSave={async body => {
            await api.payin(v.id, body);
            onDone();
          }}
        />
      </details>
      {most > 0 && (
        <details>
          <summary>Take commission out of the wallet</summary>
          <form
            className="stack"
            onSubmit={event => {
              event.preventDefault();
              run(async () => {
                await api.offset(v.id, Number(amount));
                onDone();
              });
            }}
          >
            <label>
              Amount (₹)
              <input
                type="number" min={1} max={most} step={1} required data-typed={most} value={amount}
                onChange={e => setAmount(e.target.value)} onWheel={e => e.currentTarget.blur()}
              />
              <small>Up to {rupees(most)}. The vendor is told.</small>
            </label>
            {error && <p role="alert" className="error">{error}</p>}
            <button disabled={busy}>Take it</button>
          </form>
        </details>
      )}
    </>
  );
}
