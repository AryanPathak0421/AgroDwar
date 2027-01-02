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
  /** In the last 30 days. Null: this admin does not work with money. */
  received: number | null;
  refunded: number | null;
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
  /** What commission is taken of. `commission` is null for bookings of the office itself. */
  lines: { id: number; name: string; category: string; quantity: number; amount: number; rate: number; commission: number | null }[];
  split: { price: number; vendor: number; platform: number } | null;
  settledAt: string | null;
  discount: number;
  commission: number;
  specialRate: number | null;
  /** Through Razorpay. */
  refunds: { id: number; amount: number; status: 'started' | 'pending' | 'done' | 'failed'; reason: string; problem: string | null; by: string; createdAt: string }[];
  refundable: number;
  events: { id: number; text: string; own: boolean; office: boolean; at: string }[];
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
  jobs: number; earned: number; paid: number;
  /** What the office owes the vendor; and, apart from it, the commission of cash jobs the vendor owes. */
  wallet: number; owed: number;
  /** Of finished jobs that customers have not paid. */
  waiting: number;
  requested: number;
  /** In the wallet and not asked for. */
  free: number;
  /** Owes more than is allowed, so no payout can be asked for. */
  blocked: boolean;
};
export type VendorStatus = 'review' | 'approved' | 'suspended' | 'rejected' | 'registering';
type VendorShort = { id: string; name: string; mobile: string; city: string };
export type VendorRow = VendorShort & {
  ownerName: string; kinds: string[]; specialRate: number | null; online: boolean; status: VendorStatus;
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
  /** Left out for admins who do not work with money. */
  holder?: string; account?: string; ifsc?: string; upi?: string; qr?: string; payMobile?: string; gst: string; note: string; rejected: string | null; updatedAt: string;
  papers: { id: string; title: string; file: string }[];
  missing: string[];
  items: VendorItem[];
  money: VendorMoney | null;
  bookings: { number: number; id: string; title: string; status: string; total: number; createdAt: string }[];
};
export type Withdrawal = {
  id: number; amount: number; status: 'pending' | 'approved' | 'paid' | 'rejected'; reason: string | null; holder: string;
  account: string; ifsc: string; mobile: string; upi: string; qr: string;
  /** Goes somewhere else than the payout before. */
  changed: boolean; createdAt: string; decidedAt: string | null; vendor: VendorShort; payment: Payment | null;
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
  maxOwed: number;
};
export type Area =
  | 'bookings.see' | 'bookings' | 'customers' | 'requests' | 'broadcasts' | 'catalog' | 'vendors.see' | 'vendors' | 'money'
  | 'settings' | 'admins';
export type Role = 'super' | 'finance' | 'catalog' | 'support';
export type Me = { email: string; role: Role; areas: Area[] };
export type Category = {
  id: number; kind: BookingKind; name: string; commission: number; active: boolean;
  /** In the app now; null: this kind has one category for everything. */
  items: number | null;
  changes: { id: number; from: number; to: number; by: string; at: string }[];
};
type Sums = { bank: number; held: number; wallet: number; owed: number; income: number };
export type EntryType = 'received' | 'refund' | 'sale' | 'payout' | 'payin' | 'offset' | 'subscription';
export type Entry = Sums & {
  id: number; type: EntryType; text: string; vendor: Short | null; bookingId: string | null; by: string; at: string;
};
export type Ledger = Page<Entry> & { shown: Sums; balance: Sums; matches: boolean };
export type FinanceReport = {
  bookings: number; sales: number; commission: number; coupons: number; share: number; own: number; income: number;
  received: number; refunded: number; paidOut: number; payins: number; subscriptions: number;
  methods: { method: string; count: number; amount: number }[];
  categories: { kind: BookingKind; name: string; bookings: number; sales: number; commission: number; own: number }[];
  vendors: { id: string; name: string; bookings: number; sales: number; commission: number; share: number }[];
  now: {
    wallets: number; owed: number; withdrawals: { count: number; amount: number };
    owing: { id: string; name: string; owed: number; wallet: number; blocked: boolean }[];
  };
};
export type Admin = { id: string; email: string; role: Role; active: boolean; createdAt: string };
export type Team = { admins: Admin[]; roles: { role: Role; areas: Area[] }[] };
export type Act = { id: number; by: string; role: string; action: string; target: string; body: Record<string, unknown>; at: string };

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
  me: () => request<Me>('GET', '/me'),
  logIn: (email: string, password: string) =>
    request<Me>('POST', '/login', { email, password }),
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
  /** Null: the percents of the categories. */
  setCommission: (id: string, specialRate: number | null) =>
    request<Vendor>('PUT', `/vendors/${id}/commission`, { specialRate }),
  offset: (id: string, amount: number) => request<unknown>('POST', `/vendors/${id}/offset`, { amount }),
  refund: (number: number, amount: number, reason: string) =>
    request<Booking>('POST', `/bookings/${number}/refund`, { amount, reason }),
  categories: () => request<Category[]>('GET', '/categories'),
  addCategory: (body: object) => request<Category[]>('POST', '/categories', body),
  changeCategory: (id: number, body: object) => request<Category[]>('PUT', `/categories/${id}`, body),
  ledger: (filter: Record<string, string>, page: number) => request<Ledger>('GET', '/ledger' + ask({ ...filter, page })),
  financeReport: (from: string, to: string) => request<FinanceReport>('GET', '/finance-report' + ask({ from, to })),
  team: () => request<Team>('GET', '/team'),
  addAdmin: (body: object) => request<Team>('POST', '/team', body),
  changeAdmin: (id: string, body: object) => request<Team>('PUT', `/team/${id}`, body),
  audit: (q: string, page: number) => request<Page<Act>>('GET', '/audit' + ask({ q, page })),
  approveWithdrawal: (id: number) => request<unknown>('POST', `/withdrawals/${id}/approve`),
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
