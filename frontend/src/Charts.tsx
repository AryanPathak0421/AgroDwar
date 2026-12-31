import { KeyboardEvent, PointerEvent, ReactNode, useEffect, useRef, useState } from 'react';

const count = (n: number) => n.toLocaleString('en-IN');
const dayText = new Intl.DateTimeFormat('en-IN', { day: 'numeric', month: 'short', timeZone: 'UTC' });
const dayName = new Intl.DateTimeFormat('en-IN', { weekday: 'short', day: 'numeric', month: 'short', timeZone: 'UTC' });
/** Short numbers for the scale: 5,000, 20K, 3L. */
const short = (n: number, top: number) =>
  top < 10_000 || n === 0 ? count(n) : n >= 1e7 ? `${n / 1e7}Cr` : n >= 1e5 ? `${n / 1e5}L` : `${n / 1e3}K`;

/** Whole, round numbers from 0 to at least `max`. */
function scale(max: number) {
  const rough = Math.max(max, 1) / 4;
  const ten = 10 ** Math.floor(Math.log10(rough));
  const step = Math.max(1, [1, 2, 2.5, 5, 10].map(n => n * ten).find(n => n >= rough && Number.isInteger(n)) ?? 1);
  return Array.from({ length: Math.ceil(max / step) + 1 }, (_, i) => i * step);
}

function useWidth() {
  const box = useRef<HTMLDivElement>(null);
  const [width, setWidth] = useState(0);
  useEffect(() => {
    const watch = new ResizeObserver(([entry]) => setWidth(Math.floor(entry.contentRect.width)));
    watch.observe(box.current!);
    return () => watch.disconnect();
  }, []);
  return { box, width };
}

export function Card({ title, value, note, size, children }: {
  title: string; value?: string; note?: string; size: 'big' | 'small' | 'half'; children: ReactNode;
}) {
  return (
    <section className={`panel chart ${size}`}>
      <h3>{title}</h3>
      {value && <p className="total"><strong>{value}</strong> <span>{note}</span></p>}
      {children}
    </section>
  );
}

export type Day = { day: string; value: number; more?: string };
const HEIGHT = 210;
const TOP = 10;
const BOTTOM = 26;

/** One value a day, as a line or as columns. Point at a day, or use the arrow keys, to read it. */
export function DayChart({ days, name, form, text = count }: {
  days: Day[]; name: string; form: 'line' | 'columns'; text?: (n: number) => string;
}) {
  const { box, width } = useWidth();
  const [at, setAt] = useState<number | null>(null);
  const ticks = scale(Math.max(...days.map(d => d.value)));
  const top = ticks[ticks.length - 1];
  const left = Math.max(...ticks.map(t => short(t, top).length)) * 7.5 + 12;
  const plot = Math.max(width - left - 8, 1);
  const slot = plot / days.length;
  const x = (i: number) => left + slot * (i + 0.5);
  const y = (n: number) => TOP + (HEIGHT - TOP - BOTTOM) * (1 - n / top);
  const base = y(0);
  const every = Math.max(1, Math.ceil(64 / slot));
  const points = days.map((d, i) => `${x(i)},${y(d.value)}`).join(' L');
  const bar = Math.min(24, Math.max(Math.min(slot * 0.68, slot - 2), 1));
  const column = (i: number, n: number) => {
    const round = Math.min(4, bar / 2, base - y(n));
    const from = x(i) - bar / 2;
    return `M${from},${base} V${y(n) + round} q0,${-round} ${round},${-round} h${bar - 2 * round} q${round},0 ${round},${round} V${base} Z`;
  };

  const point = (event: PointerEvent<SVGSVGElement>) => {
    const place = event.clientX - event.currentTarget.getBoundingClientRect().left - left;
    setAt(Math.min(days.length - 1, Math.max(0, Math.floor(place / slot))));
  };
  const key = (event: KeyboardEvent) => {
    const step = { ArrowLeft: -1, ArrowRight: 1 }[event.key];
    if (step) {
      event.preventDefault();
      setAt(now => Math.min(days.length - 1, Math.max(0, (now ?? days.length) + step)));
    } else if (event.key === 'Escape') {
      setAt(null);
    }
  };
  // Another period can have fewer days.
  const here = at === null ? undefined : days[at];
  return (
    <>
      <div className="plot" ref={box} style={{ height: HEIGHT }}>
        {width > 0 && (
          <svg
            width={width} height={HEIGHT} tabIndex={0} role="img"
            aria-label={`${name}, day by day. The table below has every number.`}
            onPointerMove={point} onPointerDown={point} onPointerLeave={() => setAt(null)} onKeyDown={key} onBlur={() => setAt(null)}
          >
            {ticks.map(t => (
              <g key={t}>
                <line className={t ? 'grid' : 'base'} x1={left} x2={width - 8} y1={y(t)} y2={y(t)} />
                <text x={left - 8} y={y(t) + 4} textAnchor="end">{short(t, top)}</text>
              </g>
            ))}
            {days.map((d, i) => (days.length - 1 - i) % every === 0 && x(i) - left > 14 && (
              <text key={d.day} x={Math.min(x(i), width - 20)} y={HEIGHT - 6} textAnchor="middle">{dayText.format(new Date(d.day))}</text>
            ))}
            {form === 'line' ? (
              <>
                {here && <line className="cross" x1={x(at!)} x2={x(at!)} y1={TOP} y2={base} />}
                <path className="wash" d={`M${x(0)},${base} L${points} L${x(days.length - 1)},${base} Z`} />
                <path className="line" d={`M${points}`} />
                {[days.length - 1, ...(here ? [at!] : [])].map(i => <circle key={i} cx={x(i)} cy={y(days[i].value)} r={5} />)}
              </>
            ) : (
              days.map((d, i) => d.value > 0 && (
                <path key={d.day} className={here && i !== at ? 'column dim' : 'column'} d={column(i, d.value)} />
              ))
            )}
          </svg>
        )}
        {here && (
          <div className="tip" role="status" style={{ left: Math.min(Math.max(x(at!), 80), width - 80) }}>
            <strong>{text(here.value)}</strong>
            <span>{dayName.format(new Date(here.day))}</span>
            {here.more && <span>{here.more}</span>}
          </div>
        )}
      </div>
      <details>
        <summary>Show as table</summary>
        <div className="scroll">
          <table>
            <thead><tr><th>Day</th><th className="number">{name}</th></tr></thead>
            <tbody>
              {[...days].reverse().map(d => (
                <tr key={d.day}><td>{dayName.format(new Date(d.day))}</td><td data-label={name} className="number">{text(d.value)}{d.more && `, ${d.more}`}</td></tr>
              ))}
            </tbody>
          </table>
        </div>
      </details>
    </>
  );
}

/** Lengths to compare, each with its name and number. */
export function Bars({ rows, none }: { rows: { name: string; count: number; href?: string }[]; none: string }) {
  const max = Math.max(...rows.map(r => r.count), 0);
  if (max === 0) {
    return <Nothing>{none}</Nothing>;
  }
  return (
    <ul className="bars">
      {rows.map(r => (
        <li key={r.name}>
          <span>{r.href ? <a href={r.href}>{r.name}</a> : r.name}</span>
          <span className="track"><i style={{ width: `${(r.count / max) * 100}%` }} /></span>
          <b>{count(r.count)}</b>
        </li>
      ))}
    </ul>
  );
}

/** Parts of a whole. */
export function Split({ parts, none }: { parts: { name: string; count: number; color: string }[]; none: string }) {
  const all = parts.reduce((n, p) => n + p.count, 0);
  if (all === 0) {
    return <Nothing>{none}</Nothing>;
  }
  return (
    <>
      <div className="split" aria-hidden="true">
        {parts.filter(p => p.count).map(p => (
          <i key={p.name} title={`${p.name}: ${count(p.count)}`} style={{ flexGrow: p.count, background: p.color }} />
        ))}
      </div>
      <ul className="key">
        {parts.map(p => (
          <li key={p.name}>
            <i style={{ background: p.color }} />
            <span>{p.name}</span>
            <b>{count(p.count)}</b>
            <small>{Math.round((p.count / all) * 100)}%</small>
          </li>
        ))}
      </ul>
    </>
  );
}

export const Nothing = ({ children }: { children: ReactNode }) => (
  <div className="nothing">
    <svg className="icon" width="34" height="34" viewBox="0 0 24 24" aria-hidden="true"><path d="M5 20v-7M12 20V5M19 20v-10M3 20h18" /></svg>
    <p>{children}</p>
  </div>
);
