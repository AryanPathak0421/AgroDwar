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
          deliveryFee: Number(fee), freeFrom: Number(from), crops: list, vendorCommission: Number(commission), minWithdrawal: Number(least),
        })));
      }}
    >
      <label>Delivery charge for products (₹)<input type="number" min={0} step={1} required value={fee} onChange={e => setFee(e.target.value)} onWheel={e => e.currentTarget.blur()} /><small>0: always free</small></label>
      <label>Free delivery from (₹)<input type="number" min={0} step={1} required value={from} onChange={e => setFrom(e.target.value)} onWheel={e => e.currentTarget.blur()} /></label>
      <label>Crops for drone spraying<textarea rows={7} required value={crops} onChange={e => setCrops(e.target.value)} /><small>One on each line</small></label>
      <label>Commission of new vendors in percent<input type="number" min={0} max={100} step={1} required value={commission} onChange={e => setCommission(e.target.value)} onWheel={e => e.currentTarget.blur()} /><small>Change it for one vendor in Vendors</small></label>
      <label>Smallest payout a vendor can ask for (₹)<input type="number" min={1} step={1} required value={least} onChange={e => setLeast(e.target.value)} onWheel={e => e.currentTarget.blur()} /></label>
      <p role="status" className={error ? 'error' : 'message'}>{error || (saved && 'Saved. The app shows it when it is opened next.')}</p>
      <button disabled={busy}>{busy ? 'Please wait' : 'Save'}</button>
    </form>
  );
}
