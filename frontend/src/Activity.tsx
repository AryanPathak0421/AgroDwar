import { useCallback } from 'react';
import { api } from './api';
import { PageProps, timeOf, useData, usePages, useSearch } from './common';

/** The calls of the server in words; others are shown as they are. */
const WORDS: [RegExp, string][] = [
  [/^Logged in$/, 'Logged in'],
  [/^POST bookings\/:number\/refund/, 'Refund through Razorpay'], [/^POST bookings\/:number\/payment/, 'Wrote down a payment'],
  [/^POST bookings\/:number\/step/, 'Moved a booking on'], [/^POST bookings\/:number\/vendor/, 'Gave a booking to a vendor'],
  [/^POST bookings\/:number\/cancel/, 'Cancelled a booking'], [/^POST bookings\/:number\/charge/, 'Added a charge'],
  [/^POST bookings\/:number\/quote/, 'Sent a quotation'], [/^POST bookings\/:number\/visit/, 'Added a visit report'],
  [/^(POST|PUT) categories/, 'Changed a category'], [/^PUT vendors\/:id\/commission/, 'Changed the commission of a vendor'],
  [/^POST vendors\/:id\/decision/, 'Decided about a vendor'], [/^POST vendor-items/, 'Decided about an offer'],
  [/^POST vendors\/:id\/payin/, 'Wrote down commission paid in'], [/^POST vendors\/:id\/offset/, 'Took commission from a wallet'],
  [/^POST withdrawals\/:id\/approve/, 'Approved a payout'], [/^POST withdrawals/, 'Answered a payout request'], [/^POST payouts/, 'Wrote down a payout'],
  [/^(POST|PUT) team/, 'Changed an admin'], [/^PUT settings/, 'Changed the settings'],
  [/^POST lists/, 'Added to a list'], [/^PUT lists/, 'Changed in a list'], [/^DELETE lists/, 'Deleted from a list'], [/^POST photos/, 'Added a photo'],
  [/^(POST|PUT|DELETE) broadcasts/, 'Broadcast'], [/^POST requests/, 'Replied to a request'], [/subscription/, 'Changed a subscription'],
];
const wordsOf = (action: string) => WORDS.find(([test]) => test.test(action))?.[1] ?? action;
const short = (value: unknown) => {
  const text = typeof value === 'string' ? value : JSON.stringify(value);
  return text.length > 80 ? `${text.slice(0, 80)}...` : text;
};

export default function Activity({ onLoggedOut }: PageProps) {
  const { text, setText, words } = useSearch();
  const ask = useCallback((page: number) => api.audit(words, page), [words]);
  const { data, busy, more, problem } = usePages(ask, x => x.id, onLoggedOut);
  const { data: categories } = useData(api.categories, onLoggedOut);
  /** Categories are written down by number. */
  const about = (action: string, target: string) =>
    (action.startsWith('PUT categories') && categories?.find(c => String(c.id) === target)?.name) || target;
  return (
    <main>
      <h1>Activity</h1>
      <p className="quiet">What each admin has changed, newest first. It cannot be edited here.</p>
      <div className="filters">
        <input type="search" aria-label="Search" placeholder="Admin, booking number or action" value={text} onChange={e => setText(e.target.value)} />
        {data && <span className="count" role="status">{data.total.toLocaleString('en-IN')} found</span>}
      </div>
      {problem}
      {data?.rows.length === 0 && !busy && <p className="empty">Nothing here.</p>}
      {data && data.rows.length > 0 && (
        <table>
          <thead><tr><th>What</th><th>By</th><th>Details</th></tr></thead>
          <tbody>
            {data.rows.map(x => (
              <tr key={x.id}>
                <td><strong>{wordsOf(x.action)}</strong><small>{timeOf(x.at)}</small></td>
                <td data-label="By">{x.by}<small>{x.role}</small></td>
                <td data-label="Details" className="words">{about(x.action, x.target)}<small>{Object.entries(x.body).map(([key, value]) => `${key}: ${short(value)}`).join(', ')}</small></td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
      {more}
    </main>
  );
}
