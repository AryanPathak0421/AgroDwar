import {
  BadRequestException, ConflictException, Injectable, NotFoundException,
} from '@nestjs/common';
import type { Booking, Prisma } from '../generated/prisma/client.js';
import { PrismaService } from '../prisma.service.js';
import { check } from '../validation.js';
import {
  AmcBookingDto, B2bBookingDto, DroneBookingDto, OrderBookingDto, type QuoteAnswerDto,
  RentalBookingDto, type RequestDto, type ReviewDto, ServiceBookingDto,
} from './bookings.dto.js';
import { freeMachine } from './machines.js';
import {
  codeOf, DEPOSIT, discountOf, isDone, isOpen, type Kind, type Line, QUOTED, type Quote, sumOf, today, TOO_LATE,
} from './rules.js';

type Tx = Prisma.TransactionClient;
type Draft = {
  title: string;
  when: string;
  lines: Line[];
  details: [string, string][];
  itemId?: string;
  /** Part of the bill that a coupon does not lower. */
  noCoupon?: number;
  deposit?: number;
  vendor?: { id?: string; name: string; commission?: number };
  items?: Record<string, number>;
  again?: { route: string; params?: object };
  visitsTotal?: number;
};

const MAX_SHOWN = 200;
const plural = (n: number, word: string) => `${n} ${word}${n === 1 ? '' : 's'}`;
const rupees = (n: number) => `₹${n.toLocaleString('en-IN')}`;
export const numberOf = (id: string) => (/^AD\d{1,9}$/.test(id) ? Number(id.slice(2)) : -1);
const gone = (what: string) => new ConflictException(`${what} is not available right now`);

@Injectable()
export class BookingsService {
  constructor(private readonly prisma: PrismaService) {}

  /** Bookings and requests of one customer, newest first, in the shape that the app shows. */
  async activity(userId: string) {
    const [bookings, requests] = await Promise.all([
      this.prisma.booking.findMany({
        where: { userId },
        orderBy: { number: 'desc' },
        take: MAX_SHOWN,
        include: {
          events: { orderBy: { id: 'asc' } },
          visits: { orderBy: { id: 'asc' } },
          payments: { select: { kind: true, amount: true } },
        },
      }),
      this.prisma.supportRequest.findMany({
        where: { userId },
        orderBy: { id: 'desc' },
        take: MAX_SHOWN,
      }),
    ]);
    const sum = (list: { kind: string; amount: number }[], kind: string) =>
      list.reduce((total, p) => total + (p.kind === kind ? p.amount : 0), 0);
    return {
      bookings: bookings.map(b => ({
        id: codeOf(b.number),
        kind: b.kind,
        title: b.title,
        when: b.when,
        address: b.address,
        itemId: b.itemId ?? undefined,
        vendor: b.vendorName ?? undefined,
        payment: b.payment ?? undefined,
        details: b.details,
        bill: b.bill,
        step: b.step,
        cancelled: b.cancelled,
        createdAt: b.createdAt.getTime(),
        history: b.events.filter(e => !e.own).map(e => ({ at: e.at.getTime(), text: e.text })),
        again: b.again ?? undefined,
        items: b.items ?? undefined,
        visits: b.visits.map(v => ({ at: v.at.getTime(), text: v.text })),
        visitsTotal: b.visitsTotal ?? undefined,
        quote: b.quote ?? undefined,
        rating: b.rating ?? undefined,
        review: b.review ?? undefined,
        paid: sum(b.payments, 'received'),
        refunded: sum(b.payments, 'refund'),
      })),
      requests: requests.map(r => ({
        id: r.id,
        topic: r.topic,
        bookingId: r.bookingNumber ? codeOf(r.bookingNumber) : undefined,
        text: r.text,
        reply: r.reply ?? undefined,
        createdAt: r.createdAt.getTime(),
      })),
    };
  }

  async book(userId: string, kind: Kind, body: unknown) {
    const dto = await {
      service: () => check(ServiceBookingDto, body),
      amc: () => check(AmcBookingDto, body),
      order: () => check(OrderBookingDto, body),
      rental: () => check(RentalBookingDto, body),
      drone: () => check(DroneBookingDto, body),
      b2b: () => check(B2bBookingDto, body),
    }[kind]();
    const number = await this.prisma.$transaction(async tx => {
      // One at a time per customer: no double booking and no coupon used twice.
      await tx.$queryRaw`SELECT 1 FROM "User" WHERE id = ${userId}::uuid FOR UPDATE`;
      const same = await tx.booking.findUnique({ where: { userId_key: { userId, key: dto.key } } });
      if (same) {
        return same.number;
      }
      const address = await tx.address.findFirst({ where: { id: dto.addressId, userId } });
      if (!address) {
        throw new NotFoundException('This address was not found');
      }
      const draft = await this.draft(tx, kind, dto as never);
      const coupon = 'coupon' in dto && dto.coupon ? dto.coupon.toUpperCase() : null;
      const bill = [...draft.lines];
      if (coupon) {
        const base = sumOf(bill) - (draft.noCoupon ?? 0);
        bill.push({ label: `Coupon ${coupon}`, amount: -(await this.discount(tx, userId, kind, coupon, base)) });
      }
      const total = sumOf(bill);
      if ('total' in dto && dto.total !== total) {
        throw new ConflictException(`The price has changed to ${rupees(total)}. Please check and try again`);
      }
      const { lines: _, noCoupon: __, vendor, ...rest } = draft;
      const saved = await tx.booking.create({
        data: {
          ...rest,
          userId,
          key: dto.key,
          kind,
          address: `${address.line}, ${address.city} - ${address.pin}`,
          bill,
          total,
          coupon,
          payment: 'payment' in dto ? dto.payment : null,
          vendorId: vendor?.id,
          vendorName: vendor?.name,
          commission: vendor?.commission,
        },
      });
      return saved.number;
    });
    return { id: codeOf(number), ...(await this.activity(userId)) };
  }

  cancel(userId: string, id: string) {
    return this.change(userId, id, async (tx, b) => {
      if (!isOpen(b) || b.step >= TOO_LATE) {
        throw new ConflictException('This can no longer be cancelled. Please write to us in Help');
      }
      await this.save(tx, b, { cancelled: true }, 'Cancelled by the customer');
      await freeMachine(tx, b);
    });
  }

  answerQuote(userId: string, id: string, { answer, version, payment, message }: QuoteAnswerDto) {
    return this.change(userId, id, async (tx, b) => {
      const quote = b.quote as Quote | null;
      const waiting = quote?.status === 'sent' && quote.version === version;
      if (!quote || !isOpen(b) || b.step !== QUOTED || (!waiting && answer !== 'decline')) {
        throw new ConflictException('This quotation has changed. Please look at it again');
      }
      if (answer === 'decline') {
        await this.save(tx, b, { cancelled: true }, 'Quotation declined');
      } else if (answer === 'change') {
        if (!message) {
          throw new BadRequestException('Write what should change');
        }
        await this.save(tx, b, { quote: { ...quote, status: 'change', message } }, `Asked for a change: ${message}`);
      } else {
        if (!payment) {
          throw new BadRequestException('Choose how you will pay');
        }
        await this.save(tx, b, { step: QUOTED + 1, payment, quote: { ...quote, status: 'approved' } }, 'Approved');
      }
    });
  }

  review(userId: string, id: string, { rating, review }: ReviewDto) {
    return this.change(userId, id, async (tx, b) => {
      if (!isDone(b) || b.rating) {
        throw new ConflictException('This cannot be rated now');
      }
      await this.save(tx, b, { rating, review, reviewedAt: new Date() }, `Rated ${rating} of 5`);
    });
  }

  async ask(userId: string, { topic, text, bookingId }: RequestDto) {
    let bookingNumber: number | null = null;
    if (bookingId) {
      const booking = await this.prisma.booking.findFirst({ where: { number: numberOf(bookingId), userId } });
      if (!booking) {
        throw new NotFoundException('This booking was not found');
      }
      bookingNumber = booking.number;
    }
    await this.prisma.supportRequest.create({ data: { userId, topic, text, bookingNumber } });
    return this.activity(userId);
  }

  private async change(userId: string, id: string, work: (tx: Tx, b: Booking) => Promise<void>) {
    const number = numberOf(id);
    await this.prisma.$transaction(async tx => {
      await tx.$queryRaw`SELECT 1 FROM "Booking" WHERE number = ${number} FOR UPDATE`;
      const booking = await tx.booking.findFirst({ where: { number, userId } });
      if (!booking) {
        throw new NotFoundException('This booking was not found');
      }
      await work(tx, booking);
    });
    return this.activity(userId);
  }

  private save(tx: Tx, b: Booking, data: Prisma.BookingUpdateInput, text: string) {
    return tx.booking.update({
      where: { number: b.number },
      data: { ...data, events: { create: { text, own: true } } },
    });
  }

  private async discount(tx: Tx, userId: string, kind: Kind, code: string, base: number) {
    const c = await tx.coupon.findFirst({ where: { name: code, active: true, kinds: { has: kind } } });
    if (!c || (c.endsOn && c.endsOn < today())) {
      throw new BadRequestException('This coupon is not valid any more');
    }
    if (base < c.min) {
      throw new BadRequestException(`This coupon needs ${rupees(c.min)} or more`);
    }
    if (c.once && (await tx.booking.count({ where: { userId, coupon: code, cancelled: false } }))) {
      throw new BadRequestException('You have already used this coupon');
    }
    return discountOf(c, base);
  }

  /** Works out names and prices from the database; nothing from the app is trusted. */
  private async draft(tx: Tx, kind: Kind, dto: never): Promise<Draft> {
    const makers: Record<Kind, (dto: any) => Promise<Draft>> = {
      service: async (d: ServiceBookingDto) => {
        const item = await tx.service.findFirst({ where: { id: d.serviceId, active: true } });
        if (!item) {
          throw gone('This service');
        }
        const vendor = d.vendorId
          ? await tx.vendor.findFirst({ where: { id: d.vendorId, active: true, kinds: { has: 'service' } } })
          : undefined;
        if (vendor === null) {
          throw gone('This vendor');
        }
        return {
          title: item.name,
          itemId: item.id,
          when: d.when,
          vendor,
          lines: [{ label: `${item.name} (${item.unit})`, amount: item.price }],
          details: d.note ? [['Your note', d.note]] : [],
          again: { route: 'BookService', params: { id: item.id } },
        };
      },
      amc: async (d: AmcBookingDto) => {
        const plan = await tx.plan.findFirst({ where: { id: d.planId, active: true } });
        if (!plan) {
          throw gone('This plan');
        }
        const { months, price } = {
          Monthly: { months: 1, price: plan.monthly },
          Quarterly: { months: 3, price: plan.quarterly },
          Yearly: { months: 12, price: plan.yearly },
        }[d.period];
        const visitsTotal = plan.visits * months;
        return {
          title: `${plan.name} AMC`,
          when: d.when,
          lines: [{ label: `${plan.name} (${d.period})`, amount: price }],
          details: [['Plan', d.period], ['Total visits', String(visitsTotal)]],
          visitsTotal,
          again: { route: 'Amc' },
        };
      },
      order: async (d: OrderBookingDto) => {
        const wanted = Object.entries(d.items);
        const right = wanted.every(([, n]) => Number.isInteger(n) && n >= 1 && n <= 99);
        if (!wanted.length || wanted.length > 100 || !right) {
          throw new BadRequestException('Please check the items in your cart');
        }
        const found = await tx.product.findMany({ where: { id: { in: wanted.map(([id]) => id) }, active: true } });
        const lines = wanted.map(([id, quantity]) => {
          const product = found.find(p => p.id === id);
          if (!product || product.soldOut) {
            throw gone(product?.name ?? 'An item in your cart');
          }
          return { product, quantity };
        });
        const items = lines.reduce((sum, l) => sum + l.product.price * l.quantity, 0);
        const settings = await tx.settings.findUniqueOrThrow({ where: { id: 1 } });
        const delivery = items >= settings.freeFrom ? 0 : settings.deliveryFee;
        const first = lines[0].product;
        return {
          title: lines.length > 1 ? `${first.name} and ${lines.length - 1} more` : first.name,
          itemId: first.id,
          when: 'Delivery in 2 to 4 days',
          lines: [{ label: 'Items', amount: items }, { label: 'Delivery', amount: delivery }],
          noCoupon: delivery,
          details: lines.map(l => [`${l.product.name} x ${l.quantity}`, rupees(l.product.price * l.quantity)]),
          items: d.items,
          again: { route: 'Cart' },
        };
      },
      rental: async (d: RentalBookingDto) => {
        const m = await tx.machine.findFirst({
          where: { id: d.machineId, active: true },
          include: { vendor: true },
        });
        if (!m?.available) {
          throw gone(m?.name ?? 'This machine');
        }
        if (d.unit === 'Hour' && d.count < m.minHours) {
          throw new BadRequestException(`${m.name} is rented for ${m.minHours} hours or more`);
        }
        const rate = { Hour: m.rateHour, Day: m.rateDay, Week: m.rateWeek, Month: m.rateMonth }[d.unit];
        const days = { Hour: Math.ceil(d.count / 8), Day: d.count, Week: d.count * 7, Month: d.count * 30 }[d.unit];
        const unit = d.unit.toLowerCase();
        const driver = d.driver && m.driver > 0;
        const lines = [{ label: `Rent (${d.count} x ${unit})`, amount: rate * d.count }];
        if (driver) {
          lines.push({ label: `Operator (${plural(days, 'day')})`, amount: m.driver * days });
        }
        if (d.delivery) {
          lines.push({ label: 'Delivery and pickup', amount: m.delivery });
        }
        lines.push({ label: DEPOSIT, amount: m.deposit });
        return {
          title: m.name,
          itemId: m.id,
          when: d.when,
          // An approved owner gets the rental at once, so the commission and payout are counted.
          vendor: m.vendor?.active && m.vendor.kinds.includes('rental') ? m.vendor : { name: m.owner },
          lines,
          noCoupon: m.deposit,
          deposit: m.deposit,
          details: [
            ['Rent period', plural(d.count, unit)],
            ['Operator', driver ? 'Yes' : 'No'],
            ['Machine', d.delivery ? 'Delivered to you' : 'Self pickup'],
          ],
          again: { route: 'Machine', params: { id: m.id } },
        };
      },
      drone: async (d: DroneBookingDto) => {
        const spray = await tx.spray.findFirst({ where: { id: d.sprayId, active: true } });
        if (!spray) {
          throw gone('This spraying');
        }
        const acres = d.unit === 'Acre' ? d.area : d.area * 2.471;
        return {
          title: `Drone ${spray.name}`,
          when: d.when,
          lines: [{ label: spray.name, amount: Math.round(spray.rate * acres) }],
          details: [['Crop', d.crop], ['Farm area', plural(d.area, d.unit.toLowerCase())]],
          again: { route: 'Drone' },
        };
      },
      b2b: async (d: B2bBookingDto) => ({
        title: `${d.need}, ${d.place}`,
        when: 'Team will contact you',
        lines: [],
        details: [['Requirement', d.detail], ['Site visit', d.visit ? 'Yes' : 'No']],
      }),
    };
    return makers[kind](dto);
  }
}
