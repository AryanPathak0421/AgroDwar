import {
  ConflictException, Injectable, Logger, NotFoundException, type OnModuleDestroy, type OnModuleInit,
  ServiceUnavailableException,
} from '@nestjs/common';
import { BookingsService, numberOf } from '../bookings/bookings.service.js';
import { codeOf, QUOTED } from '../bookings/rules.js';
import { config } from '../config.js';
import type { PaymentOrder } from '../generated/prisma/client.js';
import { PrismaService } from '../prisma.service.js';

const DAY = 24 * 3600 * 1000;
const METHOD: Record<string, string> = { upi: 'UPI', card: 'Card', netbanking: 'Net banking', wallet: 'Wallet' };

type GatewayPayment = { id: string; status: string; amount: number; currency: string; method: string };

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
        if (open.length) {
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
  private async settle(where: { bookingNumber?: number; createdAt?: { gte: Date } }) {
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
      await tx.payment.create({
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
    });
  }

  private async call<T>(path: string, body?: object): Promise<T> {
    const { id, secret, url } = config.razorpay!;
    let status = 0;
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
    } catch {
      // Told to the person below, like an answer that says no.
    }
    this.log.warn(`Razorpay ${path.split('/')[1]}: ${status || 'no answer'}`);
    throw new ServiceUnavailableException('The payment service does not answer. Please try again in a minute');
  }
}
