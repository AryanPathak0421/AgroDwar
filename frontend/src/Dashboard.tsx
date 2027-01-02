import { useEffect, useState } from 'react';
import { api, ApiError, BookingKind, Dashboard as Data, Me } from './api';
import { rupees } from './common';
import { mayOpen, sections } from './sections';
import { Icon } from './Sidebar';
import Trends from './Trends';

function Attention({ title, none, items, href }: { title: string; none: string; items: Data['soldOut']; href: string }) {
  return (
    <section className="panel">
      <h2>{title}</h2>
      {items.length === 0 ? (
        <p className="quiet">{none}</p>
      ) : (
        <>
          <ul>{items.slice(0, 8).map(x => <li key={x.id}>{x.name}</li>)}</ul>
          <a href={href}>{items.length > 8 ? `See all ${items.length}` : 'Open the list'}</a>
        </>
      )}
    </section>
  );
}

const card = (x: { id: string; title: string; n: number | string; note: string }) => (
  <a key={x.id} href={`#${x.id}`} className="panel">
    <span className="card-title">
      <i><Icon lines={sections.find(s => s.id === x.id.split('/')[0])!.icon} /></i>
      {x.title}
    </span>
    <strong>{x.n.toLocaleString('en-IN')}</strong>
    <small>{x.note}</small>
  </a>
);

export default function Dashboard({ me, onLoggedOut }: { me: Me; onLoggedOut: () => void }) {
  const [data, setData] = useState<Data | null>(null);
  const [error, setError] = useState('');
  useEffect(() => {
    api.dashboard().then(setData, (problem: ApiError) => {
      if (problem.status === 401) {
        onLoggedOut();
      }
      setError(problem.message);
    });
  }, [onLoggedOut]);

  /** Unfinished bookings of these kinds, and how many nobody has looked after yet. */
  const work = (id: string, title: string, kinds: BookingKind[]) => {
    const sum = (key: 'open' | 'fresh') => kinds.reduce((n, k) => n + data!.bookings[k][key], 0);
    const fresh = sum('fresh');
    return { id: fresh ? `${id}/new` : `${id}/open`, title, n: sum('open'), note: fresh ? `${fresh} new` : 'Nothing new' };
  };
  const mine = (x: { id: string }) => mayOpen(sections.find(s => s.id === x.id.split('/')[0])!, me.areas);
  const hidden = (n: number) => (n ? `${n} hidden from the app` : 'All shown in the app');
  return (
    <main>
      <h1>Dashboard</h1>
      {error && <p role="alert" className="message bad">{error}</p>}
      {data && (
        <>
          <h2 className="block-title">Not finished yet</h2>
          <div className="counts three">
            {[
              work('bookings', 'Service bookings', ['service', 'amc', 'b2b']),
              work('orders', 'Product orders', ['order']),
              work('rentals', 'Machine rentals', ['rental']),
              work('drones', 'Drone bookings', ['drone']),
              { id: 'support', title: 'Support', n: data.waiting, note: 'Waiting for a reply' },
              { id: 'vendors/review', title: 'Vendors', n: data.vendors, note: 'Waiting for approval' },
              { id: 'approvals', title: 'Vendor approvals', n: data.vendorItems, note: 'Rates, products and machines' },
              { id: 'payouts/open', title: 'Payouts', n: data.payouts, note: 'Asked for by vendors' },
            ].filter(mine).map(card)}
          </div>
          <Trends money={me.areas.includes('money')} onLoggedOut={onLoggedOut} />
          <h2 className="block-title">Overview</h2>
          <div className="counts three">
            {[
              { id: 'payments', title: 'Received', n: rupees(data.received ?? 0), note: `Last 30 days, ${rupees(data.refunded ?? 0)} returned` },
              { id: 'customers', title: 'Customers', n: data.customers, note: `${data.newCustomers} new in the last 7 days` },
              {
                id: data.subscriptions.ending ? 'subscriptions/ending' : 'subscriptions', title: 'Vendor subscriptions', n: data.subscriptions.active,
                note: data.subscriptions.ending ? `${data.subscriptions.ending} end within 7 days` : 'None ends within 7 days',
              },
              { id: 'products', title: 'Products', n: data.products.shown, note: hidden(data.products.hidden) },
              { id: 'services', title: 'Services', n: data.services.shown, note: hidden(data.services.hidden) },
              { id: 'machines', title: 'Machines', n: data.machines.shown, note: hidden(data.machines.hidden) },
            ].filter(mine).map(card)}
          </div>
          <div className="attention">
            <Attention title="Out of stock" none="Every product is in stock." items={data.soldOut} href="#products/out" />
            <Attention title="Booked machines" none="Every machine is available." items={data.booked} href="#machines/out" />
          </div>
        </>
      )}
    </main>
  );
}
