/** How the price of a booking is shared. Whole rupees. */
export type Part = { amount: number; rate: number };
type Priced = { total: number; deposit: number; discount: number; commission: number; specialRate: number | null };

const percent = (amount: number, rate: number) => Math.round((amount * rate) / 100);

/**
 * Commission is taken of the items, each at the percent of its category or at the one agreed
 * with the vendor. Delivery, deposit and damage are not items, so the vendor gets them whole.
 * A coupon is paid by the office. A booking of before there were categories has no lines:
 * it keeps its one percent of everything.
 */
export function splitOf(b: Priced, lines: Part[]) {
  const price = b.total - b.deposit;
  if (!lines.length) {
    const vendor = Math.round((price * (100 - b.commission)) / 100);
    return { price, vendor, platform: price - vendor, commissions: [] };
  }
  const commissions = lines.map(l => percent(l.amount, b.specialRate ?? l.rate));
  const vendor = price + b.discount - commissions.reduce((sum, n) => sum + n, 0);
  return { price, vendor, platform: price - vendor, commissions };
}

/** The one percent that is shown for a booking: of several lines, what they come to together. */
export function percentOf(specialRate: number | null, lines: Part[], fallback: number) {
  if (specialRate !== null) {
    return specialRate;
  }
  const amount = lines.reduce((sum, l) => sum + l.amount, 0);
  return amount
    ? Math.round(lines.reduce((sum, l) => sum + l.amount * l.rate, 0) / amount)
    : lines[0]?.rate ?? fallback;
}

/** An amount that belongs to `whole`, when only `part` of that is left. */
export const scaled = (amount: number, part: number, whole: number) =>
  whole ? Math.round((amount * part) / whole) : amount;
