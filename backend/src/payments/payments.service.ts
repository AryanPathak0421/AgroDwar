import { createHmac, timingSafeEqual } from 'node:crypto';
import {
  BadRequestException, ConflictException, ForbiddenException, HttpException, Injectable, Logger, NotFoundException, type OnModuleDestroy, type OnModuleInit,
  ServiceUnavailableException,
} from '@nestjs/common';
import { AdminBookingsService, COMING, paidUp, refundable } from '../admin/admin-bookings.service.js';
import { BookingsService, numberOf } from '../bookings/bookings.service.js';
import { codeOf, isOpen, QUOTED } from '../bookings/rules.js';
import { config } from '../config.js';
import { enter } from '../finance/ledger.js';
import type { PaymentOrder, Refund } from '../generated/prisma/client.js';
import { PrismaService } from '../prisma.service.js';

const DAY = 24 * 3600 * 1000;
const METHOD: Record<string, string> = { upi: 'UPI', card: 'Card', netbanking: 'Net banking', wallet: 'Wallet' };

type GatewayPayment = { id: string; status: string; amount: number; currency: string; method: string };
type GatewayRefund = { id: string; status: string; amount: number; receipt?: string | null };
const rupees = (n: number) => `₹${n.toLocaleString('en-IN')}`;
const receiptOf = (refund: { id: number }) => `refund-${refund.id}`;
/** `refused`: Razorpay said no, so nothing was done. Without it nobody knows yet. */
class GatewayError extends ServiceUnavailableException {
  constructor(readonly refused?: string) {
    super('The payment service does not answer. Please try again in a minute');
  }
}

/**
 * Online payment with Razorpay. What the app says about a payment is never trusted:
 * the server asks Razorpay itself, about orders that it has made itself.
 */
@Injectable()
export class PaymentsService implements OnModuleInit, OnModuleDestroy {
  private readonly log = new Logger('Payments');
  private timer?: NodeJS.Timeout;
  /** False: no payment is open, so the database is left alone and can go to sleep. */
  private waiting = true;

  constructor(
    private readonly prisma: PrismaService,
    private readonly bookings: BookingsService,
    private readonly office: AdminBookingsService,
  ) {}

  /** Finds payments whose app was closed before it could tell. */
  onModuleInit() {
    if (!config.razorpay) {
      return;
    }
    let busy = false;
    this.timer = setInterval(async () => {
      if (busy || !this.waiting) {
        return;
      }
      busy = true;
      this.waiting = false;
      try {
        const open = await this.settle({ createdAt: { gte: new Date(Date.now() - DAY) } });
        const unpaid = await this.expire();
        const refunds = await this.finishRefunds({});
        if (open.length || unpaid || refunds) {
          this.waiting = true;
        }
      } catch (error) {
        this.waiting = true;
        this.log.warn(`Could not check open payments: ${(error as Error).message}`);
      } finally {
        busy = false;
      }
    }, 60_000).unref();
  }
  onModuleDestroy() {
    clearInterval(this.timer);
  }

  /** Starts a payment of what is still open. Without `order` nothing is left to pay. */
  async start(userId: string, id: string) {
    const { razorpay } = config;
    if (!razorpay) {
      throw new ConflictException('Online payment is not available right now');
    }
    const number = numberOf(id);
    await this.mine(userId, number);
    // An earlier try may have gone through after all.
    const open = await this.settle({ bookingNumber: number });
    const { due, user } = await this.mine(userId, number);
    if (due <= 0) {
      return this.bookings.activity(userId);
    }
    let order = open.find(o => o.amount === due && o.createdAt.getTime() > Date.now() - DAY);
    if (!order) {
      const made = await this.call<{ id: string }>('/orders', {
        amount: due * 100,
        currency: 'INR',
        receipt: codeOf(number),
      });
      order = await this.prisma.paymentOrder.create({
        data: { id: made.id, keyId: razorpay.id, bookingNumber: number, amount: due },
      });
    }
    this.waiting = true;
    return {
      order: { id: order.id, key: razorpay.id, amount: due * 100, name: user.name ?? '', mobile: user.mobile },
      ...(await this.bookings.activity(userId)),
    };
  }

  /** Asks Razorpay how the payments of a booking went. */
  async check(userId: string, id: string) {
    const number = numberOf(id);
    await this.mine(userId, number);
    await this.settle({ bookingNumber: number });
    return this.bookings.activity(userId);
  }

  /** Nobody has to wait for a booking that was never paid: after a day it ends. Gives how many still wait. */
  private async expire() {
    const late = await this.prisma.booking.findMany({
      where: { awaitingPayment: true, cancelled: false, createdAt: { lt: new Date(Date.now() - DAY) } }, take: 50,
    });
    for (const { number } of late) {
      await this.office.locked(number, async (tx, b) => {
        const paid = await tx.payment.count({ where: { bookingNumber: number, kind: 'received' } });
        if (b.awaitingPayment && isOpen(b) && !paid) {
          await this.office.save(tx, b, { cancelled: true }, 'Cancelled: it was not paid within a day');
          await this.office.release(tx, b);
        }
      });
    }
    return this.prisma.booking.count({ where: { awaitingPayment: true, cancelled: false } });
  }

  /**
   * Razorpay tells that something happened. Who sent it is checked, and what happened is
   * then asked from Razorpay, like after a payment in the app.
   */
  async hear(body: Buffer | undefined, signature: string, event: string) {
    const secret = config.razorpay?.webhookSecret;
    const right = secret && body ? createHmac('sha256', secret).update(body).digest() : null;
    const given = Buffer.from(signature, 'hex');
    if (!right || given.length !== right.length || !timingSafeEqual(given, right)) {
      throw new ForbiddenException('Not from Razorpay');
    }
    if (event && (await this.prisma.webhookEvent.findUnique({ where: { id: event } }))) {
      return;
    }
    const { event: type, payload } = JSON.parse(body!.toString()) as {
      event: string; payload?: { payment?: { entity?: { order_id?: string } }; refund?: { entity?: { id?: string; payment_id?: string } } };
    };
    const order = payload?.payment?.entity?.order_id;
    const payment = payload?.refund?.entity?.payment_id;
    if (type.startsWith('refund.') && payment) {
      await this.finishRefunds({ gatewayPayment: payment });
    } else if (order) {
      await this.settle({ id: order });
    }
    if (event) {
      await this.prisma.webhookEvent.createMany({ data: [{ id: event, type }], skipDuplicates: true });
    }
  }

  /* ---------- Refunds ---------- */

  /** Sends money back to where it came from. The sum is kept aside first, so it never goes twice. */
  async refund(number: number, { amount, reason }: { amount: number; reason: string }, by: string) {
    if (!config.razorpay) {
      throw new ConflictException('Online payment is not set up. Return the money yourself and write it down');
    }
    let made: Refund | undefined;
    await this.office.locked(number, async tx => {
      const payments = await tx.payment.findMany({ where: { bookingNumber: number }, orderBy: { id: 'asc' } });
      const refunds = await tx.refund.findMany({ where: { bookingNumber: number } });
      const left = refundable(payments, refunds);
      const from = left.find(p => p.left >= amount);
      if (!from) {
        const most = Math.max(0, ...left.map(p => p.left));
        throw new BadRequestException(
          most ? `Up to ${rupees(most)} can go back in one refund` : 'Nothing that was paid online is left to return',
        );
      }
      made = await tx.refund.create({
        data: { bookingNumber: number, gatewayPayment: from.id, amount, reason, by },
      });
    });
    this.waiting = true;
    await this.sendRefund(made!);
    return this.office.one(number);
  }

  private async sendRefund(refund: Refund) {
    try {
      const answer = await this.call<GatewayRefund>(
        `/payments/${encodeURIComponent(refund.gatewayPayment)}/refund`,
        { amount: refund.amount * 100, receipt: receiptOf(refund), notes: { booking: codeOf(refund.bookingNumber) } },
      );
      await this.recordRefund(refund.id, answer);
    } catch (error) {
      if (error instanceof GatewayError && error.refused) {
        await this.prisma.refund.updateMany({
          where: { id: refund.id, status: 'started' }, data: { status: 'failed', problem: error.refused, doneAt: new Date() },
        });
        throw new HttpException(`Razorpay refused the refund: ${error.refused}`, 400);
      }
      // No answer: it may have gone through. It stays open and is looked up.
      this.log.warn(`Refund ${refund.id} has no answer yet`);
    }
  }

  /** Looks up refunds that are not finished, and gives how many are left. */
  private async finishRefunds(where: { gatewayPayment?: string }) {
    if (!config.razorpay) {
      return 0;
    }
    const open = await this.prisma.refund.findMany({ where: { ...where, status: { in: COMING } }, take: 50 });
    let left = open.length;
    for (const refund of open) {
      const { items } = await this.call<{ items: GatewayRefund[] }>(
        `/payments/${encodeURIComponent(refund.gatewayPayment)}/refunds?count=100`,
      );
      const found = items.find(x => x.id === refund.gatewayId || x.receipt === receiptOf(refund));
      if (found) {
        left -= (await this.recordRefund(refund.id, found)) ? 1 : 0;
      } else if (refund.createdAt.getTime() < Date.now() - 5 * 60_000) {
        // Razorpay never got it, and by now it will not come any more.
        await this.prisma.refund.updateMany({
          where: { id: refund.id, status: 'started' },
          data: { status: 'failed', problem: 'Razorpay did not get it. Please try again', doneAt: new Date() },
        });
        left--;
      }
    }
    return left;
  }

  /** True when it has ended. */
  private async recordRefund(id: number, answer: GatewayRefund) {
    const { bookingNumber } = await this.prisma.refund.findUniqueOrThrow({ where: { id } });
    let ended = false;
    await this.office.locked(bookingNumber, async (tx, b) => {
      const refund = await tx.refund.findUniqueOrThrow({ where: { id } });
      if (!COMING.includes(refund.status)) {
        ended = true;
        return;
      }
      const status = answer.status === 'processed' ? 'done' : answer.status === 'failed' ? 'failed' : 'pending';
      ended = status !== 'pending';
      await tx.refund.update({
        where: { id },
        data: {
          status, gatewayId: answer.id, ...(ended && { doneAt: new Date() }),
          ...(status === 'failed' && { problem: 'The bank of the customer did not take it' }),
        },
      });
      if (status === 'done') {
        const payment = await tx.payment.create({
          data: {
            kind: 'refund', amount: refund.amount, method: 'Online', note: refund.reason, by: refund.by, gatewayId: answer.id, bookingNumber,
          },
        });
        await this.office.save(tx, b, {}, `${rupees(refund.amount)} returned to you`);
        await enter(tx, payment);
      }
    });
    return ended;
  }

  private async mine(userId: string, number: number) {
    const booking = await this.prisma.booking.findFirst({
      where: { number, userId },
      include: { user: { select: { name: true, mobile: true } }, payments: { where: { kind: 'received' } } },
    });
    if (!booking) {
      throw new NotFoundException('This booking was not found');
    }
    // A quotation is paid after it is approved.
    const ready = !booking.cancelled && (booking.kind !== 'b2b' || booking.step > QUOTED);
    const received = booking.payments.reduce((sum, p) => sum + p.amount, 0);
    return { due: ready ? booking.total - received : 0, user: booking.user };
  }

  /** Writes down what was paid, and gives the orders that can still be paid. */
  private async settle(where: { id?: string; bookingNumber?: number; createdAt?: { gte: Date } }) {
    const open: PaymentOrder[] = [];
    if (!config.razorpay) {
      return open;
    }
    const orders = await this.prisma.paymentOrder.findMany({
      // Orders of other keys, such as the test keys before going live, are unknown to these.
      where: { ...where, paid: false, keyId: config.razorpay.id },
      orderBy: { createdAt: 'desc' },
      take: 50,
    });
    for (const order of orders) {
      const { items } = await this.call<{ items: GatewayPayment[] }>(`/orders/${encodeURIComponent(order.id)}/payments`);
      let paid = false;
      for (const payment of items) {
        const done =
          payment.status === 'authorized'
            ? await this.call<GatewayPayment>(`/payments/${encodeURIComponent(payment.id)}/capture`, {
                amount: payment.amount,
                currency: payment.currency,
              })
            : payment;
        if (done.status === 'captured' && done.currency === 'INR') {
          await this.record(order, done);
          paid = true;
        }
      }
      if (!paid) {
        open.push(order);
      }
    }
    return open;
  }

  private async record(order: { id: string; bookingNumber: number }, payment: GatewayPayment) {
    const { bookingNumber } = order;
    const amount = Math.floor(payment.amount / 100);
    const method = METHOD[payment.method] ?? 'Online';
    await this.prisma.$transaction(async tx => {
      await tx.$queryRaw`SELECT 1 FROM "Booking" WHERE number = ${bookingNumber} FOR UPDATE`;
      await tx.paymentOrder.update({ where: { id: order.id }, data: { paid: true } });
      if (await tx.payment.findUnique({ where: { gatewayId: payment.id } })) {
        return;
      }
      const paid = await tx.payment.create({
        data: {
          kind: 'received',
          amount,
          method,
          note: payment.id,
          by: 'Razorpay',
          gatewayId: payment.id,
          bookingNumber,
        },
      });
      await tx.booking.update({
        where: { number: bookingNumber },
        data: {
          // How it was really paid, whatever was chosen while booking.
          payment: method,
          events: { create: { text: `Payment of ₹${amount.toLocaleString('en-IN')} received` } },
        },
      });
      await paidUp(tx, await tx.booking.findUniqueOrThrow({ where: { number: bookingNumber } }));
      await enter(tx, paid);
    });
  }

  private async call<T>(path: string, body?: object): Promise<T> {
    const { id, secret, url } = config.razorpay!;
    let status = 0;
    let refused: string | undefined;
    try {
      const response = await fetch(url + path, {
        method: body ? 'POST' : 'GET',
        headers: {
          authorization: `Basic ${Buffer.from(`${id}:${secret}`).toString('base64')}`,
          ...(body && { 'content-type': 'application/json' }),
        },
        body: body && JSON.stringify(body),
        signal: AbortSignal.timeout(10_000),
      });
      status = response.status;
      if (response.ok) {
        return (await response.json()) as T;
      }
      // 409: the same refund is being worked on right now.
      if (status >= 400 && status < 500 && status !== 408 && status !== 409 && status !== 429) {
        const answer = (await response.json().catch(() => null)) as { error?: { description?: string } } | null;
        refused = answer?.error?.description?.slice(0, 200) || `error ${status}`;
      }
    } catch {
      // Told to the person below, like an answer that says no.
    }
    this.log.warn(`Razorpay ${path.split('/')[1]}: ${status || 'no answer'}`);
    throw new GatewayError(refused);
  }
}
