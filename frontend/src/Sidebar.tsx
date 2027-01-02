import { useEffect, useRef } from 'react';
import Logo from './Logo';
import { groups, Section } from './sections';

export function Icon({ lines }: { lines: string }) {
  return (
    <svg className="icon" width="20" height="20" viewBox="0 0 24 24" aria-hidden="true">
      <path d={lines} />
    </svg>
  );
}

type Props = {
  current: Section;
  email: string;
  problem: string;
  /** Matters on narrow screens only; on wide ones it is always there. */
  open: boolean;
  onClose: () => void;
  onLogOut: () => void;
};

export default function Sidebar({ current, email, problem, open, onClose, onLogOut }: Props) {
  const side = useRef<HTMLElement>(null);
  useEffect(() => {
    if (!open) {
      return;
    }
    side.current?.querySelector<HTMLElement>('[aria-current]')?.focus();
    const onKey = (event: KeyboardEvent) => event.key === 'Escape' && onClose();
    addEventListener('keydown', onKey);
    return () => removeEventListener('keydown', onKey);
  }, [open, onClose]);

  return (
    <>
      {open && <div className="shade" onClick={onClose} />}
      <aside id="sidebar" ref={side} className={open ? 'open' : ''}>
        <div className="brand"><Logo /> Agro Total</div>
        <nav aria-label="Sections">
          {groups.map((group, i) => (
            <div key={i} role="group" aria-label={group.title}>
              {group.title && <h2 aria-hidden="true">{group.title}</h2>}
              {group.sections.map(s => (
                <a
                  key={s.id}
                  href={`#${s.id}`}
                  aria-current={s === current ? 'page' : undefined}
                  onClick={onClose}
                >
                  <Icon lines={s.icon} />
                  {s.title}
                </a>
              ))}
            </div>
          ))}
        </nav>
        <div className="who">
          <span title={email}>{problem || email}</span>
          <button className="plain" onClick={onLogOut}>Log out</button>
        </div>
      </aside>
    </>
  );
}
