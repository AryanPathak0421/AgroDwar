import { createAsyncStorage } from '@react-native-async-storage/async-storage';
import type { Profile, VendorState } from '../api';

/** What stays on the phone: the login, the last answer of the server, and a half filled registration. */
export type Saved = { token: string; state: VendorState; draft: Profile | null };

const storage = createAsyncStorage('agrodwar-vendor');
/** Raise the number when the shape changes in a breaking way. */
const KEY = 'login.v1';

/** What answers of older versions did not have; the real ones are loaded at once. */
const since = {
  payTo: { holder: '', account: '', ifsc: '', mobile: '', upi: '', qr: '' },
  specialRate: null, categories: [], maxOwed: 0, ledger: [],
  money: { wallet: 0, owed: 0, blocked: false },
};

/** Never throws: with nothing saved, or unreadable data, the app starts at the login. */
export async function load(): Promise<Saved | null> {
  try {
    // Sample data of the first version, which had no server.
    await storage.removeItem('state.v1');
    const text = await storage.getItem(KEY);
    const saved = text ? JSON.parse(text) : null;
    if (typeof saved?.token !== 'string' || !saved.state?.profile) {
      return null;
    }
    const { state } = saved;
    return { ...saved, state: { ...since, ...state, money: { ...since.money, ...state.money } } };
  } catch (error) {
    console.warn('Could not read the saved data', error);
    return null;
  }
}

let queue: Promise<void> = Promise.resolve();
/** Writes one after another, so an older state never lands on a newer one. */
export function save(saved: Saved | null) {
  const text = saved && JSON.stringify(saved);
  queue = queue
    .then(() => (text ? storage.setItem(KEY, text) : storage.removeItem(KEY)))
    .catch(error => console.warn('Could not save the data', error));
  return queue;
}
