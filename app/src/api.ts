import type { Booking, TeamRequest, Topic } from './data/bookings';

/**
 * The Agro Total server (../backend). Release builds use the live one. While developing,
 * "localhost" on the phone reaches the computer through `adb reverse tcp:4000 tcp:4000`.
 */
export const API_URL = __DEV__ ? 'http://localhost:4000/v1' : 'https://agrototal.in/v1';
const TIMEOUT = 15_000;

export type AccountKind = 'Individual' | 'Business';
export type AddressInput = {
  kind: string; line: string; city: string; pin: string;
  /** The place on the map, when the person chose it there. */
  lat?: number | null; lng?: number | null;
};
export type Address = AddressInput & { id: string };
/** What the server finds at a point of the map. */
export type FoundPlace = { line: string; city: string; pin: string; lat: number; lng: number };
export type Suggestion = { id: string; title: string; text: string };
export type Me = {
  mobile: string;
  /** Null until the profile page is done. */
  name: string | null;
  kind: AccountKind;
  defaultAddressId: string | null;
  addresses: Address[];
};

/** What is on sale. Prices are whole rupees. */
export type CatalogData = {
  services: {
    id: string; name: string; group: string; price: number; unit: string; about: string;
    includes: string[]; photo: string | null; home: number | null;
    /** The only vendor who does it; missing for a service of Agro Total. */
    seller?: { id: string; name: string };
  }[];
  products: {
    id: string; name: string; note: string; group: string; price: number; mrp: number;
    rating: number; about: string; photo: string | null; icon: string | null; soldOut: boolean;
    home: number | null;
    /** The vendor who sells it; missing for Agro Total itself. */
    seller?: { id: string; name: string };
  }[];
  machines: {
    id: string; name: string; owner: string; km: number;
    rates: { Hour: number; Day: number; Week: number; Month: number };
    driver: number; delivery: number; deposit: number; specs: string[]; available: boolean;
    photo: string | null;
  }[];
  /** Prices are for the whole period; visits are per month. */
  plans: {
    id: string; name: string; visits: number; monthly: number; quarterly: number; yearly: number;
    points: string[];
  }[];
  /** `rate` is rupees per acre. */
  sprays: { id: string; name: string; rate: number; about: string; icon: string }[];
  coupons: {
    /** The code. */
    name: string; text: string; kinds: string[]; min: number;
    percent: number | null; flat: number | null; max: number | null; once: boolean;
    endsOn: string | null;
  }[];
  /** Approved vendors. */
  vendors: { id: string; name: string; city: string; kinds: string[] }[];
  banners: {
    id: string; name: string; text: string; button: string; place: string; link: string;
    photo: string | null;
  }[];
  faqs: { id: string; name: string; answer: string }[];
  /** Newest first. */
  notices: { id: string; name: string; text: string; createdAt: number }[];
  settings: {
    deliveryFee: number; freeFrom: number; crops: string[];
    /** The server takes online payments. */
    payOnline?: boolean;
  };
};

/** Bookings and requests of the person, newest first. */
export type Activity = { bookings: Booking[]; requests: TeamRequest[] };

/** What is sent to book; the server works out names and prices again. */
export type BookingInput =
  | { kind: 'service'; serviceId: string; vendorId?: string; note?: string; when: string }
  | { kind: 'amc'; planId: string; period: string; when: string }
  | { kind: 'order'; items: Record<string, number> }
  | {
      kind: 'rental'; machineId: string; unit: string; count: number; driver: boolean;
      delivery: boolean; when: string;
    }
  | { kind: 'drone'; sprayId: string; crop: string; unit: string; area: number; when: string }
  | { kind: 'b2b'; need: string; place: string; detail: string; visit: boolean };
export type PaymentInput = { payment: string; coupon?: string; total: number };
/** What the payment page of Razorpay needs; `amount` is in paise. */
export type PaymentOrder = { id: string; key: string; amount: number; name: string; mobile: string };
export type QuoteAnswer =
  | { answer: 'approve'; version: number; payment: string }
  | { answer: 'change'; version: number; message: string }
  | { answer: 'decline'; version: number };

/** `message` can be shown to the person. `status` is 0 when the server was not reached. */
export class ApiError extends Error {
  readonly status: number;
  constructor(status: number, message: string) {
    super(message);
    this.status = status;
  }
}

/** The server no longer accepts this login. */
export class LoginEnded extends ApiError {}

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
    throw new ApiError(0, 'Could not reach Agro Total. Check your internet and try again.');
  } finally {
    clearTimeout(timer);
  }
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

const lists = [
  'services', 'products', 'machines', 'plans', 'sprays', 'coupons', 'vendors', 'banners', 'faqs',
  'notices',
];
/** Keeps a broken answer or file from reaching the screens. */
export const isCatalog = (data: any): data is CatalogData =>
  lists.every(list => Array.isArray(data?.[list])) &&
  Array.isArray(data.settings?.crops) &&
  data.plans.length > 0 &&
  data.sprays.length > 0;

export const isActivity = (data: any): data is Activity =>
  [data?.bookings, data?.requests].every(Array.isArray);

export const api = {
  catalog: () => request<CatalogData>('GET', '/catalog'),
  sendOtp: (mobile: string) => request<unknown>('POST', '/auth/otp', undefined, { mobile }),
  verifyOtp: (mobile: string, code: string) =>
    request<{ token: string; me: Me }>('POST', '/auth/verify', undefined, { mobile, code }),
  logOut: (token: string) => request<void>('POST', '/auth/logout', token),
  me: (token: string) => request<Me>('GET', '/me', token),
  saveProfile: (token: string, name: string, kind: AccountKind) =>
    request<Me>('PUT', '/me/profile', token, { name, kind }),
  addAddress: (token: string, address: AddressInput) =>
    request<Me>('POST', '/me/addresses', token, address),
  chooseAddress: (token: string, id: string) =>
    request<Me>('PUT', `/me/addresses/${id}/default`, token),
  removeAddress: (token: string, id: string) =>
    request<Me>('DELETE', `/me/addresses/${id}`, token),
  placeAt: (token: string, lat: number, lng: number) =>
    request<FoundPlace>('POST', '/maps/address', token, { lat, lng }),
  searchPlaces: (token: string, search: { input: string; lat: number; lng: number; session: string }) =>
    request<Suggestion[]>('POST', '/maps/search', token, search),
  pointOf: (token: string, id: string, session: string) =>
    request<{ lat: number; lng: number }>('POST', '/maps/place', token, { id, session }),
  activity: (token: string) => request<Activity>('GET', '/bookings', token),
  book: (token: string, { kind, ...input }: BookingInput, more: object) =>
    request<Activity & { id: string }>('POST', `/bookings/${kind}`, token, { ...input, ...more }),
  cancelBooking: (token: string, id: string) =>
    request<Activity>('POST', `/bookings/${id}/cancel`, token),
  /** Without `order` nothing is left to pay. */
  startPayment: (token: string, id: string) =>
    request<Activity & { order?: PaymentOrder }>('POST', `/bookings/${id}/pay`, token),
  checkPayment: (token: string, id: string) =>
    request<Activity>('POST', `/bookings/${id}/pay/check`, token),
  /** For a booking that waits for an online payment. */
  payCash: (token: string, id: string) => request<Activity>('POST', `/bookings/${id}/cash`, token),
  answerQuote: (token: string, id: string, answer: QuoteAnswer) =>
    request<Activity>('POST', `/bookings/${id}/quote`, token, answer),
  review: (token: string, id: string, rating: number, review: string) =>
    request<Activity>('POST', `/bookings/${id}/review`, token, { rating, review }),
  sendRequest: (token: string, topic: Topic, text: string, bookingId?: string) =>
    request<Activity>('POST', '/requests', token, { topic, text, bookingId }),
};
