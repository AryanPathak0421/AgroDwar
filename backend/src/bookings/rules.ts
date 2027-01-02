/** The same steps as in the app (src/data/bookings.ts). */
export const STEPS = {
  service: ['Request sent', 'Vendor accepted', 'On the way', 'Work started', 'Completed'],
  amc: ['Plan booked', 'Gardener assigned', 'Visits running', 'Plan completed'],
  order: ['Order placed', 'Packed', 'Shipped', 'Out for delivery', 'Delivered'],
  rental: ['Request sent', 'Owner accepted', 'Machine delivered', 'Returned', 'Deposit refunded'],
  drone: ['Request sent', 'Operator assigned', 'Farm visit', 'Spraying', 'Completed'],
  b2b: ['Enquiry sent', 'Site visit', 'Quotation shared', 'Approved', 'Project completed'],
} as const;
export type Kind = keyof typeof STEPS;
export const KINDS = Object.keys(STEPS) as Kind[];
/** What a vendor can be approved for; plans and projects go to service vendors. */
export const VENDOR_KINDS = ['service', 'order', 'rental', 'drone'] as const;
export const vendorKind = (kind: string) => (kind === 'amc' || kind === 'b2b' ? 'service' : kind);

export const METHODS = ['UPI', 'Card', 'Net banking', 'Cash'] as const;
export const TOPICS = ['question', 'problem', 'return', 'extend'] as const;
/** More rent, so commission is taken of it. The others only make good what the vendor lost. */
export const MORE_RENT: readonly string[] = ['Extra time', 'Late return'];
/** Why a rental costs more than was agreed. */
export const CHARGES = ['Extra time', 'Late return', 'Damage', 'Fuel', 'Cleaning', 'Other'] as const;
export const DEPOSIT = 'Refundable deposit';
export const QUOTED = 2;
export const VISITS_RUNNING = 2;
/** At this step the customer gets a code that the vendor needs to finish. */
export const CODE_AT = 3;
export const CODED: readonly string[] = ['service', 'order', 'drone'];
/** From this step on a customer can no longer cancel. */
export const TOO_LATE = 2;

export type Line = { label: string; amount: number };
export type Quote = {
  version: number;
  status: 'sent' | 'change' | 'approved';
  bill: Line[];
  note: string;
  message?: string;
};
type State = { kind: string; step: number; cancelled: boolean; awaitingPayment?: boolean };
export const stepsOf = (kind: string) => STEPS[kind as Kind];
export const isDone = (b: State) => !b.cancelled && b.step >= stepsOf(b.kind).length - 1;
export const isOpen = (b: State) => !b.cancelled && !isDone(b);
export const statusOf = (b: State) =>
  b.cancelled ? 'Cancelled' : b.awaitingPayment ? 'Waiting for payment' : stepsOf(b.kind)[b.step];
export const codeOf = (number: number) => `AD${number}`;
export const sumOf = (lines: Line[]) => lines.reduce((sum, line) => sum + line.amount, 0);

/** The day in India, such as "2027-01-31". */
export const today = (now = new Date()) =>
  new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Kolkata' }).format(now);

export function discountOf(
  c: { min: number; percent: number | null; flat: number | null; max: number | null },
  amount: number,
) {
  if (amount < c.min) {
    return 0;
  }
  const raw = c.flat ?? Math.round((amount * (c.percent ?? 0)) / 100);
  return Math.min(raw, c.max ?? raw, amount);
}
