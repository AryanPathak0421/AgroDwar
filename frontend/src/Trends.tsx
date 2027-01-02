import { useCallback, useState } from 'react';
import { api } from './api';
import { Bars, Card, DayChart, Nothing, Split } from './Charts';
import { KIND, PageProps, rupees, useData } from './common';

const PERIODS = [7, 30, 90];

/** The charts of the dashboard. */
export default function Trends({ money, onLoggedOut }: { money: boolean } & PageProps) {
  const [days, setDays] = useState(30);
  const ask = useCallback(() => api.trends(days), [days]);
  const { data, error, reload } = useData(ask, onLoggedOut);
  const sum = (key: 'bookings' | 'received' | 'refunded') => data!.days.reduce((n, d) => n + d[key], 0);
  return (
    <>
      <div className="page-head block-title">
        <h2>How it is going</h2>
        <div className="choice" role="group" aria-label="Period of the charts">
          {PERIODS.map(n => (
            <button key={n} className="plain" aria-pressed={n === days} onClick={() => setDays(n)}>{n} days</button>
          ))}
        </div>
      </div>
      {error && <p role="alert" className="message bad">{error} <button className="outline" onClick={reload}>Try again</button></p>}
      {data && (
        // The old charts stay, a little pale, until the new numbers are here.
        <div className={data.days.length === days ? 'charts' : 'charts old'}>
          {money && <Card title="Money received" size="big" value={rupees(sum('received'))} note={`in ${data.days.length} days, ${rupees(sum('refunded'))} returned`}>
            {sum('received') + sum('refunded') === 0 ? <Nothing>No payments in these days.</Nothing> : (
              <DayChart
                name="Received" form="line" text={rupees}
                days={data.days.map(d => ({ day: d.day, value: d.received, more: d.refunded ? `${rupees(d.refunded)} returned` : undefined }))}
              />
            )}
          </Card>}
          <Card title="Where bookings stand" size="small">
            <Split
              none="No bookings in these days."
              parts={[
                { name: 'Finished', count: data.states.done, color: '#24891f' },
                { name: 'In progress', count: data.states.open, color: '#2f6fb8' },
                { name: 'New', count: data.states.new, color: '#f2a600' },
                { name: 'Cancelled', count: data.states.cancelled, color: '#c62828' },
              ]}
            />
          </Card>
          <Card title="Bookings" size="big" value={sum('bookings').toLocaleString('en-IN')} note={`in ${data.days.length} days`}>
            {sum('bookings') === 0 ? <Nothing>No bookings in these days.</Nothing> : (
              <DayChart name="Bookings" form="columns" days={data.days.map(d => ({ day: d.day, value: d.bookings }))} />
            )}
          </Card>
          <Card title="Bookings by type" size="small">
            <Bars none="No bookings in these days." rows={data.kinds.map(k => ({ name: KIND[k.kind], count: k.count }))} />
          </Card>
          <Card title="Most ordered products (pieces)" size="half">
            <Bars none="No product orders in these days." rows={data.top} />
          </Card>
          <Card title="Products in the app, by category" size="half">
            <Bars none="No products in the app yet." rows={data.groups} />
          </Card>
        </div>
      )}
    </>
  );
}
