import React, { createContext, ReactNode, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import { AppState as Phone } from 'react-native';
import { Dialog } from '../components/Dialog';
import { api, ApiError, Profile, VendorState } from '../api';
import { save, Saved } from './storage';

/** New requests are looked for this often while the app is open. */
const EVERY = 15_000;

type App = {
  /** Null: nobody is logged in. */
  login: Saved | null;
  /** True while the server works on something that was asked for. */
  busy: boolean;
  /** The last look for news did not reach the server. */
  offline: boolean;
  logIn: (mobile: string, code: string) => Promise<boolean>;
  logOut: () => void;
  /** Sends a change. When it is not possible, tells the vendor why and gives false. */
  run: (change: (token: string) => Promise<VendorState>) => Promise<boolean>;
  /** Sends a photo and gives its name on the server, or null. */
  sendPhoto: (uri: string, paper?: boolean) => Promise<string | null>;
  setDraft: (draft: Profile | null) => void;
  refresh: () => void;
};
const Context = createContext<App | null>(null);

export function AppStateProvider({ saved, children }: { saved: Saved | null; children: ReactNode }) {
  const [login, setLogin] = useState(saved);
  const [busy, setBusy] = useState(false);
  const [offline, setOffline] = useState(false);
  const now = useRef(saved);
  const working = useRef(false);
  /** Goes up with every change, so an answer from before it is not used. */
  const turn = useRef(0);

  const set = useCallback((next: Saved | null) => {
    now.current = next;
    setLogin(next);
    save(next);
  }, []);
  const ended = useCallback((error: unknown) => {
    if (error instanceof ApiError && error.status === 401 && now.current) {
      set(null);
      return true;
    }
    return false;
  }, [set]);

  /** One thing at a time, so a second tap does nothing. */
  const work = useCallback(async <T,>(task: () => Promise<T>): Promise<T | null> => {
    if (working.current) {
      return null;
    }
    working.current = true;
    turn.current++;
    setBusy(true);
    try {
      return await task();
    } catch (error) {
      if (!(error instanceof ApiError)) {
        throw error;
      }
      ended(error);
      Dialog.alert('Please check', error.message);
      return null;
    } finally {
      working.current = false;
      setBusy(false);
    }
  }, [ended]);

  const refresh = useCallback(async () => {
    const login_ = now.current;
    if (!login_ || working.current) {
      return;
    }
    const mine = ++turn.current;
    try {
      const state = await api.state(login_.token);
      if (mine === turn.current && now.current) {
        set({ ...now.current, state });
      }
      setOffline(false);
    } catch (error) {
      if (mine === turn.current && !ended(error)) {
        setOffline(true);
      }
    }
  }, [set, ended]);

  const run = useCallback(async (change: (token: string) => Promise<VendorState>) => {
    const state = await work(() => change(now.current!.token));
    if (state && now.current) {
      set({ ...now.current, state });
      return true;
    }
    // What is on the screen may be old, such as a request that somebody else took.
    refresh();
    return false;
  }, [work, set, refresh]);

  const logIn = useCallback(async (mobile: string, code: string) => {
    const answer = await work(() => api.logIn(mobile, code));
    if (answer) {
      set({ ...answer, draft: null });
    }
    return !!answer;
  }, [work, set]);
  const logOut = useCallback(() => {
    if (now.current) {
      // Without internet the login ends on this phone only.
      api.logOut(now.current.token).catch(() => {});
      turn.current++;
      set(null);
    }
  }, [set]);
  const sendPhoto = useCallback(
    (uri: string, paper?: boolean) => work(() => (paper ? api.sendPaper : api.sendPhoto)(now.current!.token, uri)),
    [work],
  );
  const setDraft = useCallback((draft: Profile | null) => {
    if (now.current) {
      set({ ...now.current, draft });
    }
  }, [set]);

  const token = login?.token;
  useEffect(() => {
    if (!token) {
      return;
    }
    refresh();
    const timer = setInterval(() => Phone.currentState !== 'background' && refresh(), EVERY);
    const back = Phone.addEventListener('change', state => state === 'active' && refresh());
    return () => {
      clearInterval(timer);
      back.remove();
    };
  }, [token, refresh]);

  const value = useMemo(
    () => ({ login, busy, offline, logIn, logOut, run, sendPhoto, setDraft, refresh }),
    [login, busy, offline, logIn, logOut, run, sendPhoto, setDraft, refresh],
  );
  return <Context.Provider value={value}>{children}</Context.Provider>;
}

export function useApp() {
  const value = useContext(Context);
  if (!value) {
    throw new Error('useApp must be used inside AppStateProvider');
  }
  return value;
}
/** For the pages that need a login. */
export function useVendor() {
  const app = useApp();
  // While logging out a page may be drawn once more.
  const last = useRef(app.login);
  last.current = app.login ?? last.current;
  return { ...app, ...last.current! };
}
