import type { Category } from './data/catalog';
import type { PriceLine } from './data/format';
import type { Job } from './data/jobs';
import { upload } from './upload';

/**
 * The server (../backend). Release builds use the live one. While developing, "localhost" on the phone reaches the computer through
 * `adb reverse tcp:4000 tcp:4000`.
 */
export const API_URL = __DEV__ ? 'http://localhost:4000/v1' : 'https://agrototal.in/v1';
const TIMEOUT = 15_000;

export type Profile = {
  ownerName: string;
  /** Of the business. */
  name: string;
  kinds: Category[];
  address: string;
  city: string;
  pin: string;
  radius: number;
  days: string[];
  opens: string;
  closes: string;
  /** File name on the server of each paper, by its id. */
  papers: Record<string, string>;
  holder: string;
  account: string;
  ifsc: string;
  gst: string;
};
/** Where the office sends the money: a bank account, a UPI ID or both. `qr` is a file on the server. */
export type PayTo = { holder: string; account: string; ifsc: string; mobile: string; upi: string; qr: string };
/** What the office knows of each entry in the wallet; rupees, below zero when they went out. */
export type Entry = {
  id: number; type: 'sale' | 'refund' | 'payout' | 'payin' | 'offset'; text: string;
  wallet: number; owed: number; walletAfter: number; owedAfter: number; at: number; bookingId: string | null;
};
/** Something of the admin that a vendor can offer at an own rate. */
export type Choice = { id: string; name: string; group: string; price: number; unit: string; about: string };
export type ItemData = Record<string, string | number | string[]>;
export type Item = {
  id: string;
  kind: Category;
  /** Of a service or spraying: the id of the `Choice`. */
  baseId: string | null;
  /** As sent last, and as approved last. */
  data: ItemData;
  live: ItemData | null;
  status: 'pending' | 'approved' | 'rejected';
  reason: string | null;
  available: boolean;
  /** The office took it out of the app. */
  hidden: boolean;
  stock: number | null;
};
/** Everything of one vendor; the server sends it with every answer. */
export type VendorState = {
  mobile: string;
  status: 'registering' | 'review' | 'rejected' | 'suspended' | 'approved';
  reason: string | null;
  profile: Profile;
  askedKinds: Category[];
  /** Approved, but changes wait for the office. */
  checking: boolean;
  online: boolean;
  payTo: PayTo;
  /** Agreed with this vendor, in place of the percents of the categories. */
  specialRate: number | null;
  /** Percent that the office keeps, by category. */
  categories: { kind: string; name: string; commission: number }[];
  minWithdrawal: number;
  /** Commission that may be owed before payouts stop. */
  maxOwed: number;
  choices: { service: Choice[]; drone: Choice[] };
  items: Item[];
  jobs: Job[];
  /** `wallet`: the office owes it to the vendor. `owed`: commission of cash jobs, the other way round. */
  money: {
    wallet: number; owed: number; blocked: boolean; available: number; waiting: number; requested: number; earned: number; paid: number;
  };
  /** Newest first. */
  ledger: Entry[];
  finished: { id: string; kind: Job['kind']; title: string; at: number; gross: number; commission: number }[];
  withdrawals: {
    id: number; amount: number; status: 'pending' | 'approved' | 'paid' | 'rejected'; reason: string | null; account: string; upi: string;
    at: number;
  }[];
  /** `title`: only broadcasts of the office have one. */
  notices: { id: number | string; title?: string | null; text: string; at: number; bookingId: string | null }[];
  unseen: number;
};

/** `message` can be shown to the vendor. `status` is 0 when the server was not reached. */
export class ApiError extends Error {
  readonly status: number;
  constructor(status: number, message: string) {
    super(message);
    this.status = status;
  }
}
const UNREACHED = 'Could not reach Agro Total. Check your internet and try again.';

function read(status: number, text: string) {
  let data: any;
  try {
    data = text ? JSON.parse(text) : undefined;
  } catch {
    data = undefined;
  }
  const ok = status >= 200 && status < 300;
  if (!ok || (text && data === undefined)) {
    const known = !ok && status !== 500 && typeof data?.message === 'string';
    throw new ApiError(status, known ? data.message : 'Something went wrong. Please try again.');
  }
  return data;
}

async function request<T>(method: string, path: string, token?: string, body?: object): Promise<T> {
  const abort = new AbortController();
  const timer = setTimeout(() => abort.abort(), TIMEOUT);
  let status = 0;
  let text = '';
  try {
    const response = await fetch(API_URL + path, {
      method,
      headers: {
        ...(body && { 'Content-Type': 'application/json' }),
        ...(token && { Authorization: `Bearer ${token}` }),
      },
      body: body && JSON.stringify(body),
      signal: abort.signal,
    });
    text = await response.text();
    status = response.status;
  } catch {
    throw new ApiError(0, UNREACHED);
  } finally {
    clearTimeout(timer);
  }
  return read(status, text);
}
async function send(path: string, token: string, uri: string) {
  const { status, text } = await upload(API_URL + path, token, uri).catch(() => {
    throw new ApiError(0, UNREACHED);
  });
  return read(status, text);
}

/** Where a photo of the server is shown from. */
export const photoUrl = (photo: string) => (photo.startsWith('/') ? API_URL.replace(/\/v1$/, photo) : photo);
/** Papers are private: only this vendor gets them. */
export const paperSource = (token: string, name: string) => ({
  uri: `${API_URL}/vendor/papers/${name}`,
  headers: { Authorization: `Bearer ${token}` },
});

type Change = (token: string) => Promise<VendorState>;
const post = (path: string, body: object = {}): Change => token => request('POST', `/vendor${path}`, token, body);
const put = (path: string, body: object): Change => token => request('PUT', `/vendor${path}`, token, body);

export const api = {
  sendOtp: (mobile: string) => request<unknown>('POST', '/auth/otp', undefined, { mobile }),
  logIn: (mobile: string, code: string) =>
    request<{ token: string; state: VendorState }>('POST', '/vendor/login', undefined, { mobile, code }),
  logOut: (token: string) => request<void>('POST', '/vendor/logout', token),
  state: (token: string) => request<VendorState>('GET', '/vendor', token),
  sendPaper: async (token: string, uri: string): Promise<string> => (await send('/vendor/papers', token, uri)).paper,
  sendPhoto: async (token: string, uri: string): Promise<string> => (await send('/vendor/photos', token, uri)).photo,

  /* Changes: hand these to `run` of useApp. */
  saveProfile: (profile: Profile) => put('/profile', profile),
  setOnline: (online: boolean) => put('/online', { online }),
  readNotices: () => post('/notices/read'),
  addItem: (kind: Category, data: object) => post(`/items/${kind}`, data),
  changeItem: (id: string, data: object) => put(`/items/${id}`, data),
  setAvailable: (id: string, available: boolean) => put(`/items/${id}/available`, { available }),
  removeItem: (id: string): Change => token => request('DELETE', `/vendor/items/${id}`, token),
  accept: (id: string) => post(`/jobs/${id}/accept`),
  reject: (id: string, reason: string) => post(`/jobs/${id}/reject`, { reason }),
  /** `from`: the step on the screen, so a second tap does nothing. */
  step: (id: string, from: number, more?: { code?: string; damage?: { amount: number; text: string } }) =>
    post(`/jobs/${id}/step`, { from, ...more }),
  visit: (id: string, text: string) => post(`/jobs/${id}/visit`, { text }),
  quote: (id: string, bill: PriceLine[], note: string) => post(`/jobs/${id}/quote`, { bill, note }),
  setPhotos: (id: string, photos: string[]) => put(`/jobs/${id}/photos`, { photos }),
  withdraw: (amount: number, details: PayTo) => post('/withdrawals', { amount, details }),
};
