import { createAsyncStorage } from '@react-native-async-storage/async-storage';
import type { Booking, TeamRequest } from '../data/bookings';
import { AccountKind, Address, CatalogData, isActivity, isCatalog } from '../api';
import firstCatalog from '../data/catalog.json';

/** Everything that stays on the phone when the app is closed. */
export type SavedState = {
  /** Proof of the login for the server. */
  token: string | null;
  /** True once the OTP and the profile page are done. */
  loggedIn: boolean;
  name: string;
  kind: AccountKind;
  mobile: string;
  addresses: Address[];
  addressId: string | null;
  cart: Record<string, number>;
  wishlist: string[];
  bookings: Booking[];
  requests: TeamRequest[];
  seen: number;
};

export const emptyState: SavedState = {
  token: null,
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
    if (!saved || typeof saved !== 'object') {
      return emptyState;
    }
    if (!saved.token) {
      // From before the server: log in again. The cart stays.
      return { ...emptyState, ...saved, token: null, loggedIn: false, addresses: [], addressId: null, bookings: [], requests: [] };
    }
    if (!isActivity(saved)) {
      return { ...emptyState, ...saved, bookings: [], requests: [] };
    }
    // Test bookings from before the server have no payments; the real ones are loaded at once.
    const bookings = saved.bookings.filter((b: Booking) => typeof b.paid === 'number');
    return { ...emptyState, ...saved, bookings };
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

const CATALOG_KEY = 'catalog.v1';

/** The last catalog from the server, or the one that came with the app. Never throws. */
export async function loadCatalog(): Promise<CatalogData> {
  try {
    const text = await storage.getItem(CATALOG_KEY);
    const saved = text ? JSON.parse(text) : null;
    return isCatalog(saved) ? saved : firstCatalog;
  } catch (error) {
    console.warn('Could not read the saved catalog', error);
    return firstCatalog;
  }
}

export function saveCatalog(catalog: CatalogData) {
  storage
    .setItem(CATALOG_KEY, JSON.stringify(catalog))
    .catch(error => console.warn('Could not save the catalog', error));
}
