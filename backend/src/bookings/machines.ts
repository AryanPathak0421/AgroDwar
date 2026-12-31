import { BadRequestException } from '@nestjs/common';
import type { Booking, Prisma } from '../generated/prisma/client.js';
import { codeOf } from './rules.js';

type Tx = Prisma.TransactionClient;
export const ACCEPTED = 1;
export const RETURNED = 3;
const isOut = (b: Booking) => b.kind === 'rental' && b.step >= ACCEPTED && b.step < RETURNED;

/** Another rental that has the machine now: accepted or delivered, and not back yet. */
async function other(tx: Tx, b: Booking) {
  // One at a time per machine, so two rentals never both get it.
  await tx.$queryRaw`SELECT 1 FROM "Machine" WHERE id = ${b.itemId} FOR UPDATE`;
  return tx.booking.findFirst({
    where: {
      kind: 'rental', itemId: b.itemId, cancelled: false, number: { not: b.number },
      step: { gte: ACCEPTED, lt: RETURNED },
    },
  });
}

/** The owner accepts: the app shows the machine as booked. */
export async function takeMachine(tx: Tx, b: Booking) {
  if (!b.itemId) {
    return;
  }
  const taken = await other(tx, b);
  if (taken) {
    throw new BadRequestException(`${b.title} is on rent in ${codeOf(taken.number)}. It must be returned first`);
  }
  await tx.machine.updateMany({ where: { id: b.itemId }, data: { available: false } });
}

/** `b` is the rental as it was before it ended: only one that had the machine gives it back. */
export async function freeMachine(tx: Tx, b: Booking) {
  if (b.itemId && isOut(b) && !(await other(tx, b))) {
    await tx.machine.updateMany({ where: { id: b.itemId }, data: { available: true } });
  }
}
