export const rupees = (n: number) => `₹${n.toLocaleString('en-IN')}`;

export type PriceLine = { label: string; amount: number };

export const sumOf = (lines: PriceLine[]) => lines.reduce((t, l) => t + l.amount, 0);

export type Coupon = {
  code: string;
  text: string;
  min: number;
  percent?: number;
  flat?: number;
  max?: number;
};

const welcome: Coupon = {
  code: 'WELCOME50',
  text: '₹50 off, one time, on ₹299 or more',
  min: 299,
  flat: 50,
};

export const coupons: Record<'garden' | 'farm' | 'shop', Coupon[]> = {
  garden: [
    welcome,
    {
      code: 'GARDEN15',
      text: '15% off garden work, up to ₹300, on ₹499 or more',
      min: 499,
      percent: 15,
      max: 300,
    },
  ],
  farm: [
    welcome,
    {
      code: 'FARM5',
      text: '5% off machines and drone, up to ₹500, on ₹1,000 or more',
      min: 1000,
      percent: 5,
      max: 500,
    },
  ],
  shop: [
    welcome,
    {
      code: 'GREEN10',
      text: '10% off plants, seeds and tools, up to ₹150, on ₹299 or more',
      min: 299,
      percent: 10,
      max: 150,
    },
  ],
};

export function discountFor(coupon: Coupon | null, amount: number) {
  if (!coupon || amount < coupon.min) {
    return 0;
  }
  if (coupon.flat) {
    return coupon.flat;
  }
  const raw = Math.round((amount * (coupon.percent ?? 0)) / 100);
  return Math.min(raw, coupon.max ?? raw);
}

export const FREE_DELIVERY_FROM = 499;
export const deliveryFor = (items: number) =>
  items === 0 || items >= FREE_DELIVERY_FROM ? 0 : 49;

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
