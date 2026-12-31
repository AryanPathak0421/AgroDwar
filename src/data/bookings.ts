import { dateLabel, PriceLine, sumOf } from '../pricing';

export type BookingKind = 'service' | 'amc' | 'order' | 'rental' | 'drone' | 'b2b';
export type Fact = [label: string, value: string];
export type Visit = { at: number; text: string };
export type Quote = {
  version: number;
  status: 'sent' | 'change' | 'approved';
  bill: PriceLine[];
  note: string;
  message?: string;
};

export type Booking = {
  id: string;
  kind: BookingKind;
  title: string;
  when: string;
  address: string;
  /** The service, product or machine it is about; its photo stands for the booking. */
  itemId?: string;
  vendor?: string;
  payment?: string;
  details: Fact[];
  bill: PriceLine[];
  /** Index into STEPS[kind]. */
  step: number;
  cancelled?: boolean;
  createdAt: number;
  history: { at: number; text: string }[];
  /** Where "Book again" leads. Orders refill the cart from `items`. */
  again?: { route: string; params?: object };
  items?: Record<string, number>;
  visits?: Visit[];
  visitsTotal?: number;
  quote?: Quote;
  rating?: number;
  review?: string;
};
export type BookingDraft = Omit<Booking, 'id' | 'step' | 'createdAt' | 'history' | 'cancelled'>;

export const STEPS: Record<BookingKind, string[]> = {
  service: ['Request sent', 'Vendor accepted', 'On the way', 'Work started', 'Completed'],
  amc: ['Plan booked', 'Gardener assigned', 'Visits running', 'Plan completed'],
  order: ['Order placed', 'Packed', 'Shipped', 'Out for delivery', 'Delivered'],
  rental: ['Request sent', 'Owner accepted', 'Machine delivered', 'Returned', 'Deposit refunded'],
  drone: ['Request sent', 'Operator assigned', 'Farm visit', 'Spraying', 'Completed'],
  b2b: ['Enquiry sent', 'Site visit', 'Quotation shared', 'Approved', 'Project completed'],
};
export const KIND_LABEL: Record<BookingKind, string> = {
  service: 'Service',
  amc: 'AMC plan',
  order: 'Order',
  rental: 'Rental',
  drone: 'Drone',
  b2b: 'Business',
};
/** The step at which someone is travelling to the customer. */
export const TRAVEL_STEP: Partial<Record<BookingKind, number>> = { service: 2, drone: 2, order: 3 };
export const QUOTED = 2;
export const VISITS_RUNNING = 2;

export const totalOf = (b: Booking) => sumOf(b.bill);
export const isDone = (b: Booking) => !b.cancelled && b.step >= STEPS[b.kind].length - 1;
export const isActive = (b: Booking) => !b.cancelled && !isDone(b);
export const canCancel = (b: Booking) => !b.cancelled && b.step < 2;
export const statusText = (b: Booking) => (b.cancelled ? 'Cancelled' : STEPS[b.kind][b.step]);
export const waitsForAnswer = (b: Booking) =>
  isActive(b) && b.kind === 'b2b' && b.step === QUOTED && b.quote?.status === 'sent';

export const newId = (list: Booking[]) =>
  `AD${list.reduce((max, b) => Math.max(max, Number(b.id.slice(2))), 1000) + 1}`;

export const createBooking = (draft: BookingDraft, id: string, now = Date.now()): Booking => ({
  ...draft,
  id,
  step: 0,
  createdAt: now,
  history: [],
});

const moveTo = (b: Booking, step: number, now: number): Booking => ({
  ...b,
  step,
  history: [...b.history, { at: now, text: STEPS[b.kind][step] }],
});

const sampleQuote: PriceLine[] = [
  { label: 'Site work and soil', amount: 18000 },
  { label: 'Plants and pots', amount: 42000 },
  { label: 'Planting and labour', amount: 15000 },
];
/** A new version after "Ask for a change" comes back 10% lower (sample only). */
const withQuote = (b: Booking): Booking => {
  const bill = b.quote
    ? b.quote.bill.map(l => ({ ...l, amount: Math.round(l.amount * 0.9) }))
    : sampleQuote;
  return {
    ...b,
    bill,
    quote: {
      version: (b.quote?.version ?? 0) + 1,
      status: 'sent',
      bill,
      note: 'Work takes 6 days. Plants are replaced free for 30 days.',
    },
  };
};

/** What the vendor's app would do next. */
export function advance(b: Booking, now = Date.now()): Booking {
  if (!isActive(b) || waitsForAnswer(b)) {
    return b;
  }
  if (b.kind === 'b2b' && b.step === QUOTED - 1) {
    return withQuote(moveTo(b, QUOTED, now));
  }
  if (b.kind === 'b2b' && b.step === QUOTED && b.quote?.status === 'change') {
    return { ...withQuote(b), history: [...b.history, { at: now, text: 'New quotation' }] };
  }
  return moveTo(b, b.step + 1, now);
}

export const cancelBooking = (b: Booking): Booking =>
  canCancel(b) ? { ...b, cancelled: true } : b;

export type QuoteAnswer =
  | { type: 'approve'; payment: string }
  | { type: 'change'; message: string }
  | { type: 'decline' };

export function answerQuote(b: Booking, answer: QuoteAnswer, now = Date.now()): Booking {
  if (!b.quote || !isActive(b) || b.step !== QUOTED) {
    return b;
  }
  if (answer.type === 'decline') {
    return { ...b, cancelled: true };
  }
  if (!waitsForAnswer(b)) {
    return b;
  }
  if (answer.type === 'change') {
    return { ...b, quote: { ...b.quote, status: 'change', message: answer.message } };
  }
  return {
    ...moveTo(b, QUOTED + 1, now),
    payment: answer.payment,
    quote: { ...b.quote, status: 'approved' },
  };
}

const visitReports = [
  'Watered, pruned the hedge and cleaned the beds.',
  'Added fertilizer and checked for pests. All plants are healthy.',
  'Cut the lawn and changed two dry plants.',
  'Cleaned the pots and turned the soil.',
];
export function addSampleVisit(b: Booking, now = Date.now()): Booking {
  const visits = b.visits ?? [];
  if (!isActive(b) || b.step !== VISITS_RUNNING || visits.length >= (b.visitsTotal ?? 0)) {
    return b;
  }
  const text = visitReports[visits.length % visitReports.length];
  return {
    ...b,
    visits: [...visits, { at: now, text }],
    history: [...b.history, { at: now, text: `Visit report: ${text}` }],
  };
}

/* ---------- Requests to the team ---------- */

export type Topic = 'question' | 'problem' | 'return' | 'extend';
export type TeamRequest = {
  id: number;
  topic: Topic;
  bookingId?: string;
  text: string;
  createdAt: number;
};
export const TOPICS: Record<Topic, { title: string; hint: string; after: string }> = {
  question: { title: 'Question', hint: 'Write your question', after: 'The team will reply in Help and support.' },
  problem: { title: 'Report a problem', hint: 'What went wrong?', after: 'The team will reply in Help and support.' },
  return: {
    title: 'Return or exchange',
    hint: 'Which item, and what is wrong with it?',
    after: 'The team will check your request and tell you about pickup and refund.',
  },
  extend: {
    title: 'Keep the machine longer',
    hint: 'For example, 2 more days',
    after: 'The team will check with the owner and tell you the extra rent. Nothing is charged before that.',
  },
};

export const requestLine = (r: TeamRequest) =>
  [r.bookingId, dateLabel(new Date(r.createdAt))].filter(Boolean).join(', ');
