import { FormEvent, StrictMode, useCallback, useEffect, useState } from 'react';
import { createRoot } from 'react-dom/client';
import { api, ApiError, BookingKind, Kind, Me } from './api';
import Activity from './Activity';
import Broadcasts from './Broadcasts';
import Bookings from './Bookings';
import CatalogPage from './CatalogPage';
import Categories from './Categories';
import { Areas } from './common';
import Customers from './Customers';
import Dashboard from './Dashboard';
import FinanceReport from './FinanceReport';
import Ledger from './Ledger';
import Logo, { FullLogo } from './Logo';
import Payments from './Payments';
import Payouts from './Payouts';
import Reports from './Reports';
import Reviews from './Reviews';
import { mayOpen, sections } from './sections';
import SettingsPage from './SettingsPage';
import Sidebar, { Icon } from './Sidebar';
import Subscriptions from './Subscriptions';
import Support from './Support';
import Team from './Team';
import VendorItems from './VendorItems';
import Vendors from './Vendors';
import './style.css';

const bookingKinds: Record<string, BookingKind[]> = {
  bookings: ['service', 'amc', 'b2b'],
  orders: ['order'],
  rentals: ['rental'],
  drones: ['drone'],
};

function Login({ onLogin }: { onLogin: (me: Me) => void }) {
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const submit = async (event: FormEvent) => {
    event.preventDefault();
    setBusy(true);
    setError('');
    try {
      onLogin(await api.logIn(email, password));
    } catch (problem) {
      if (!(problem instanceof ApiError)) {
        throw problem;
      }
      setPassword('');
      setError(problem.message);
      setBusy(false);
    }
  };
  return (
    <div className="login">
      <form onSubmit={submit}>
        <div className="login-body">
          <FullLogo />
          <h1>Admin login</h1>
          <label htmlFor="email">Email</label>
          <input id="email" type="email" autoComplete="username" required autoFocus value={email} onChange={e => setEmail(e.target.value)} />
          <label htmlFor="password">Password</label>
          <input id="password" type="password" autoComplete="current-password" required value={password} onChange={e => setPassword(e.target.value)} />
          <p role="alert" className="error">{error}</p>
          <button disabled={busy}>{busy ? 'Please wait' : 'Log in'}</button>
        </div>
      </form>
    </div>
  );
}

/** #rentals/open/tiller: the section, the status to start with and the search text; both may be left out. */
function fromAddress() {
  const [id, status = '', words = ''] = location.hash.slice(1).split('/');
  let search = '';
  try {
    search = decodeURIComponent(words);
  } catch {
    // A broken address: no search.
  }
  return { section: sections.find(s => s.id === id) ?? sections[0], status, search };
}

function App() {
  /** undefined: not known yet; null: nobody is logged in. */
  const [me, setMe] = useState<Me | null | undefined>();
  const [problem, setProblem] = useState('');
  const [{ section: wanted, status, search }, setPlace] = useState(fromAddress);
  const [menu, setMenu] = useState(false);
  const [leaving, setLeaving] = useState('');
  useEffect(() => {
    api.me().then(
      setMe,
      error => {
        if (error instanceof ApiError && error.status !== 401) {
          setProblem(error.message);
        } else {
          setMe(null);
        }
      },
    );
    const move = () => {
      setPlace(fromAddress());
      scrollTo(0, 0);
    };
    addEventListener('hashchange', move);
    return () => removeEventListener('hashchange', move);
  }, []);
  // A section that this admin may not open is the dashboard.
  const section = me && !mayOpen(wanted, me.areas) ? sections[0] : wanted;
  useEffect(() => {
    document.title = me ? `${section.title} · Agro Total Admin` : 'Agro Total Admin';
  }, [me, section]);
  const onLoggedOut = useCallback(() => setMe(null), []);
  const closeMenu = useCallback(() => setMenu(false), []);
  const logOut = async () => {
    try {
      await api.logOut();
      setLeaving('');
      setMenu(false);
      setMe(null);
    } catch {
      setLeaving('Could not log out. Try again.');
    }
  };

  if (problem) {
    return <p className="empty">{problem} <button className="outline" onClick={() => location.reload()}>Try again</button></p>;
  }
  if (me === undefined) {
    return null;
  }
  if (me === null) {
    return <Login onLogin={setMe} />;
  }
  const page = () => {
    switch (section.id) {
      case 'dashboard':
        return <Dashboard me={me} onLoggedOut={onLoggedOut} />;
      case 'customers':
        return <Customers onLoggedOut={onLoggedOut} />;
      case 'vendors':
        return <Vendors key={status} status={status} me={me} onLoggedOut={onLoggedOut} />;
      case 'approvals':
        return <VendorItems key={status} status={status} onLoggedOut={onLoggedOut} />;
      case 'payouts':
        return <Payouts key={status} status={status} onLoggedOut={onLoggedOut} />;
      case 'payments':
        return <Payments onLoggedOut={onLoggedOut} />;
      case 'subscriptions':
        return <Subscriptions key={status} status={status} onLoggedOut={onLoggedOut} />;
      case 'categories':
        return <Categories me={me} onLoggedOut={onLoggedOut} />;
      case 'ledger':
        return <Ledger key={status} vendorId={status} onLoggedOut={onLoggedOut} />;
      case 'finance':
        return <FinanceReport onLoggedOut={onLoggedOut} />;
      case 'team':
        return <Team me={me} onLoggedOut={onLoggedOut} />;
      case 'activity':
        return <Activity onLoggedOut={onLoggedOut} />;
      case 'reports':
        return <Reports onLoggedOut={onLoggedOut} />;
      case 'reviews':
        return <Reviews onLoggedOut={onLoggedOut} />;
      case 'broadcast':
        return <Broadcasts onLoggedOut={onLoggedOut} />;
      case 'support':
        return <Support onLoggedOut={onLoggedOut} />;
      case 'settings':
        return <SettingsPage onLoggedOut={onLoggedOut} />;
    }
    const kinds = bookingKinds[section.id];
    const key = `${section.id}/${status}/${search}`;
    return kinds ? (
      <Bookings key={key} title={section.title} kinds={kinds} status={status} search={search} onLoggedOut={onLoggedOut} />
    ) : (
      <CatalogPage key={key} kind={section.id as Kind} status={status} onLoggedOut={onLoggedOut} />
    );
  };
  return (
    <div className="layout">
      <header className="top">
        <button className="plain" aria-expanded={menu} aria-controls="sidebar" onClick={() => setMenu(true)}>
          <Icon lines="M4 7h16M4 12h16M4 17h16" /> Menu
        </button>
        <div className="brand"><Logo /> Agro Total</div>
      </header>
      <Sidebar current={section} me={me} problem={leaving} open={menu} onClose={closeMenu} onLogOut={logOut} />
      <Areas value={me.areas}>{page()}</Areas>
    </div>
  );
}

createRoot(document.getElementById('root')!).render(<StrictMode><App /></StrictMode>);
