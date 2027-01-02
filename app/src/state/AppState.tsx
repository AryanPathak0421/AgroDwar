import React, { createContext, ReactNode, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import { AppState as Phone } from 'react-native';
import { Booking, TeamRequest, Topic, totalOf } from '../data/bookings';
import {
  AccountKind, Activity, Address, AddressInput, api, ApiError, BookingInput, isActivity, LoginEnded, Me,
  PaymentInput, PaymentOrder, QuoteAnswer,
} from '../api';
import { useCatalog } from './Catalog';
import { emptyState, SavedState, saveState } from './storage';

export type { AccountKind, Address, AddressInput };

type AppState = {
  name: string;
  kind: AccountKind;
  mobile: string;
  /** Checks the OTP. True when the profile page must still be filled in. */
  logIn: (mobile: string, code: string) => Promise<boolean>;
  /** Also completes the login. */
  saveProfile: (name: string, kind: AccountKind) => Promise<void>;
  addresses: Address[];
  /** The address that new bookings use. */
  address: Address | null;
  addAddress: (address: AddressInput) => Promise<void>;
  /** Asks the server something for one page only; nothing is kept. */
  lookUp: <T>(call: (login: string) => Promise<T>) => Promise<T>;
  selectAddress: (id: string) => Promise<void>;
  removeAddress: (id: string) => Promise<void>;
  cart: Record<string, number>;
  cartCount: number;
  setQuantity: (productId: string, quantity: number) => void;
  addToCart: (productId: string) => void;
  clearCart: () => void;
  wishlist: string[];
  toggleWish: (productId: string) => void;
  /** Newest first. */
  bookings: Booking[];
  /** Books at the chosen address and returns the id. The same `key` never books twice. */
  book: (input: BookingInput, key: string, payment?: PaymentInput) => Promise<string>;
  cancelBooking: (id: string) => Promise<void>;
  startPayment: (id: string) => Promise<PaymentOrder | undefined>;
  /** Asks how the payment went; true when nothing is left to pay. */
  checkPayment: (id: string) => Promise<boolean>;
  payCash: (id: string) => Promise<void>;
  answerQuote: (id: string, answer: QuoteAnswer) => Promise<void>;
  review: (id: string, rating: number, text: string) => Promise<void>;
  /** Asks the server for news about bookings and requests. Stays silent without internet. */
  refresh: () => Promise<void>;
  requests: TeamRequest[];
  sendRequest: (topic: Topic, text: string, bookingId?: string) => Promise<void>;
  /** Number of updates the person has already opened. */
  seen: number;
  markSeen: (count: number) => void;
  logOut: () => void;
};

const Context = createContext<AppState | null>(null);

type Props = {
  saved: SavedState;
  /** Called when the server no longer accepts the login. */
  onLoginEnded: () => void;
  children: ReactNode;
};

/**
 * Login, profile, addresses, bookings and requests live on the server; the phone keeps a copy
 * to show at once. Cart and wishlist are on this phone only.
 */
export function AppStateProvider({ saved, onLoginEnded, children }: Props) {
  const { product } = useCatalog();
  const [token, setToken] = useState(saved.token);
  const [loggedIn, setLoggedIn] = useState(saved.loggedIn);
  const [name, setName] = useState(saved.name);
  const [kind, setKind] = useState<AccountKind>(saved.kind);
  const [mobile, setMobile] = useState(saved.mobile);
  const [addresses, setAddresses] = useState<Address[]>(saved.addresses);
  const [addressId, setAddressId] = useState<string | null>(saved.addressId);
  const [cart, setCart] = useState<Record<string, number>>(saved.cart);
  const [wishlist, setWishlist] = useState<string[]>(saved.wishlist);
  const [bookings, setBookings] = useState<Booking[]>(saved.bookings);
  const [requests, setRequests] = useState<TeamRequest[]>(saved.requests);
  const [seen, markSeen] = useState(saved.seen);

  const first = useRef(true);
  useEffect(() => {
    // Nothing has changed yet on the first run.
    if (first.current) {
      first.current = false;
      return;
    }
    saveState({
      token, loggedIn, name, kind, mobile, addresses, addressId, cart, wishlist, bookings, requests, seen,
    });
  }, [
    token, loggedIn, name, kind, mobile, addresses, addressId, cart, wishlist, bookings, requests,
    seen,
  ]);

  /** The login in use right now; an answer that belongs to an older one is dropped. */
  const loginRef = useRef(saved.token);
  const keepToken = useCallback((next: string | null) => {
    loginRef.current = next;
    setToken(next);
  }, []);
  const showMe = useCallback((me: Me) => {
    setName(me.name ?? emptyState.name);
    setKind(me.kind);
    setMobile(me.mobile);
    setAddresses(me.addresses);
    setAddressId(me.defaultAddressId);
    setLoggedIn(me.name !== null);
  }, []);
  const clearPhoneData = useCallback(() => {
    setCart({});
    setWishlist([]);
    setBookings([]);
    setRequests([]);
    markSeen(0);
  }, []);

  const showActivity = useCallback((activity: Activity) => {
    if (isActivity(activity)) {
      setBookings(activity.bookings);
      setRequests(activity.requests);
    }
  }, []);

  const sent = useRef(0);
  /** The newest question whose answer is on screen, for the profile and for the bookings. */
  const shown = useRef({ me: 0, activity: 0, page: 0 });
  /** Asks the server and shows what it answers with. */
  const ask = useCallback(
    async <T,>(part: 'me' | 'activity' | 'page', call: (login: string) => Promise<T>, show: (answer: T) => void) => {
      const login = loginRef.current;
      if (!login) {
        throw new LoginEnded(401, 'Please log in again');
      }
      const number = ++sent.current;
      try {
        const answer = await call(login);
        // A slow, older answer must not replace a newer one.
        if (loginRef.current === login && number > shown.current[part]) {
          shown.current[part] = number;
          show(answer);
        }
        return answer;
      } catch (error) {
        if (!(error instanceof ApiError) || error.status !== 401) {
          throw error;
        }
        if (loginRef.current === login) {
          // The cart stays for when the same person logs in again.
          keepToken(null);
          setLoggedIn(false);
          onLoginEnded();
        }
        throw new LoginEnded(401, error.message);
      }
    },
    [onLoginEnded, keepToken],
  );
  const change = useCallback(
    async (call: (login: string) => Promise<Me>) => {
      await ask('me', call, showMe);
    },
    [ask, showMe],
  );
  const act = useCallback(
    <T extends Activity>(call: (login: string) => Promise<T>) => ask('activity', call, showActivity),
    [ask, showActivity],
  );
  const lookUp = useCallback(
    <T,>(call: (login: string) => Promise<T>) => ask('page', call, () => {}),
    [ask],
  );
  const refresh = useCallback(async () => {
    if (loginRef.current) {
      // The next look at the page asks again.
      await act(api.activity).catch(() => {});
    }
  }, [act]);

  useEffect(() => {
    if (saved.token && saved.loggedIn) {
      // Without internet the saved copy stays on screen.
      change(api.me).catch(() => {});
      refresh();
    }
  }, [saved, change, refresh]);
  useEffect(() => {
    const listener = Phone.addEventListener('change', state => {
      if (state === 'active') {
        refresh();
      }
    });
    return () => listener.remove();
  }, [refresh]);

  const logIn = useCallback(
    async (number: string, code: string) => {
      const answer = await api.verifyOtp(number, code);
      if (answer.me.mobile !== mobile) {
        clearPhoneData();
      }
      keepToken(answer.token);
      showMe(answer.me);
      refresh();
      return answer.me.name === null;
    },
    [mobile, clearPhoneData, showMe, keepToken, refresh],
  );
  const saveProfile = useCallback(
    (nextName: string, nextKind: AccountKind) =>
      change(login => api.saveProfile(login, nextName, nextKind)),
    [change],
  );
  const addAddress = useCallback(
    (input: AddressInput) => change(login => api.addAddress(login, input)),
    [change],
  );
  const selectAddress = useCallback(
    (id: string) => change(login => api.chooseAddress(login, id)),
    [change],
  );
  const removeAddress = useCallback(
    (id: string) => change(login => api.removeAddress(login, id)),
    [change],
  );

  const setQuantity = useCallback((id: string, quantity: number) => {
    setCart(current => {
      const next = { ...current };
      if (quantity > 0) {
        next[id] = quantity;
      } else {
        delete next[id];
      }
      return next;
    });
  }, []);
  const addToCart = useCallback((id: string) => {
    setCart(current => ({ ...current, [id]: (current[id] ?? 0) + 1 }));
  }, []);
  const clearCart = useCallback(() => setCart({}), []);

  const toggleWish = useCallback((id: string) => {
    setWishlist(current =>
      current.includes(id) ? current.filter(x => x !== id) : [...current, id],
    );
  }, []);

  const usedAddress = addresses.find(a => a.id === addressId) ?? addresses[0] ?? null;
  const usedAddressId = usedAddress?.id;
  const book = useCallback(
    async (input: BookingInput, key: string, payment?: PaymentInput) => {
      const more = { key, addressId: usedAddressId, ...payment };
      return (await act(login => api.book(login, input, more))).id;
    },
    [act, usedAddressId],
  );
  const cancelBooking = useCallback(
    async (id: string) => {
      await act(login => api.cancelBooking(login, id));
    },
    [act],
  );
  const startPayment = useCallback(
    async (id: string) => (await act(login => api.startPayment(login, id))).order,
    [act],
  );
  const checkPayment = useCallback(
    async (id: string) => {
      const answer = await act(login => api.checkPayment(login, id));
      const booking = answer.bookings.find(b => b.id === id);
      return !!booking && booking.paid >= totalOf(booking);
    },
    [act],
  );
  const payCash = useCallback(
    async (id: string) => {
      await act(login => api.payCash(login, id));
    },
    [act],
  );
  const answerQuote = useCallback(
    async (id: string, answer: QuoteAnswer) => {
      await act(login => api.answerQuote(login, id, answer));
    },
    [act],
  );
  const review = useCallback(
    async (id: string, rating: number, text: string) => {
      await act(login => api.review(login, id, rating, text));
    },
    [act],
  );
  const sendRequest = useCallback(
    async (topic: Topic, text: string, bookingId?: string) => {
      await act(login => api.sendRequest(login, topic, text, bookingId));
    },
    [act],
  );

  const logOut = useCallback(() => {
    if (loginRef.current) {
      // The phone logs out at once, even without internet.
      api.logOut(loginRef.current).catch(() => {});
    }
    keepToken(null);
    setLoggedIn(false);
    setName(emptyState.name);
    setKind(emptyState.kind);
    setMobile('');
    setAddresses([]);
    setAddressId(null);
    clearPhoneData();
  }, [clearPhoneData, keepToken]);

  const value = useMemo(
    () => ({
      name,
      kind,
      mobile,
      logIn,
      saveProfile,
      addresses,
      address: usedAddress,
      addAddress,
      lookUp,
      selectAddress,
      removeAddress,
      cart,
      // Items that are no longer sold do not count.
      cartCount: Object.entries(cart).reduce((sum, [id, n]) => sum + (product(id) ? n : 0), 0),
      setQuantity,
      addToCart,
      clearCart,
      wishlist,
      toggleWish,
      bookings,
      book,
      cancelBooking,
      startPayment,
      checkPayment,
      payCash,
      answerQuote,
      review,
      refresh,
      requests,
      sendRequest,
      seen,
      markSeen,
      logOut,
    }),
    [
      name, kind, mobile, addresses, usedAddress, cart, wishlist, bookings, requests, seen,
      logIn, saveProfile, addAddress, lookUp, selectAddress, removeAddress, setQuantity, addToCart, clearCart, toggleWish,
      book, cancelBooking, startPayment, checkPayment, payCash, answerQuote, review, refresh, sendRequest, logOut, product,
    ],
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
