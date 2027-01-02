import { useState } from 'react';
import { Admin, api, Me, Role } from './api';
import { askFirst, dateOf, Dialog, PageProps, useData, useWork } from './common';

const ROLES: Record<Role, { title: string; text: string }> = {
  super: { title: 'Super admin', text: 'Everything, also settings, admins and roles' },
  finance: { title: 'Finance', text: 'Commission, ledger, payments, refunds, payouts and reports. Sees bookings and vendors' },
  catalog: { title: 'Catalog', text: 'Products, services, machines, banners; approves vendors and what they offer' },
  support: { title: 'Support', text: 'Bookings, customers, requests, reviews and broadcasts. No money' },
};

export default function Team({ me, onLoggedOut }: { me: Me } & PageProps) {
  const { data, error, reload } = useData(api.team, onLoggedOut);
  const [open, setOpen] = useState<Admin | 'new' | null>(null);
  return (
    <main>
      <div className="page-head"><h1>Admins and roles</h1><button onClick={() => setOpen('new')}>Add admin</button></div>
      <p className="quiet">Each admin sees only the pages of the role. The server checks it too.</p>
      {error && <p role="alert" className="message bad">{error}</p>}
      {data && (
        <table className="spaced">
          <thead><tr><th>Admin</th><th>Role</th><th>Since</th><th><span className="sr">Change</span></th></tr></thead>
          <tbody>
            {data.admins.map(a => (
              <tr key={a.id}>
                <td><strong>{a.email}</strong> {a.email === me.email && <span className="state">You</span>} {!a.active && <span className="state cancelled">Cannot log in</span>}</td>
                <td data-label="Role">{ROLES[a.role].title}<small>{ROLES[a.role].text}</small></td>
                <td data-label="Since">{dateOf(a.createdAt)}</td>
                <td className="edit"><button className="outline" aria-label={`Change ${a.email}`} onClick={() => setOpen(a)}>Change</button></td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
      {open && <Form admin={open === 'new' ? null : open} me={me} onLoggedOut={onLoggedOut} onClose={() => { setOpen(null); reload(); }} />}
    </main>
  );
}

function Form({ admin, me, onClose, onLoggedOut }: { admin: Admin | null; me: Me; onClose: () => void } & PageProps) {
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [role, setRole] = useState<Role>(admin?.role ?? 'support');
  const [active, setActive] = useState(admin?.active ?? true);
  const { busy, error, run } = useWork(onLoggedOut);
  const self = admin?.email === me.email;
  return (
    <Dialog title={admin?.email ?? 'New admin'} onClose={onClose}>
      <form
        className="stack"
        onSubmit={async event => {
          event.preventDefault();
          if (admin && !self && !(await askFirst('Save this change?', `${admin.email} is logged out and must log in again.`, 'Save', 'Not yet', false))) {
            return;
          }
          await run(async () => {
            await (admin
              ? api.changeAdmin(admin.id, { role, active, ...(password && { password }) })
              : api.addAdmin({ email, password, role }));
            onClose();
          });
        }}
      >
        {!admin && <label>Email<input type="email" data-typed="" required autoComplete="off" value={email} onChange={e => setEmail(e.target.value)} /></label>}
        <label>
          Role
          <select value={role} disabled={self} onChange={e => setRole(e.target.value as Role)}>
            {Object.entries(ROLES).map(([id, { title }]) => <option key={id} value={id}>{title}</option>)}
          </select>
          <small>{ROLES[role].text}</small>
        </label>
        <label>
          {admin ? 'New password' : 'Password'}
          <input type="password" data-typed="" minLength={10} maxLength={200} required={!admin} autoComplete="new-password" value={password} onChange={e => setPassword(e.target.value)} />
          <small>{admin ? 'Leave it empty to keep the old one. ' : ''}10 letters or more</small>
        </label>
        {admin && !self && <label className="check"><input type="checkbox" checked={active} onChange={e => setActive(e.target.checked)} /> Can log in</label>}
        {self && <p className="quiet">Another super admin can change your role.</p>}
        {error && <p role="alert" className="error">{error}</p>}
        <button disabled={busy}>{busy ? 'Please wait' : admin ? 'Save' : 'Add admin'}</button>
      </form>
    </Dialog>
  );
}
