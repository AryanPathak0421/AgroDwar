import { FormEvent, useState } from 'react';
import { api, Audience, Broadcast } from './api';
import { askFirst, PageProps, timeOf, usePages, useWork } from './common';
import { Icon } from './Sidebar';

const audiences: { id: Audience; label: string }[] = [
  { id: 'customers', label: 'Customers' },
  { id: 'vendors', label: 'Vendors' },
  { id: 'everyone', label: 'Everyone' },
];
const labelOf = (id: Audience) => audiences.find(a => a.id === id)!.label;
const people = (n: number, one: string) => `${n.toLocaleString('en-IN')} ${one}${n === 1 ? '' : 's'}`;

export default function Broadcasts({ onLoggedOut }: PageProps) {
  const { data, busy, more, problem, reload } = usePages(api.broadcasts, x => x.id, onLoggedOut);
  const [audience, setAudience] = useState<Audience>('customers');
  const [name, setName] = useState('');
  const [text, setText] = useState('');
  const [message, setMessage] = useState('');
  const work = useWork(onLoggedOut);
  const reach = data && {
    customers: people(data.reach.customers, 'customer'),
    vendors: people(data.reach.vendors, 'approved vendor'),
    everyone: `${people(data.reach.customers, 'customer')} and ${people(data.reach.vendors, 'approved vendor')}`,
  };

  const send = async (event: FormEvent) => {
    event.preventDefault();
    setMessage('');
    const to = reach ? reach[audience] : labelOf(audience).toLowerCase();
    if (!(await askFirst('Send this broadcast?', `“${name.trim()}” goes to ${to} right away.`, 'Send', 'Not yet', false))) {
      return;
    }
    await work.run(async () => {
      await api.broadcast({ audience, name, text });
      setName('');
      setText('');
      setMessage(`Sent to ${to}.`);
      reload();
    });
  };
  const show = (b: Broadcast) =>
    work.run(async () => {
      setMessage('');
      await api.showBroadcast(b.id, !b.active);
      setMessage(b.active ? 'Hidden in the apps.' : 'Shown in the apps again.');
      reload();
    });
  const remove = async (b: Broadcast) => {
    setMessage('');
    if (await askFirst('Delete this broadcast?', `“${b.name}” goes away from the apps and from this list for good.`, 'Delete', 'Keep')) {
      await work.run(async () => {
        await api.removeBroadcast(b.id);
        setMessage('Deleted.');
        reload();
      });
    }
  };

  return (
    <main>
      <h1>Broadcast</h1>
      <p className="quiet">
        Send one message to everybody at once. It shows under Updates in the customer app and under Notifications in the
        partner app. The phone does not ring.
      </p>
      <div className="broadcast">
        <form className="panel stack" onSubmit={send}>
          <fieldset>
            <legend>Send to</legend>
            <div className="choice">
              {audiences.map(a => (
                <button key={a.id} type="button" className="plain" aria-pressed={a.id === audience} onClick={() => setAudience(a.id)}>
                  {a.label}
                </button>
              ))}
            </div>
          </fieldset>
          <small role="status">{reach ? `Reaches ${reach[audience]}` : ' '}</small>
          <label>
            Title
            <input required maxLength={80} value={name} placeholder="Such as Diwali offer" onChange={e => setName(e.target.value)} />
          </label>
          <label>
            Message
            <textarea required rows={5} maxLength={500} value={text} placeholder="What should they know?" onChange={e => setText(e.target.value)} />
          </label>
          <small>{text.length} of 500 letters</small>
          <button disabled={work.busy || !name.trim() || !text.trim()}>{work.busy ? 'Please wait' : 'Send broadcast'}</button>
        </form>
        <section className="panel preview" aria-label="How it looks in the app">
          <h2>In the app</h2>
          <div className="phone-card">
            <i><Icon lines="M6 17V11a6 6 0 0 1 12 0v6zM4 17h16M10 20h4" /></i>
            <div>
              <strong>{name.trim() || 'Title'}</strong>
              <p className="words">{text.trim() || 'Your message shows here while you type.'}</p>
              <small>Today</small>
            </div>
          </div>
        </section>
      </div>
      <p role="status" className="message">{message}</p>
      {work.error && <p role="alert" className="error">{work.error}</p>}
      <h2>Sent</h2>
      {problem}
      {data?.rows.length === 0 && !busy && <p className="empty">Nothing sent yet.</p>}
      {data?.rows.map(b => (
        <article key={b.id} className="panel item sent">
          <div>
            <p><strong>{b.name}</strong> <span className="state">{labelOf(b.audience)}</span> {!b.active && <span className="state off">Hidden</span>}</p>
            <p className="words">{b.text}</p>
            <small>{timeOf(b.createdAt)}{b.sentBy && `, ${b.sentBy}`}</small>
          </div>
          <div className="edit">
            <button className="outline" disabled={work.busy} aria-label={`${b.active ? 'Hide' : 'Show'} ${b.name}`} onClick={() => show(b)}>{b.active ? 'Hide' : 'Show'}</button>
            <button className="outline danger" disabled={work.busy} aria-label={`Delete ${b.name}`} onClick={() => remove(b)}>Delete</button>
          </div>
        </article>
      ))}
      {more}
    </main>
  );
}
