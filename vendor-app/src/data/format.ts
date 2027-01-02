export const rupees = (n: number) =>
  `${n < 0 ? '-' : ''}₹${Math.abs(n).toLocaleString('en-IN')}`;

export type PriceLine = { label: string; amount: number };
export const sumOf = (lines: PriceLine[]) => lines.reduce((t, l) => t + l.amount, 0);

export const DAYS = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];
const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

/** Such as "Thu, 31 Dec". */
export const dateLabel = (at: number) => {
  const d = new Date(at);
  return `${DAYS[(d.getDay() + 6) % 7]}, ${d.getDate()} ${MONTHS[d.getMonth()]}`;
};
export const digits = (v: string) => v.replace(/\D/g, '');
