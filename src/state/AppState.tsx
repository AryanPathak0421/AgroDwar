import React, { createContext, ReactNode, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import { Booking, BookingDraft, createBooking, newId, TeamRequest, Topic } from '../data/bookings';
import { emptyState, SavedState, saveState } from './storage';

export type AccountKind = 'Individual' | 'Business';
export type AddressInput = { kind: string; line: string; city: string; pin: string };
export type Address = AddressInput & { id: number };

type AppState = {
  name: string;
  kind: AccountKind;
  mobile: string;
  /** Also completes the login. */
  setProfile: (name: string, kind: AccountKind) => void;
  setMobile: (mobile: string) => void;
  addresses: Address[];
  /** The address that new bookings use. */
  address: Address | null;
  addAddress: (address: AddressInput) => void;
  selectAddress: (id: number) => void;
  removeAddress: (id: number) => void;
  cart: Record<string, number>;
  cartCount: number;
  setQuantity: (productId: string, quantity: number) => void;
  addToCart: (productId: string) => void;
  clearCart: () => void;
  wishlist: string[];
  toggleWish: (productId: string) => void;
  /** Newest first. */
  bookings: Booking[];
  /** Saves a sample booking and returns its id. */
  book: (draft: BookingDraft) => string;
  updateBooking: (id: string, change: (b: Booking) => Booking) => void;
  requests: TeamRequest[];
  sendRequest: (topic: Topic, text: string, bookingId?: string) => void;
  /** Number of updates the person has already opened. */
  seen: number;
  markSeen: (count: number) => void;
  logOut: () => void;
};

const Context = createContext<AppState | null>(null);

/** Sample state, kept on this phone only. Swap these setters for API calls later. */
export function AppStateProvider({ saved, children }: { saved: SavedState; children: ReactNode }) {
  const [loggedIn, setLoggedIn] = useState(saved.loggedIn);
  const [name, setName] = useState(saved.name);
  const [kind, setKind] = useState<AccountKind>(saved.kind);
  const [mobile, setMobile] = useState(saved.mobile);
  const [addresses, setAddresses] = useState<Address[]>(saved.addresses);
  const [addressId, setAddressId] = useState<number | null>(saved.addressId);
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
      loggedIn, name, kind, mobile, addresses, addressId, cart, wishlist, bookings, requests, seen,
    });
  }, [loggedIn, name, kind, mobile, addresses, addressId, cart, wishlist, bookings, requests, seen]);

  const setProfile = useCallback((nextName: string, nextKind: AccountKind) => {
    setName(nextName);
    setKind(nextKind);
    setLoggedIn(true);
  }, []);

  const addAddress = useCallback(
    (input: AddressInput) => {
      const id = addresses.reduce((max, a) => Math.max(max, a.id), 0) + 1;
      setAddresses([...addresses, { ...input, id }]);
      setAddressId(id);
    },
    [addresses],
  );
  const removeAddress = useCallback((id: number) => {
    setAddresses(current => current.filter(a => a.id !== id));
  }, []);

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

  const book = useCallback(
    (draft: BookingDraft) => {
      const id = newId(bookings);
      setBookings([createBooking(draft, id), ...bookings]);
      return id;
    },
    [bookings],
  );
  const updateBooking = useCallback((id: string, change: (b: Booking) => Booking) => {
    setBookings(current => current.map(b => (b.id === id ? change(b) : b)));
  }, []);

  const sendRequest = useCallback((topic: Topic, text: string, bookingId?: string) => {
    setRequests(current => [
      { id: current.length + 1, topic, text, bookingId, createdAt: Date.now() },
      ...current,
    ]);
  }, []);

  const logOut = useCallback(() => {
    setLoggedIn(false);
    setName(emptyState.name);
    setKind(emptyState.kind);
    setMobile('');
    setAddresses([]);
    setAddressId(null);
    setCart({});
    setWishlist([]);
    setBookings([]);
    setRequests([]);
    markSeen(0);
  }, []);

  const value = useMemo(
    () => ({
      name,
      kind,
      mobile,
      setProfile,
      setMobile,
      addresses,
      address: addresses.find(a => a.id === addressId) ?? addresses[0] ?? null,
      addAddress,
      selectAddress: setAddressId,
      removeAddress,
      cart,
      cartCount: Object.values(cart).reduce((sum, n) => sum + n, 0),
      setQuantity,
      addToCart,
      clearCart,
      wishlist,
      toggleWish,
      bookings,
      book,
      updateBooking,
      requests,
      sendRequest,
      seen,
      markSeen,
      logOut,
    }),
    [
      name, kind, mobile, addresses, addressId, cart, wishlist, bookings, requests, seen,
      setProfile, addAddress, removeAddress, setQuantity, addToCart, clearCart, toggleWish,
      book, updateBooking, sendRequest, logOut,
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
