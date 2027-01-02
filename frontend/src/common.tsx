import { createContext, FormEvent, ReactNode, useCallback, useContext, useEffect, useRef, useState } from 'react';
import { api, ApiError, Area, BookingKind, Page } from './api';

export type PageProps = { onLoggedOut: () => void };

/** What the admin who is logged in may do. The server checks it as well. */
export const Areas = createContext<readonly Area[]>([]);
export const useMay = (area: Area) => useContext(Areas).includes(area);

export const rupees = (n: unknown) => `₹${Number(n).toLocaleString('en-IN')}`;
const day = new Intl.DateTimeFormat('en-IN', { day: 'numeric', month: 'short', year: 'numeric' });
const time = new Intl.DateTimeFormat('en-IN', {
  day: 'numeric', month: 'short', year: 'numeric', hour: 'numeric', minute: '2-digit',
});
export const dateOf = (at: string) => day.format(new Date(at));
export const timeOf = (at: string) => time.format(new Date(at));
export const METHODS = ['UPI', 'Card', 'Net banking', 'Cash'];
export const KIND: Record<BookingKind, string> = {
  service: 'Service', amc: 'AMC plan', order: 'Product order', rental: 'Machine rental', drone: 'Drone', b2b: 'Business project',
};
export const Phone = ({ number }: { number: string }) => (
  <a href={`tel:+91${number}`}>+91 {number.slice(0, 5)} {number.slice(5)}</a>
);

/** Runs one request at a time and keeps what went wrong. */
export function useWork(onLoggedOut: () => void) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const run = async (work: () => Promise<unknown>, onError?: (error: ApiError) => void) => {
    setBusy(true);
    setError('');
    try {
      await work();
      return true;
    } catch (problem) {
      if (!(problem instanceof ApiError)) {
        throw problem;
      }
      if (problem.status === 401) {
        onLoggedOut();
      }
      setError(problem.message);
      onError?.(problem);
      return false;
    } finally {
      setBusy(false);
    }
  };
  return { busy, error, run };
}

/** Loads something once and again on `reload`. */
export function useData<T>(ask: () => Promise<T>, onLoggedOut: () => void) {
  const [data, setData] = useState<T | null>(null);
  const [error, setError] = useState('');
  const [turn, setTurn] = useState(0);
  useEffect(() => {
    // An answer that comes after a newer question is not used.
    let old = false;
    ask().then(
      answer => {
        if (!old) {
          setData(answer);
          setError('');
        }
      },
      (problem: ApiError) => {
        if (problem.status === 401) {
          onLoggedOut();
        }
        if (!old) {
          setError(problem.message);
        }
      },
    );
    return () => {
      old = true;
    };
  }, [ask, turn, onLoggedOut]);
  const reload = useCallback(() => setTurn(n => n + 1), []);
  return { data, error, reload };
}

/** A list that comes 50 rows at a time. Starts again when `ask` changes. */
export function usePages<R extends Page<unknown>>(
  ask: (page: number) => Promise<R>,
  idOf: (row: R['rows'][number]) => unknown,
  onLoggedOut: () => void,
) {
  const [wanted, setWanted] = useState({ ask, page: 0 });
  const [data, setData] = useState<R | null>(null);
  const [busy, setBusy] = useState(true);
  const [error, setError] = useState('');
  const id = useRef(idOf);
  const reload = useCallback(() => setWanted({ ask, page: 0 }), [ask]);
  useEffect(() => {
    setWanted(now => (now.ask === ask ? now : { ask, page: 0 }));
  }, [ask]);
  useEffect(() => {
    let old = false;
    setBusy(true);
    setError('');
    wanted
      .ask(wanted.page)
      .then(
        answer => {
          if (!old) {
            setData(now => {
              const before: R['rows'] = wanted.page > 0 && now ? now.rows : [];
              // Something new meanwhile moves the pages by one.
              const known = new Set(before.map(id.current));
              return { ...answer, rows: [...before, ...answer.rows.filter(x => !known.has(id.current(x)))] };
            });
          }
        },
        (problem: ApiError) => {
          if (problem.status === 401) {
            onLoggedOut();
          }
          if (!old) {
            setError(problem.message);
          }
        },
      )
      .finally(() => !old && setBusy(false));
    return () => {
      old = true;
    };
  }, [wanted, onLoggedOut]);
  const more = data !== null && data.rows.length < data.total && (
    <p className="more">
      <button className="outline" disabled={busy} onClick={() => setWanted({ ...wanted, page: wanted.page + 1 })}>
        {busy ? 'Please wait' : 'Show more'}
      </button>
    </p>
  );
  const problem = (
    <p role="alert" className="message bad">
      {error} {error && <button className="outline" onClick={() => setWanted({ ...wanted })}>Try again</button>}
    </p>
  );
  return { data, busy, more, problem, reload };
}

/** Text of a search field, once typing stops. */
export function useSearch(start = '') {
  const [text, setText] = useState(start);
  const [words, setWords] = useState(start);
  useEffect(() => {
    const timer = setTimeout(() => setWords(text.trim()), 300);
    return () => clearTimeout(timer);
  }, [text]);
  return { text, setText, words };
}

/** Asks in the style of the panel, in place of confirm() of the browser. Escape means no. */
export function askFirst(title: string, text: string, yes: string, no: string, danger = true) {
  return new Promise<boolean>(done => {
    const dialog = document.createElement('dialog');
    dialog.className = 'ask';
    dialog.setAttribute('role', 'alertdialog');
    dialog.setAttribute('aria-label', title);
    const add = <K extends keyof HTMLElementTagNameMap>(parent: HTMLElement, tag: K, words = '', className = '') => {
      const made = document.createElement(tag);
      made.textContent = words;
      made.className = className;
      parent.append(made);
      return made;
    };
    add(dialog, 'h2', title);
    add(dialog, 'p', text);
    const answers = add(dialog, 'div', '', 'answers');
    add(answers, 'button', no, 'outline').onclick = () => dialog.close();
    add(answers, 'button', yes, danger ? 'danger solid' : '').onclick = () => dialog.close('yes');
    // A dialog below this one must not hear its events.
    dialog.oncancel = event => event.stopPropagation();
    dialog.onclose = () => {
      dialog.remove();
      done(dialog.returnValue === 'yes');
    };
    document.body.append(dialog);
    dialog.showModal();
  });
}

/** A panel at the right side. Asks before closing when something was typed and not sent. */
export function Dialog({ title, onClose, children }: { title: string; onClose: () => void; children: ReactNode }) {
  const dialog = useRef<HTMLDialogElement>(null);
  useEffect(() => dialog.current?.showModal(), []);
  const close = async () => {
    const typed = [...dialog.current!.querySelectorAll<HTMLTextAreaElement | HTMLInputElement>('textarea, [data-typed]')];
    const unsent = typed.some(x => x.value.trim() && x.value !== x.dataset.typed);
    if (!unsent || (await askFirst('Close without saving?', 'What you typed will be lost.', 'Close', 'Keep writing'))) {
      onClose();
    }
  };
  return (
    <dialog
      ref={dialog}
      aria-labelledby="dialog-title"
      onCancel={event => {
        event.preventDefault();
        close();
      }}
    >
      <header>
        <h2 id="dialog-title">{title}</h2>
        <button type="button" className="plain" onClick={close}>Close</button>
      </header>
      <div className="dialog-body">{children}</div>
    </dialog>
  );
}

export function ReplyForm({ id, onDone, onLoggedOut }: { id: number; onDone: () => void } & PageProps) {
  const [text, setText] = useState('');
  const { busy, error, run } = useWork(onLoggedOut);
  const send = async (event: FormEvent) => {
    event.preventDefault();
    await run(async () => {
      await api.reply(id, text);
      setText('');
      onDone();
    });
  };
  return (
    <form className="stack" onSubmit={send}>
      <textarea
        aria-label="Reply"
        placeholder="Your reply. The customer sees it in the app and it cannot be changed later."
        rows={2}
        maxLength={1000}
        required
        value={text}
        onChange={e => setText(e.target.value)}
      />
      {error && <p role="alert" className="error">{error}</p>}
      <button className="outline" disabled={busy}>Send reply</button>
    </form>
  );
}

/** Amount, method and note of money that has already been moved. */
export function MoneyForm({ label, amount, onSave, onLoggedOut }: {
  label: string;
  amount: number;
  onSave: (body: { amount: number; method: string; note: string }) => Promise<unknown>;
} & PageProps) {
  const [sum, setSum] = useState(String(amount));
  const [method, setMethod] = useState(METHODS[0]);
  const [note, setNote] = useState('');
  const { busy, error, run } = useWork(onLoggedOut);
  return (
    <form
      className="stack"
      onSubmit={event => {
        event.preventDefault();
        run(() => onSave({ amount: Number(sum), method, note }));
      }}
    >
      <div className="row">
        <label>
          Amount (₹)
          <input
            type="number" min={1} step={1} required data-typed={amount} value={sum}
            onChange={e => setSum(e.target.value)} onWheel={e => e.currentTarget.blur()}
          />
        </label>
        <label>
          Method
          <select value={method} onChange={e => setMethod(e.target.value)}>
            {METHODS.map(m => <option key={m}>{m}</option>)}
          </select>
        </label>
      </div>
      <label>
        Note
        <input data-typed="" maxLength={200} placeholder="Such as the UPI reference number" value={note} onChange={e => setNote(e.target.value)} />
      </label>
      {error && <p role="alert" className="error">{error}</p>}
      <button disabled={busy}>{label}</button>
    </form>
  );
}
