import { ForbiddenException } from '@nestjs/common';
import { codeOf, isDone, type Line } from '../bookings/rules.js';
import type { Prisma, Vendor } from '../generated/prisma/client.js';
import { shared, totalOf } from './money.js';

/** Only an approved vendor can offer things and take jobs. */
export function needApproved(v: Vendor) {
  if (!v.active) {
    throw new ForbiddenException('Your account is not approved right now');
  }
}

/** A booking as the vendor app shows it. Without the completion code: only the customer has that. */
export function jobOf(
  b: Prisma.BookingGetPayload<{ include: { user: true; visits: true; payments: true; lines: true } }>, mine: boolean,
) {
  const paid = totalOf(b.payments, 'received') - totalOf(b.payments, 'refund');
  const finished = isDone(b);
  const { commission, vendor } = shared(b);
  return {
    id: codeOf(b.number),
    kind: b.kind,
    title: b.title,
    when: b.when,
    // Until it is accepted only the area is shown.
    customer: mine && b.step > 0 ? b.user.name ?? 'Customer' : null,
    mobile: mine && b.step > 0 && !b.cancelled ? b.user.mobile : null,
    address: mine && b.step > 0 ? b.address : b.address.split(', ').at(-1)!,
    payment: b.payment,
    details: b.details as [string, string][],
    bill: b.bill as Line[],
    total: b.total,
    deposit: b.deposit,
    step: b.step,
    cancelled: b.cancelled,
    createdAt: b.createdAt.getTime(),
    /** Cash that the vendor takes when the job is finished. */
    toCollect: b.payment === 'Cash' && !b.cancelled && !finished ? Math.max(0, b.total - b.deposit - paid) : 0,
    needsCode: !!b.code && !finished,
    photos: b.photos,
    visits: b.visits.map(x => ({ at: x.at.getTime(), text: x.text })),
    visitsTotal: b.visitsTotal,
    quote: b.quote as { status: string; note: string; message?: string } | null,
    earned: finished ? { commission, net: vendor } : null,
    /** What the vendor will get, before it is finished. */
    share: mine && !b.cancelled ? vendor : null,
    /** The coupon is paid by the office, so it does not lower the share. */
    couponByOffice: b.discount,
  };
}
