import { useState } from 'react';
import { api } from './api';
import BookingDialog from './BookingDialog';
import { dateOf, PageProps, usePages } from './common';

const Stars = ({ n }: { n: number }) => (
  <span role="img" aria-label={`${n} of 5 stars`} className="stars">{'★'.repeat(n)}<span>{'★'.repeat(5 - n)}</span></span>
);

export default function Reviews({ onLoggedOut }: PageProps) {
  const { data, busy, more, problem } = usePages(api.reviews, x => x.number, onLoggedOut);
  const [open, setOpen] = useState<number | null>(null);
  const average = data?.total ? data.stars.reduce((sum, s) => sum + s.n * s.count, 0) / data.total : 0;
  return (
    <main>
      <h1>Reviews</h1>
      <p className="quiet">Customers rate finished bookings. Only admins see these reviews; the app does not show them to others.</p>
      {problem}
      {data?.total === 0 && !busy && <p className="empty">No reviews yet.</p>}
      {data && data.total > 0 && (
        <>
          <div className="panel rating">
            <div><strong>{average.toFixed(1)}</strong><small>{data.total.toLocaleString('en-IN')} {data.total === 1 ? 'review' : 'reviews'}</small></div>
            <ul>{data.stars.map(s => <li key={s.n}><Stars n={s.n} /><meter min={0} max={data.total} value={s.count} aria-label={`${s.n} stars`} />{s.count}</li>)}</ul>
          </div>
          {data.rows.map(x => (
            <article key={x.number} className="panel item">
              <p><Stars n={x.rating} /> <strong>{x.title}</strong></p>
              {x.review && <p>{x.review}</p>}
              <small>
                {x.user.name}, {dateOf(x.reviewedAt)}{x.vendorName && `, vendor ${x.vendorName}`},{' '}
                <button className="link" onClick={() => setOpen(x.number)}>{x.id}</button>
              </small>
            </article>
          ))}
          {more}
        </>
      )}
      {open && <BookingDialog number={open} onLoggedOut={onLoggedOut} onClose={() => setOpen(null)} />}
    </main>
  );
}
