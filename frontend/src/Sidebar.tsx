import { useEffect, useRef } from 'react';
import Logo from './Logo';
import type { Me } from './api';
import { groups, mayOpen, Section } from './sections';

export function Icon({ lines }: { lines: string }) {
  return (
    <svg className="icon" width="20" height="20" viewBox="0 0 24 24" aria-hidden="true">
      <path d={lines} />
    </svg>
  );
}

type Props = {
  current: Section;
  me: Me;
  problem: string;
  /** Matters on narrow screens only; on wide ones it is always there. */
  open: boolean;
  onClose: () => void;
  onLogOut: () => void;
};

export default function Sidebar({ current, me, problem, open, onClose, onLogOut }: Props) {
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
          {groups.map(group => ({ ...group, sections: group.sections.filter(s => mayOpen(s, me.areas)) })).filter(group => group.sections.length).map((group, i) => (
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
          <span title={me.email}>{problem || me.email}</span>
          <button className="plain" onClick={onLogOut}>Log out</button>
        </div>
      </aside>
    </>
  );
}
