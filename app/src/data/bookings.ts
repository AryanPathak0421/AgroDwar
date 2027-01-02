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
  /** The vendor gets it once it is paid online. */
  awaitingPayment?: boolean;
  details: Fact[];
  bill: PriceLine[];
  /** Index into STEPS[kind]. */
  step: number;
  cancelled?: boolean;
  /** Who cancelled it, and why. */
  cancelReason?: string;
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
  /** Rupees that the team has received and given back. */
  paid: number;
  refunded: number;
};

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
export const statusText = (b: Booking) => 
  b.cancelled ? 'Cancelled' : b.awaitingPayment ? 'Waiting for payment' : STEPS[b.kind][b.step];
export const waitsForAnswer = (b: Booking) =>
  isActive(b) && b.kind === 'b2b' && b.step === QUOTED && b.quote?.status === 'sent';

/* ---------- Requests to the team ---------- */

export type Topic = 'question' | 'problem' | 'return' | 'extend';
export type TeamRequest = {
  id: number;
  topic: Topic;
  bookingId?: string;
  text: string;
  /** The team's answer. */
  reply?: string;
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

/** The deposit of a finished rental: the customer has it back. */
export const depositBack = (b: Booking) =>
  b.kind === 'rental' && isDone(b)
    ? b.bill.reduce((sum, l) => sum + (l.label === 'Refundable deposit' ? l.amount : 0), 0)
    : 0;
/** Rupees that can be paid now; a quotation is paid after it is approved. */
export const dueOf = (b: Booking) =>
  b.cancelled || (b.kind === 'b2b' && b.step <= QUOTED) ? 0 : Math.max(0, totalOf(b) - depositBack(b) - b.paid);
