import { KINDS, STEPS } from '../bookings/rules.js';
import { splitOf } from '../finance/split.js';
import type { Prisma } from '../generated/prisma/client.js';
export { lockVendor, totalOf } from '../finance/ledger.js';

type Db = Prisma.TransactionClient;

/** Not cancelled and at the last step. */
export const done: Prisma.BookingWhereInput = {
  cancelled: false,
  OR: KINDS.map(kind => ({ kind, step: STEPS[kind].length - 1 })),
};
/** Of a finished booking: what the vendor gets and the office keeps, less after a refund. */
export function shared(b: Parameters<typeof splitOf>[0] & {
  settledAt: Date | null; vendorAmount: number; platformAmount: number; lines: { amount: number; rate: number; commission: number | null }[];
}) {
  if (!b.settledAt) {
    const split = splitOf(b, b.lines);
    return { ...split, commission: split.platform + b.discount };
  }
  return {
    price: b.vendorAmount + b.platformAmount,
    vendor: b.vendorAmount,
    platform: b.platformAmount,
    /** Before the office pays for the coupon. */
    commission: b.lines.length ? b.lines.reduce((sum, l) => sum + (l.commission ?? 0), 0) : b.platformAmount,
  };
}
/** Asked for, and not yet paid or refused. */
export const OPEN = ['pending', 'approved'];

/**
 * By vendor, from the ledger. `wallet` is what the office owes the vendor; `owed` is commission of
 * cash jobs that the vendor owes, kept apart. `waiting`: of jobs the customer has not paid.
 * `available`: what the vendor can ask for now; nothing while more is owed than is allowed.
 */
export async function vendorMoney(db: Db, id?: string) {
  const [vendors, settings, sums] = await Promise.all([
    db.vendor.findMany({
      where: id ? { id } : { OR: [{ bookings: { some: done } }, { ledger: { some: { type: { not: 'subscription' } } } }] },
      orderBy: { name: 'asc' },
      select: {
        id: true,
        name: true,
        bookings: {
          where: done,
          select: {
            total: true, deposit: true, discount: true, commission: true, specialRate: true, settledAt: true,
            vendorAmount: true, platformAmount: true, lines: { select: { amount: true, rate: true, commission: true } },
          },
        },
        withdrawals: { where: { status: { in: OPEN } }, select: { amount: true } },
      },
    }),
    db.settings.findUniqueOrThrow({ where: { id: 1 } }),
    db.ledgerEntry.groupBy({
      by: ['vendorId', 'type'], where: { vendorId: id ?? { not: null } }, _sum: { wallet: true, owed: true, bank: true },
    }),
  ]);
  return vendors.map(v => {
    const mine = sums.filter(s => s.vendorId === v.id);
    const sum = (key: 'wallet' | 'owed' | 'bank', type?: string) =>
      mine.reduce((n, s) => n + (!type || s.type === type ? s._sum[key] ?? 0 : 0), 0);
    const part = (list: typeof v.bookings) => list.reduce((n, b) => n + shared(b).vendor, 0);
    const earned = part(v.bookings.filter(b => b.settledAt));
    const wallet = sum('wallet');
    const owed = sum('owed');
    const requested = v.withdrawals.reduce((n, w) => n + w.amount, 0);
    const blocked = owed > settings.maxOwed;
    return {
      id: v.id, name: v.name, jobs: v.bookings.length, earned, wallet, owed, requested, blocked,
      paid: 0 - sum('bank', 'payout'),
      waiting: part(v.bookings.filter(b => !b.settledAt)),
      free: Math.max(0, wallet - requested),
      available: blocked ? 0 : Math.max(0, wallet - requested),
    };
  });
}
