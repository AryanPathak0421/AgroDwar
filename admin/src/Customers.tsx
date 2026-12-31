import { useCallback } from 'react';
import { api } from './api';
import { dateOf, PageProps, Phone, usePages, useSearch } from './common';

export default function Customers({ onLoggedOut }: PageProps) {
  const { text, setText, words } = useSearch();
  const ask = useCallback((page: number) => api.customers(words, page), [words]);
  const { data, busy, more, problem } = usePages(ask, x => x.id, onLoggedOut);
  return (
    <main>
      <h1>Customers</h1>
      <div className="filters">
        <input
          type="search"
          aria-label="Search customers by name or mobile number"
          placeholder="Search name or mobile number"
          value={text}
          onChange={e => setText(e.target.value)}
        />
        {data && <span className="count" role="status">{data.total.toLocaleString('en-IN')} found</span>}
      </div>
      {problem}
      {data?.rows.length === 0 && !busy && (
        <p className="empty">
          {words ? 'Nobody found. Try another name or number.' : 'No customers yet. They appear here after their first login in the app.'}
        </p>
      )}
      {data && data.rows.length > 0 && (
        <table>
          <thead>
            <tr><th>Name</th><th>Mobile</th><th>Account</th><th className="number">Bookings</th><th>Addresses</th><th>Joined</th></tr>
          </thead>
          <tbody>
            {data.rows.map(x => (
              <tr key={x.id}>
                <td>{x.name ? <strong>{x.name}</strong> : <span className="quiet">Profile not filled yet</span>}</td>
                <td data-label="Mobile"><Phone number={x.mobile} /></td>
                <td data-label="Account">{x.name ? x.kind : '–'}</td>
                <td data-label="Bookings" className="number">{x.bookings}</td>
                <td data-label="Addresses">
                  {x.addresses.length === 0 ? '–' : (
                    <details>
                      <summary>{x.addresses.length === 1 ? '1 address' : `${x.addresses.length} addresses`}</summary>
                      {x.addresses.map(a => (
                        <p key={a.id}>
                          <strong>{a.kind}{a.id === x.defaultAddressId && ' (in use)'}</strong>
                          <br />{a.line}, {a.city} {a.pin}
                        </p>
                      ))}
                    </details>
                  )}
                </td>
                <td data-label="Joined">{dateOf(x.createdAt)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
      {more}
    </main>
  );
}
