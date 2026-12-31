import type { CatalogData } from './api';

export const rupees = (n: number) => `₹${n.toLocaleString('en-IN')}`;

export type PriceLine = { label: string; amount: number };

export const sumOf = (lines: PriceLine[]) => lines.reduce((t, l) => t + l.amount, 0);

export type Coupon = CatalogData['coupons'][number];

export function discountFor(coupon: Coupon | null, amount: number) {
  if (!coupon || amount < coupon.min) {
    return 0;
  }
  const raw = coupon.flat ?? Math.round((amount * (coupon.percent ?? 0)) / 100);
  return Math.min(raw, coupon.max ?? raw, amount);
}

export const deliveryFor = (items: number, { deliveryFee, freeFrom }: CatalogData['settings']) =>
  items === 0 || items >= freeFrom ? 0 : deliveryFee;

export const percentOff = (price: number, mrp: number) =>
  Math.round(((mrp - price) / mrp) * 100);

const DAYS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
const MONTHS = [
  'Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun',
  'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec',
];

/** Such as "Thu, 31 Dec". */
export const dateLabel = (d: Date) =>
  `${DAYS[d.getDay()]}, ${d.getDate()} ${MONTHS[d.getMonth()]}`;

/** The next `count` days, starting tomorrow, such as "Fri, 1 Jan". */
export function nextDays(count: number, from = new Date()) {
  return Array.from({ length: count }, (_, i) => {
    const d = new Date(from.getFullYear(), from.getMonth(), from.getDate() + i + 1);
    return dateLabel(d);
  });
}

export const timeSlots = [
  '8 - 10 am', '10 - 12 pm', '12 - 2 pm', '2 - 4 pm', '4 - 6 pm',
];
