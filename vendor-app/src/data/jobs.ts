import type { Category } from './catalog';
import type { PriceLine } from './format';

/** The same kinds and steps as the customer app and the server. */
export type JobKind = 'service' | 'amc' | 'b2b' | 'order' | 'rental' | 'drone';
export type Job = {
  id: string;
  kind: JobKind;
  title: string;
  when: string;
  /** Null until the vendor accepts; `address` is only the area until then. */
  customer: string | null;
  mobile: string | null;
  address: string;
  payment: string | null;
  details: [label: string, value: string][];
  bill: PriceLine[];
  /** With the deposit. */
  total: number;
  deposit: number;
  /** Index into STEPS[kind]; 0 is a request that waits for an answer. */
  step: number;
  cancelled: boolean;
  createdAt: number;
  /** Cash that the customer pays to the vendor at the end, without a deposit. */
  toCollect: number;
  /** The customer has a code that finishes the job. */
  needsCode: boolean;
  photos: string[];
  visits: { at: number; text: string }[];
  visitsTotal: number | null;
  quote: { status: 'sent' | 'change' | 'approved'; note: string; message?: string } | null;
  /** Once it is finished. */
  earned: { commission: number; net: number } | null;
  /** What the vendor will get, before it is finished. */
  share: number | null;
  /** The office pays for the coupon in the bill. */
  couponByOffice: number;
};

export const STEPS: Record<JobKind, string[]> = {
  service: ['Request sent', 'Vendor accepted', 'On the way', 'Work started', 'Completed'],
  amc: ['Plan booked', 'Gardener assigned', 'Visits running', 'Plan completed'],
  order: ['Order placed', 'Packed', 'Shipped', 'Out for delivery', 'Delivered'],
  rental: ['Request sent', 'Owner accepted', 'Machine delivered', 'Returned', 'Deposit refunded'],
  drone: ['Request sent', 'Operator assigned', 'Farm visit', 'Spraying', 'Completed'],
  b2b: ['Enquiry sent', 'Site visit', 'Quotation shared', 'Approved', 'Project completed'],
};
/** The button that moves a job on from each step. '' means a form or the customer does it. */
export const ACTIONS: Record<JobKind, string[]> = {
  service: ['Accept', 'Start travel', 'Start work', ''],
  amc: ['Accept', 'Start visits', ''],
  order: ['Accept and pack', 'Mark as shipped', 'Out for delivery', ''],
  rental: ['Accept', 'Machine delivered', '', 'Deposit is settled'],
  drone: ['Accept', 'Start farm visit', 'Start spraying', ''],
  b2b: ['Accept site visit', '', '', 'Project completed'],
};
export const KIND: Record<JobKind, { label: string; category: Category }> = {
  service: { label: 'Service', category: 'service' },
  amc: { label: 'AMC plan', category: 'service' },
  b2b: { label: 'Business', category: 'service' },
  order: { label: 'Order', category: 'order' },
  rental: { label: 'Rental', category: 'rental' },
  drone: { label: 'Drone', category: 'drone' },
};
/** The server knows the same ones. */
export const REJECT_REASONS = ['Busy at that time', 'Too far away', 'Not available', 'Price is too low'];

export const isDone = (j: Job) => !j.cancelled && j.step >= STEPS[j.kind].length - 1;
export const isNew = (j: Job) => !j.cancelled && j.step === 0;
export const isActive = (j: Job) => !j.cancelled && j.step > 0 && !isDone(j);
export const statusText = (j: Job) =>
  j.cancelled ? 'Cancelled' : isNew(j) ? 'New request' : STEPS[j.kind][j.step];
/** One step before the end of these only a code or a form finishes the job. */
export const atCode = (j: Job) => j.step === 3 && (j.kind === 'service' || j.kind === 'order' || j.kind === 'drone');
