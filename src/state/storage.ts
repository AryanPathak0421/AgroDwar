import { createAsyncStorage } from '@react-native-async-storage/async-storage';
import type { Booking, TeamRequest } from '../data/bookings';
import type { AccountKind, Address } from './AppState';

/** Everything that stays on the phone when the app is closed. */
export type SavedState = {
  /** True once the OTP and the profile page are done. */
  loggedIn: boolean;
  name: string;
  kind: AccountKind;
  mobile: string;
  addresses: Address[];
  addressId: number | null;
  cart: Record<string, number>;
  wishlist: string[];
  bookings: Booking[];
  requests: TeamRequest[];
  seen: number;
};

export const emptyState: SavedState = {
  loggedIn: false,
  name: 'Guest',
  kind: 'Individual',
  mobile: '',
  addresses: [],
  addressId: null,
  cart: {},
  wishlist: [],
  bookings: [],
  requests: [],
  seen: 0,
};

const storage = createAsyncStorage('agrodwar');
/** Raise the number when the shape of SavedState changes in a breaking way. */
const KEY = 'state.v1';

/** Never throws: with nothing saved, or unreadable data, the app starts fresh. */
export async function loadState(): Promise<SavedState> {
  try {
    const text = await storage.getItem(KEY);
    const saved = text ? JSON.parse(text) : null;
    return saved && typeof saved === 'object' ? { ...emptyState, ...saved } : emptyState;
  } catch (error) {
    console.warn('Could not read the saved data', error);
    return emptyState;
  }
}

let queue: Promise<void> = Promise.resolve();
/** Writes one after another, so an older state never lands on a newer one. */
export function saveState(state: SavedState) {
  const text = JSON.stringify(state);
  queue = queue
    .then(() => storage.setItem(KEY, text))
    .catch(error => console.warn('Could not save the data', error));
  return queue;
}
