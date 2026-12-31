import { useCallback, useState } from 'react';
import { api } from './api';
import BookingDialog from './BookingDialog';
import { PageProps, Phone, ReplyForm, timeOf, usePages } from './common';

const topics: Record<string, string> = {
  question: 'Question', problem: 'Problem', return: 'Return or exchange', extend: 'Keep the machine longer',
};

export default function Support({ onLoggedOut }: PageProps) {
  const [state, setState] = useState('waiting');
  const [open, setOpen] = useState<number | null>(null);
  const ask = useCallback((page: number) => api.requests(state, page), [state]);
  const { data, busy, more, problem, reload } = usePages(ask, x => x.id, onLoggedOut);
  return (
    <main>
      <h1>Support</h1>
      <div className="filters">
        <select aria-label="Status" value={state} onChange={e => setState(e.target.value)}>
          <option value="waiting">Waiting for a reply</option>
          <option value="answered">Answered</option>
          <option value="">All</option>
        </select>
        {data && <span className="count" role="status">{data.total.toLocaleString('en-IN')} found</span>}
        <a href="#faqs">Common questions in the app</a>
      </div>
      {problem}
      {data?.rows.length === 0 && !busy && <p className="empty">{state === 'waiting' ? 'Nobody is waiting for a reply.' : 'No requests yet.'}</p>}
      {data?.rows.map(r => (
        <article key={r.id} className="panel item">
          <p><strong>{topics[r.topic]}</strong>{r.booking && <>: {r.booking.title} <button className="link" onClick={() => setOpen(r.booking && Number(r.bookingId!.slice(2)))}>{r.bookingId}</button></>}</p>
          <p className="words">{r.text}</p>
          <small>{r.user.name}, <Phone number={r.user.mobile} />, {timeOf(r.createdAt)}</small>
          {r.reply ? <blockquote>{r.reply}<small>{timeOf(r.repliedAt!)}</small></blockquote> : <ReplyForm id={r.id} onDone={reload} onLoggedOut={onLoggedOut} />}
        </article>
      ))}
      {more}
      {open && <BookingDialog number={open} onLoggedOut={onLoggedOut} onClose={() => { setOpen(null); reload(); }} />}
    </main>
  );
}
