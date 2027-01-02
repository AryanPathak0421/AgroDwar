import { useCallback, useState } from 'react';
import { api, VendorItem } from './api';
import { Dialog, PageProps, rupees, timeOf, usePages, useWork } from './common';
import Photo from './Photo';

export const itemState = {
  pending: { label: 'Waiting for approval', color: 'new' },
  approved: { label: 'Approved', color: '' },
  rejected: { label: 'Refused', color: 'cancelled' },
};
const KINDS: Record<VendorItem['kind'], string> = { service: 'Service', order: 'Product', rental: 'Machine', drone: 'Drone spraying' };
/** What the vendor has written, in the words of the vendor app. */
const LABELS: Record<string, string> = {
  name: 'Name', price: 'Price', mrp: 'MRP', note: 'Size or weight', group: 'Category', stock: 'Pieces in stock', about: 'Description',
  rateHour: 'Rent per hour', rateDay: 'Rent per day', rateWeek: 'Rent per week', rateMonth: 'Rent per month',
  minHours: 'Shortest rental in hours', driver: 'Operator per day', delivery: 'Delivery and pickup', deposit: 'Refundable deposit',
  specs: 'Specifications', unit: 'Price is for', includes: 'The customer gets',
};
const PLAIN = ['unit', 'includes', 'note', 'group', 'stock', 'about', 'minHours', 'specs', 'name'];
const show = (key: string, value: unknown) =>
  Array.isArray(value) ? value.join(', ') : PLAIN.includes(key) ? String(value) : rupees(value);

export function OfferText({ item: { kind, data, base } }: { item: VendorItem }) {
  return kind === 'rental'
    ? <>{rupees(data.rateDay)} per day</>
    : <>{rupees(data.price)}{base ? ` ${base.unit}, your price ${rupees(base.price)}` : data.unit ? ` ${data.unit}` : ''}</>;
}

export default function VendorItems({ status, onLoggedOut }: { status: string } & PageProps) {
  const [state, setState] = useState(status || 'pending');
  const ask = useCallback((page: number) => api.vendorItems(state === 'all' ? '' : state, page), [state]);
  const { data, busy, more, problem, reload } = usePages(ask, x => x.id, onLoggedOut);
  const [open, setOpen] = useState<Awaited<ReturnType<typeof api.vendorItems>>['rows'][number] | null>(null);
  return (
    <main>
      <h1>Vendor approvals</h1>
      <p className="quiet">Rates, products and machines that vendors add. Customers see them only after you approve.</p>
      <div className="filters">
        <select aria-label="Status" value={state} onChange={e => setState(e.target.value)}>
          {Object.entries(itemState).map(([id, { label }]) => <option key={id} value={id}>{label}</option>)}
          <option value="all">All</option>
        </select>
        {data && <span className="count" role="status">{data.total.toLocaleString('en-IN')} found</span>}
      </div>
      {problem}
      {data?.rows.length === 0 && !busy && <p className="empty">{state === 'pending' ? 'Nothing is waiting for you.' : 'Nothing here.'}</p>}
      {data && data.rows.length > 0 && (
        <table>
          <thead><tr><th>Offer</th><th>Vendor</th><th>Price</th><th>Status</th><th><span className="sr">Open</span></th></tr></thead>
          <tbody>
            {data.rows.map(x => (
              <tr key={x.id}>
                <td>
                  <span className="name">
                    <Photo photo={(x.data.photo as string) ?? null} name={x.name} />
                    <span><strong>{x.name}</strong><small>{KINDS[x.kind]}{x.live && x.status === 'pending' && ', a change'}</small></span>
                  </span>
                </td>
                <td data-label="Vendor">{x.vendor.name}<small>{x.vendor.city}</small></td>
                <td data-label="Price"><OfferText item={x} /></td>
                <td data-label="Status"><span className={`state ${itemState[x.status].color}`}>{itemState[x.status].label}</span><small>{timeOf(x.requestedAt)}</small></td>
                <td className="edit"><button className="outline" aria-label={`Open ${x.name} of ${x.vendor.name}`} onClick={() => setOpen(x)}>{x.status === 'pending' ? 'Check' : 'Open'}</button></td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
      {more}
      {open && (
        <OfferDialog item={open} vendor={open.vendor} onLoggedOut={onLoggedOut} onClose={() => { setOpen(null); reload(); }} />
      )}
    </main>
  );
}

export function OfferDialog({ item, vendor, onClose, onLoggedOut }: {
  item: VendorItem; vendor: { name: string; city: string }; onClose: () => void;
} & PageProps) {
  const { data, live, base, kind } = item;
  const [reason, setReason] = useState('');
  const [km, setKm] = useState('');
  const { busy, error, run } = useWork(onLoggedOut);
  const decide = (approve: boolean) =>
    run(async () => {
      await api.decideItem(item.id, { approve, reason, updatedAt: item.updatedAt, ...(approve && km && { km: Number(km) }) });
      onClose();
    });
  return (
    <Dialog title={item.name} onClose={onClose}>
      <p><span className={`state ${itemState[item.status].color}`}>{itemState[item.status].label}</span> {KINDS[kind]} of {vendor.name}, {vendor.city}</p>
      {item.reason && <p>Reason given: {item.reason}</p>}
      {typeof data.photo === 'string' && <img className="offer-photo" src={data.photo} alt={item.name} />}
      <dl>
        {base && <><dt>Your price</dt><dd>{rupees(base.price)} {base.unit}</dd></>}
        {!base && kind === 'service' && <><dt>New service</dt><dd>You do not have it. Customers see it under the name of this vendor.</dd></>}
        {Object.keys(LABELS).filter(key => key in data).map(key => {
          const before = live && key !== 'stock' && show(key, live[key]);
          const now = show(key, key === 'stock' ? item.stock ?? data.stock : data[key]);
          return (
            <div key={key} className="pair">
              <dt>{base && key === 'price' ? "Vendor's price" : LABELS[key]}</dt>
              <dd className="words">{before && before !== now ? <><s>{before}</s> <strong>{now}</strong></> : now}</dd>
            </div>
          );
        })}
      </dl>
      {live && item.status !== 'approved' && <p className="quiet">Customers go on seeing what was approved before.</p>}
      {item.status === 'pending' && (
        <section>
          <h3>Your decision</h3>
          <form className="stack" onSubmit={event => { event.preventDefault(); decide(true); }}>
            {kind === 'rental' && (
              <label>
                Distance in km
                <input
                  type="number" min={0} max={1000} step={0.1} required={!live} placeholder={live ? 'As before' : undefined}
                  value={km} onChange={e => setKm(e.target.value)} onWheel={e => e.currentTarget.blur()}
                />
                <small>The same for every customer for now. Approve only if the ownership papers are right.</small>
              </label>
            )}
            <button disabled={busy}>Approve</button>
          </form>
          <form className="stack" onSubmit={event => { event.preventDefault(); decide(false); }}>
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
