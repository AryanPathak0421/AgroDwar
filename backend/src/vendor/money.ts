import { KINDS, STEPS } from '../bookings/rules.js';
import type { Prisma } from '../generated/prisma/client.js';

type Db = Prisma.TransactionClient;

/** Not cancelled and at the last step. */
export const done: Prisma.BookingWhereInput = {
  cancelled: false,
  OR: KINDS.map(kind => ({ kind, step: STEPS[kind].length - 1 })),
};
/** What the vendor gets of a finished booking: without the deposit and the commission. */
export const share = (b: { total: number; deposit: number; commission: number }) =>
  Math.round(((b.total - b.deposit) * (100 - b.commission)) / 100);
export const totalOf = (list: { kind: string; amount: number }[], kind: string) =>
  list.reduce((sum, p) => sum + (p.kind === kind ? p.amount : 0), 0);

/**
 * By vendor. `due`: still to pay, below zero when the vendor owes commission of cash jobs.
 * `available`: what the vendor can ask for now, without jobs that the customer has not paid
 * and without what was asked for already.
 */
export async function vendorMoney(db: Db, id?: string) {
  const vendors = await db.vendor.findMany({
    where: id ? { id } : { OR: [{ bookings: { some: done } }, { payments: { some: { kind: { not: 'subscription' } } } }] },
    orderBy: { name: 'asc' },
    select: {
      id: true,
      name: true,
      bookings: {
        where: done,
        select: { total: true, deposit: true, commission: true, payments: { select: { kind: true, amount: true } } },
      },
      payments: { select: { kind: true, amount: true } },
      withdrawals: { where: { status: 'pending' }, select: { amount: true } },
    },
  });
  return vendors.map(v => {
    const unpaid = (b: (typeof v.bookings)[number]) =>
      totalOf(b.payments, 'received') - totalOf(b.payments, 'refund') < b.total - b.deposit;
    const sum = (list: typeof v.bookings) => list.reduce((n, b) => n + share(b), 0);
    const earned = sum(v.bookings);
    const waiting = sum(v.bookings.filter(unpaid));
    const paid = totalOf(v.payments, 'payout');
    const cash = totalOf(v.payments, 'received');
    const due = earned - paid - cash + totalOf(v.payments, 'payin');
    const requested = v.withdrawals.reduce((n, w) => n + w.amount, 0);
    return {
      id: v.id, name: v.name, jobs: v.bookings.length, earned, paid, cash, due, waiting, requested,
      available: Math.max(0, due - waiting - requested),
    };
  });
}
/** One change at a time to the money of a vendor. */
export const lockVendor = (tx: Db, id: string) => tx.$queryRaw`SELECT 1 FROM "Vendor" WHERE id = ${id} FOR UPDATE`;
