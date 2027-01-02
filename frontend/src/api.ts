export type Kind =
  | 'products' | 'services' | 'machines' | 'plans' | 'sprays' | 'coupons' | 'vendors' | 'banners'
  | 'faqs' | 'vendorplans';
/** One row of a list; which fields it has depends on the kind, see fields.ts. */
export type Item = {
  id: string;
  name: string;
  group?: string;
  photo?: string | null;
  active: boolean;
  updatedAt: string;
  [field: string]: unknown;
};
type Person = { name: string | null; mobile: string };
type Short = { id: string; name: string };
type Shown = { shown: number; hidden: number };
export type BookingKind = 'service' | 'amc' | 'order' | 'rental' | 'drone' | 'b2b';
export type Dashboard = {
  customers: number;
  newCustomers: number;
  products: Shown;
  services: Shown;
  machines: Shown;
  soldOut: Short[];
  booked: Short[];
  bookings: Record<BookingKind, { open: number; fresh: number }>;
  /** Requests without a reply. */
  waiting: number;
  /** Vendors, offers of vendors and payouts that wait for an answer. */
  vendors: number;
  /** Vendors with a running subscription; `ending` within 7 days. */
  subscriptions: { active: number; ending: number };
  vendorItems: number;
  payouts: number;
  /** In the last 30 days. */
  received: number;
  refunded: number;
};
export type Trends = {
  days: { day: string; bookings: number; received: number; refunded: number }[];
  states: { done: number; open: number; new: number; cancelled: number };
  kinds: { kind: BookingKind; count: number }[];
  top: { name: string; count: number }[];
  groups: { name: string; count: number }[];
};
export type Page<T> = { total: number; rows: T[] };
export type Customer = {
  id: string;
  name: string | null;
  mobile: string;
  kind: string;
  createdAt: string;
  defaultAddressId: string | null;
  bookings: number;
  addresses: { id: string; kind: string; line: string; city: string; pin: string }[];
};
export type BookingRow = {
  number: number;
  id: string;
  kind: BookingKind;
  title: string;
  when: string;
  customer: Person;
  vendor: string | null;
  status: string;
  state: 'new' | 'open' | 'done' | 'cancelled';
  total: number;
  paid: number;
  createdAt: string;
};
type Line = { label: string; amount: number };
export type Payment = {
  id: number; kind: 'received' | 'refund' | 'payout' | 'payin' | 'subscription'; amount: number; method: string; note: string;
  by: string; at: string;
};
export type Booking = {
  number: number;
  id: string;
  kind: BookingKind;
  title: string;
  when: string;
  address: string;
  user: Person & { kind: string };
  details: [string, string][];
  bill: Line[];
  total: number;
  deposit: number;
  payment: string | null;
  step: number;
  steps: string[];
  status: string;
  cancelled: boolean;
  open: boolean;
  /** Name of the next step; null when there is none for the admin. */
  next: string | null;
  canQuote: boolean;
  canVisit: boolean;
  canCharge: boolean;
  vendorId: string | null;
  vendorName: string | null;
  vendors: { id: string; name: string; city: string; mobile: string }[];
  visitsTotal: number | null;
  visits: { id: number; text: string; at: string }[];
  quote: { version: number; status: string; bill: Line[]; note: string; message?: string } | null;
  rating: number | null;
  review: string | null;
  events: { id: number; text: string; own: boolean; at: string }[];
  payments: Payment[];
  received: number;
  refunded: number;
  requests: { id: number; text: string; reply: string | null; topic: string }[];
  createdAt: string;
};
/** What a machine is doing and has earned, without deposits. */
export type MachineUse = Record<string, {
  rentals: number; waiting: number; earned: number;
  now: { number: number; id: string; customer: string | null } | null;
}>;
export type VendorMoney = Short & {
  jobs: number; earned: number; paid: number; cash: number;
  /** Below zero: the vendor owes commission of cash bookings. */
  due: number;
  /** Of `due`: not paid by customers yet. */
  waiting: number;
  requested: number;
};
export type VendorStatus = 'review' | 'approved' | 'suspended' | 'rejected' | 'registering';
type VendorShort = { id: string; name: string; mobile: string; city: string };
export type VendorRow = VendorShort & {
  ownerName: string; kinds: string[]; commission: number; online: boolean; status: VendorStatus;
  /** Approved, and has sent other papers or wants to take more. */
  asksAgain: boolean;
  items: number; bookings: number; submittedAt: string | null;
};
export type VendorItem = {
  id: string; kind: 'service' | 'order' | 'rental' | 'drone'; name: string; status: 'pending' | 'approved' | 'rejected';
  reason: string | null; requestedAt: string; updatedAt: string; stock: number | null;
  /** As sent by the vendor, and as approved last. */
  data: Record<string, unknown>;
  live: Record<string, unknown> | null;
  /** The admin's own price, for a service or spraying. */
  base: { price: number; unit: string } | null;
};
export type Vendor = Omit<VendorRow, 'items' | 'bookings'> & {
  askedKinds: string[]; address: string; pin: string; radius: number; days: string[]; opens: string; closes: string;
  holder: string; account: string; ifsc: string; gst: string; note: string; rejected: string | null; updatedAt: string;
  papers: { id: string; title: string; file: string }[];
  missing: string[];
  items: VendorItem[];
  money: VendorMoney | undefined;
  bookings: { number: number; id: string; title: string; status: string; total: number; createdAt: string }[];
};
export type Withdrawal = {
  id: number; amount: number; status: 'pending' | 'paid' | 'rejected'; reason: string | null; holder: string;
  account: string; ifsc: string; createdAt: string; decidedAt: string | null; vendor: VendorShort; payment: Payment | null;
};
export type Money = Page<
  Payment & { bookingId: string | null; vendor: Short | null; booking: { title: string; user: Person } | null }
> & {
  received: number; refunded: number; paidOut: number; subscriptions: number; due: number; toReturn: number; vendors: VendorMoney[];
};
export type VendorPlan = { id: string; name: string; monthly: number; yearly: number; points: string[] };
/** One month or year of a vendor. Days are text such as 2027-01-31. */
export type Term = {
  id: number; plan: string; period: 'Monthly' | 'Yearly'; price: number; startsOn: string; endsOn: string;
  cancelledOn: string | null; reason: string | null; by: string; received: number; due: number;
  payments: { id: number; amount: number; method: string; note: string; at: string }[];
};
export type Subscriber = {
  id: string; name: string; mobile: string; city: string; active: boolean;
  state: 'active' | 'ending' | 'upcoming' | 'ended' | 'none';
  /** Last day of all terms. */
  until: string | null;
  due: number;
  /** First day of a renewal without a gap. */
  next: string;
  /** Newest first. */
  terms: Term[];
};
export type Subscriptions = { today: string; plans: VendorPlan[]; received: number; vendors: Subscriber[] };
export type Review = {
  number: number; id: string; title: string; vendorName: string | null; rating: number; review: string;
  reviewedAt: string; user: Person;
};
export type Reviews = Page<Review> & { stars: { n: number; count: number }[] };
export type Request = {
  id: number; topic: string; text: string; reply: string | null; repliedAt: string | null;
  createdAt: string; user: Person; bookingId: string | null; booking: { title: string; kind: BookingKind } | null;
};
export type Report = {
  received: number; refunded: number; paidOut: number; subscriptions: number;
  kinds: {
    kind: BookingKind; count: number; done: number; open: number; cancelled: number; value: number;
    commission: number;
  }[];
  top: { name: string; count: number }[];
  rows: {
    id: string; createdAt: string; kind: BookingKind; title: string; customer: string | null;
    mobile: string; vendor: string | null; status: string; total: number; deposit: number;
    received: number; refunded: number;
  }[];
};
export type Audience = 'customers' | 'vendors' | 'everyone';
export type Broadcast = {
  id: string; audience: Audience; name: string; text: string; active: boolean; sentBy: string | null; createdAt: string;
};
export type Settings = {
  deliveryFee: number; freeFrom: number; crops: string[]; vendorCommission: number; minWithdrawal: number;
};

export class ApiError extends Error {
  readonly status: number;
  constructor(status: number, message: string) {
    super(message);
    this.status = status;
  }
}

async function request<T>(method: string, path: string, body?: object | File): Promise<T> {
  const file = body instanceof File;
  let response: Response;
  let text: string;
  try {
    response = await fetch(`/v1/admin${path}`, {
      method,
      headers: body && { 'Content-Type': file ? body.type : 'application/json' },
      body: file ? body : body && JSON.stringify(body),
    });
    text = await response.text();
  } catch {
    throw new ApiError(0, 'Could not reach the server. Check that it is running.');
  }
  let data: any;
  try {
    data = text ? JSON.parse(text) : undefined;
  } catch {
    data = undefined;
  }
  if (!response.ok) {
    const known = response.status !== 500 && typeof data?.message === 'string';
    throw new ApiError(response.status, known ? data.message : 'Something went wrong. Try again.');
  }
  return data;
}

const ask = (values: Record<string, string | number>) =>
  `?${new URLSearchParams(Object.entries(values).map(([key, value]) => [key, String(value)]))}`;

export const api = {
  me: () => request<{ email: string }>('GET', '/me'),
  logIn: (email: string, password: string) =>
    request<{ email: string }>('POST', '/login', { email, password }),
  logOut: () => request<void>('POST', '/logout'),
  dashboard: () => request<Dashboard>('GET', '/dashboard'),
  trends: (days: number) => request<Trends>('GET', '/trends' + ask({ days })),
  customers: (q: string, page: number) => request<Page<Customer>>('GET', '/customers' + ask({ q, page })),
  list: (kind: Kind) => request<Item[]>('GET', `/lists/${kind}`),
  add: (kind: Kind, item: object) => request<Item>('POST', `/lists/${kind}`, item),
  change: (kind: Kind, id: string, item: object) =>
    request<Item>('PUT', `/lists/${kind}/${encodeURIComponent(id)}`, item),
  remove: (kind: Kind, id: string) => request<void>('DELETE', `/lists/${kind}/${encodeURIComponent(id)}`),
  bookings: (kinds: string, state: string, q: string, page: number) =>
    request<Page<BookingRow>>('GET', '/bookings' + ask({ kinds, state, q, page })),
  booking: (number: number) => request<Booking>('GET', `/bookings/${number}`),
  machineUse: () => request<MachineUse>('GET', '/machine-use'),
  /** `what`: step, vendor, charge, visit, quote, cancel or payment. */
  work: (number: number, what: string, body: object) =>
    request<Booking>('POST', `/bookings/${number}/${what}`, body),
  payments: (page: number) => request<Money>('GET', '/payments' + ask({ page })),
  payout: (body: object) => request<unknown>('POST', '/payouts', body),
  subscriptions: () => request<Subscriptions>('GET', '/subscriptions'),
  subscribe: (vendorId: string, body: object) =>
    request<Subscriptions>('POST', `/vendors/${encodeURIComponent(vendorId)}/subscription`, body),
  paySubscription: (id: number, body: object) => request<Subscriptions>('POST', `/subscriptions/${id}/payment`, body),
  stopSubscription: (id: number, reason: string) =>
    request<Subscriptions>('POST', `/subscriptions/${id}/cancel`, { reason }),
  payin: (vendorId: string, body: object) => request<unknown>('POST', `/vendors/${vendorId}/payin`, body),
  vendors: (state: string, q: string, page: number) =>
    request<Page<VendorRow> & { waiting: number }>('GET', '/vendors' + ask({ state, q, page })),
  vendor: (id: string) => request<Vendor>('GET', `/vendors/${id}`),
  decideVendor: (id: string, body: object) => request<Vendor>('POST', `/vendors/${id}/decision`, body),
  setCommission: (id: string, commission: number) =>
    request<Vendor>('PUT', `/vendors/${id}/commission`, { commission }),
  vendorItems: (state: string, page: number) =>
    request<Page<VendorItem & { vendor: VendorShort }>>('GET', '/vendor-items' + ask({ state, page })),
  decideItem: (id: string, body: object) => request<unknown>('POST', `/vendor-items/${id}/decision`, body),
  withdrawals: (state: string, page: number) =>
    request<Page<Withdrawal> & { waiting: { count: number; amount: number }; vendors: VendorMoney[] }>(
      'GET', '/withdrawals' + ask({ state, page }),
    ),
  decideWithdrawal: (id: number, body: object) => request<unknown>('POST', `/withdrawals/${id}/decision`, body),
  report: (from: string, to: string) => request<Report>('GET', '/report' + ask({ from, to })),
  reviews: (page: number) => request<Reviews>('GET', '/reviews' + ask({ page })),
  requests: (state: string, page: number) =>
    request<Page<Request>>('GET', '/requests' + ask({ state, page })),
  reply: (id: number, text: string) => request<unknown>('POST', `/requests/${id}/reply`, { text }),
  broadcasts: (page: number) =>
    request<Page<Broadcast> & { reach: { customers: number; vendors: number } }>('GET', '/broadcasts' + ask({ page })),
  broadcast: (body: { audience: Audience; name: string; text: string }) => request<Broadcast>('POST', '/broadcasts', body),
  showBroadcast: (id: string, active: boolean) => request<unknown>('PUT', `/broadcasts/${id}/active`, { active }),
  removeBroadcast: (id: string) => request<void>('DELETE', `/broadcasts/${id}`),
  settings: () => request<Settings>('GET', '/settings'),
  saveSettings: (body: object) => request<Settings>('PUT', '/settings', body),
  savePhoto: (file: File) => request<{ photo: string }>('POST', '/photos', file),
};
