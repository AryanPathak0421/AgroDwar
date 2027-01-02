import { useCallback, useState } from 'react';
import { api, Item, Vendor, VendorRow, VendorStatus } from './api';
import BookingDialog from './BookingDialog';
import { dateOf, Dialog, MoneyForm, PageProps, Phone, rupees, timeOf, useData, usePages, useSearch, useWork } from './common';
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

export default function Vendors({ status, onLoggedOut }: { status: string } & PageProps) {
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
        <button onClick={() => setForm({})}>Add vendor</button>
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
                <td data-label="Commission" className="number">{v.commission}%</td>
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
            <dt>Bank account</dt><dd>{v.account ? <>{v.holder}<br />{v.account}, {v.ifsc}</> : '–'}</dd>
            <dt>GST number</dt><dd>{v.gst || 'None'}</dd>
            {v.submittedAt && <><dt>Sent</dt><dd>{timeOf(v.submittedAt)}</dd></>}
            {v.note && <><dt>Note</dt><dd className="words">{v.note}</dd></>}
          </dl>
          <button
            className="outline" disabled={edit.busy}
            onClick={() => edit.run(async () => {
              const item = (await api.list('vendors')).find(x => x.id === v.id);
              if (item) {
                onEdit(item);
              }
            })}
          >
            Edit name, city or note
          </button>
          {edit.error && <p role="alert" className="error">{edit.error}</p>}

          <section>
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
          </section>

          <Decision key={v.updatedAt} v={v} onDone={reload} onLoggedOut={onLoggedOut} />

          <section>
            <h3>Offers</h3>
            {v.items.length === 0 ? <p className="quiet">Nothing added in the app yet.</p> : (
              <ul className="log">
                {v.items.map(x => (
                  <li key={x.id}>
                    <button className="link" onClick={() => setOffer(x)}>{x.name}</button>{' '}
                    <span className={`state ${itemState[x.status].color}`}>{itemState[x.status].label}</span>
                    <small><OfferText item={x} /></small>
                  </li>
                ))}
              </ul>
            )}
          </section>

          <section>
            <h3>Money</h3>
            {v.money ? <MoneyPart v={v} money={v.money} onDone={reload} onLoggedOut={onLoggedOut} /> : <p className="quiet">No finished booking yet.</p>}
          </section>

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

/** Approve, refuse or suspend; and the commission. */
function Decision({ v, onDone, onLoggedOut }: { v: Vendor; onDone: () => void } & PageProps) {
  const [commission, setCommission] = useState(String(v.commission));
  const [reason, setReason] = useState('');
  const { busy, error, run } = useWork(onLoggedOut);
  const waits = v.status !== 'approved' || v.asksAgain;
  const decide = (decision: string) =>
    run(async () => {
      await api.decideVendor(v.id, {
        decision, reason, updatedAt: v.updatedAt, ...(decision === 'approve' && { commission: Number(commission) }),
      });
      onDone();
    }, problem => problem.status === 409 && onDone());
  return (
    <section>
      <h3>{waits ? 'Your decision' : 'Commission and approval'}</h3>
      <form
        className="stack"
        onSubmit={event => {
          event.preventDefault();
          if (waits) {
            decide('approve');
          } else {
            run(async () => {
              await api.setCommission(v.id, Number(commission));
              onDone();
            });
          }
        }}
      >
        <label>
          Commission in percent
          <input
            type="number" min={0} max={100} step={1} required data-typed={v.commission} value={commission}
            onChange={e => setCommission(e.target.value)} onWheel={e => e.currentTarget.blur()}
          />
          <small>Agro Total keeps this part of each bill. Counts for new bookings.</small>
        </label>
        <button disabled={busy}>{!waits ? 'Save commission' : v.status === 'approved' ? 'Approve changes' : 'Approve vendor'}</button>
      </form>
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
        <dt>Cash taken from customers</dt><dd>{rupees(money.cash)}</dd>
        <dt>Paid to the vendor</dt><dd>{rupees(money.paid)}</dd>
        <dt><strong>{money.due < 0 ? 'The vendor owes' : 'Still to pay'}</strong></dt><dd><strong>{rupees(Math.abs(money.due))}</strong></dd>
        {money.waiting > 0 && <><dt>Of this, not paid by customers yet</dt><dd>{rupees(money.waiting)}</dd></>}
        {money.requested > 0 && <><dt>Asked for in <a href="#payouts">Payouts</a></dt><dd>{rupees(money.requested)}</dd></>}
      </dl>
      {money.due < 0 && (
        <details>
          <summary>Record money from the vendor</summary>
          <MoneyForm
            key={money.due} label="Save" amount={-money.due} onLoggedOut={onLoggedOut}
            onSave={async body => {
              await api.payin(v.id, body);
              onDone();
            }}
          />
        </details>
      )}
    </>
  );
}
