import { isDone } from '../bookings/rules.js';
import type { Payment, Prisma } from '../generated/prisma/client.js';
import { scaled, splitOf } from './split.js';

type Tx = Prisma.TransactionClient;
type Entry = Omit<Prisma.LedgerEntryUncheckedCreateInput, 'id'>;
const ACCOUNTS = ['bank', 'held', 'wallet', 'owed', 'income'] as const;

/** One change at a time to the money of a vendor. A booking is always locked before its vendor. */
export const lockVendor = (tx: Tx, id: string) => tx.$queryRaw`SELECT 1 FROM "Vendor" WHERE id = ${id} FOR UPDATE`;
export const totalOf = (list: { kind: string; amount: number }[], kind: string) =>
  list.reduce((sum, p) => sum + (p.kind === kind ? p.amount : 0), 0);

/** What a vendor has in the wallet and owes, from all entries. */
export async function balanceOf(tx: Tx, vendorId: string) {
  const { _sum } = await tx.ledgerEntry.aggregate({ where: { vendorId }, _sum: { wallet: true, owed: true } });
  return { wallet: _sum.wallet ?? 0, owed: _sum.owed ?? 0 };
}

async function write(tx: Tx, entry: Entry) {
  if (ACCOUNTS.some(name => entry[name])) {
    await tx.ledgerEntry.create({ data: entry });
  }
}

/**
 * After a payment was written down: its entry. `until` is for writing down old ones, when what
 * came later does not count yet.
 */
export async function enter(tx: Tx, p: Payment, until?: Date) {
  const base = {
    key: `payment:${p.id}`, paymentId: p.id, vendorId: p.vendorId, bookingNumber: p.bookingNumber, by: p.by, at: p.at,
  };
  const how = `${p.method}${p.note ? `, ${p.note}` : ''}`;
  if (p.kind === 'received') {
    // Cash that a vendor took never reaches the office; the sale counts it.
    if (!p.vendorId) {
      await write(tx, { ...base, type: 'received', text: `From the customer by ${how}`, bank: p.amount, held: p.amount });
    }
    await settle(tx, p.bookingNumber!, p.by, until);
  } else if (p.kind === 'refund') {
    await refund(tx, p, base, how, until);
  } else if (p.kind === 'subscription') {
    await write(tx, { ...base, type: 'subscription', text: `Subscription by ${how}`, bank: p.amount, income: p.amount });
  } else {
    await lockVendor(tx, p.vendorId!);
    const { wallet, owed } = await balanceOf(tx, p.vendorId!);
    if (p.kind === 'payout') {
      // More than the wallet has is owed back.
      const taken = Math.min(p.amount, Math.max(0, wallet));
      await write(tx, {
        ...base, type: 'payout', text: `Paid to the vendor by ${how}`, bank: -p.amount, wallet: -taken, owed: p.amount - taken,
      });
    } else {
      const settled = Math.min(p.amount, Math.max(0, owed));
      await write(tx, {
        ...base, type: 'payin', text: `Commission from the vendor by ${how}`, bank: p.amount, owed: -settled, wallet: p.amount - settled,
      });
    }
  }
}

/** Shares out the money of a booking once it is finished and the customer has paid. */
export async function settle(tx: Tx, number: number, by: string, until?: Date) {
  const b = await tx.booking.findUniqueOrThrow({
    where: { number },
    include: { payments: { where: { at: { lte: until } } }, lines: { orderBy: { id: 'asc' } } },
  });
  if (b.settledAt || !isDone(b) || (until && (b.doneAt ?? b.createdAt) > until)) {
    return;
  }
  const split = splitOf(b, b.lines);
  const received = totalOf(b.payments, 'received');
  if (received < split.price) {
    return;
  }
  // A part that went back before the end makes the price lower for both.
  const price = Math.min(split.price, received - totalOf(b.payments, 'refund'));
  const vendorAmount = b.vendorId ? scaled(split.vendor, price, split.price) : 0;
  const platformAmount = price - vendorAmount;
  const cash = b.payments.reduce((sum, p) => sum + (p.kind === 'received' && p.vendorId ? p.amount : 0), 0);
  const at = until ?? new Date();
  if (b.vendorId) {
    await lockVendor(tx, b.vendorId);
  }
  await write(tx, {
    key: `sale:${number}`, type: 'sale', by, at, bookingNumber: number, vendorId: b.vendorId,
    text: cash ? `${b.title}, the vendor took ₹${cash.toLocaleString('en-IN')} in cash` : b.title,
    held: cash - price,
    wallet: Math.max(0, vendorAmount - cash),
    owed: Math.max(0, cash - vendorAmount),
    income: platformAmount,
  });
  await tx.booking.update({ where: { number }, data: { settledAt: at, vendorAmount, platformAmount } });
  if (b.vendorId) {
    for (const [i, line] of b.lines.entries()) {
      await tx.bookingLine.update({
        where: { id: line.id }, data: { commission: scaled(split.commissions[i], price, split.price) },
      });
    }
  }
}

/** Before the sale the money is the customer's. After it, vendor and office both give back their part. */
async function refund(tx: Tx, p: Payment, base: Pick<Entry, 'key' | 'by'>, how: string, until?: Date) {
  const number = p.bookingNumber!;
  const b = await tx.booking.findUniqueOrThrow({
    where: { number }, include: { payments: { where: { at: { lte: until } } }, lines: true },
  });
  const entry = {
    ...base, type: 'refund', text: `Back to the customer by ${how}`, paymentId: p.id, bookingNumber: number, at: p.at,
    vendorId: b.vendorId, bank: -p.amount,
  };
  if (!b.settledAt) {
    await write(tx, { ...entry, held: -p.amount });
    return;
  }
  const price = b.vendorAmount + b.platformAmount;
  const before = totalOf(b.payments, 'received') - totalOf(b.payments, 'refund') + p.amount;
  const held = Math.min(p.amount, Math.max(0, before - price));
  const back = p.amount - held;
  const vendorAmount = scaled(b.vendorAmount, price - back, price);
  const fromVendor = b.vendorAmount - vendorAmount;
  let wallet = 0;
  if (b.vendorId) {
    await lockVendor(tx, b.vendorId);
    wallet = Math.min(fromVendor, Math.max(0, (await balanceOf(tx, b.vendorId)).wallet));
  }
  await write(tx, { ...entry, held: -held, wallet: -wallet, owed: fromVendor - wallet, income: fromVendor - back });
  await tx.booking.update({
    where: { number }, data: { vendorAmount, platformAmount: price - back - vendorAmount },
  });
  for (const line of b.lines) {
    if (line.commission !== null) {
      await tx.bookingLine.update({
        where: { id: line.id }, data: { commission: scaled(line.commission, price - back, price) },
      });
    }
  }
}

/** Pays commission that is owed out of the wallet. */
export function offset(tx: Tx, vendorId: string, amount: number, by: string, key: string) {
  return write(tx, {
    key: `offset:${key}`, type: 'offset', text: 'Commission taken from the wallet', wallet: -amount, owed: -amount, vendorId, by,
  });
}

/** Writes down a payment with its entry. */
export async function pay(tx: Tx, data: Prisma.PaymentUncheckedCreateInput) {
  const payment = await tx.payment.create({ data });
  await enter(tx, payment);
  return payment;
}
