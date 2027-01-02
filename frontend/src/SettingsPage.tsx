import { useState } from 'react';
import { api, Settings } from './api';
import { PageProps, useData, useWork } from './common';

export default function SettingsPage({ onLoggedOut }: PageProps) {
  const { data, error } = useData(api.settings, onLoggedOut);
  return (
    <main>
      <h1>Settings</h1>
      {error && <p role="alert" className="message bad">{error}</p>}
      {data && <Form start={data} onLoggedOut={onLoggedOut} />}
    </main>
  );
}

function Form({ start, onLoggedOut }: { start: Settings } & PageProps) {
  const [fee, setFee] = useState(String(start.deliveryFee));
  const [from, setFrom] = useState(String(start.freeFrom));
  const [crops, setCrops] = useState(start.crops.join('\n'));
  const [commission, setCommission] = useState(String(start.vendorCommission));
  const [least, setLeast] = useState(String(start.minWithdrawal));
  const [owed, setOwed] = useState(String(start.maxOwed));
  const [saved, setSaved] = useState(false);
  const { busy, error, run } = useWork(onLoggedOut);
  return (
    <form
      className="panel stack settings"
      onInput={() => setSaved(false)}
      onSubmit={async event => {
        event.preventDefault();
        const list = crops.split('\n').map(x => x.trim()).filter(Boolean);
        setSaved(await run(() => api.saveSettings({
          deliveryFee: Number(fee), freeFrom: Number(from), crops: list, vendorCommission: Number(commission), minWithdrawal: Number(least), maxOwed: Number(owed),
        })));
      }}
    >
      <label>Delivery charge for products (₹)<input type="number" min={0} step={1} required value={fee} onChange={e => setFee(e.target.value)} onWheel={e => e.currentTarget.blur()} /><small>0: always free</small></label>
      <label>Free delivery from (₹)<input type="number" min={0} step={1} required value={from} onChange={e => setFrom(e.target.value)} onWheel={e => e.currentTarget.blur()} /></label>
      <label>Crops for drone spraying<textarea rows={7} required value={crops} onChange={e => setCrops(e.target.value)} /><small>One on each line</small></label>
      <label>Commission of new categories in percent<input type="number" min={0} max={100} step={1} required value={commission} onChange={e => setCommission(e.target.value)} onWheel={e => e.currentTarget.blur()} /><small>Change it for each category in <a href="#categories">Categories</a></small></label>
      <label>Smallest payout a vendor can ask for (₹)<input type="number" min={1} step={1} required value={least} onChange={e => setLeast(e.target.value)} onWheel={e => e.currentTarget.blur()} /></label>
      <label>Commission a vendor may owe (₹)<input type="number" min={0} step={1} required value={owed} onChange={e => setOwed(e.target.value)} onWheel={e => e.currentTarget.blur()} /><small>From cash jobs. A vendor who owes more cannot ask for a payout.</small></label>
      <p role="status" className={error ? 'error' : 'message'}>{error || (saved && 'Saved. The app shows it when it is opened next.')}</p>
      <button disabled={busy}>{busy ? 'Please wait' : 'Save'}</button>
    </form>
  );
}
