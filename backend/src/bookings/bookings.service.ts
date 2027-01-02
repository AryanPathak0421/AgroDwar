import {
  BadRequestException, ConflictException, Injectable, NotFoundException,
} from '@nestjs/common';
import type { Booking, Prisma } from '../generated/prisma/client.js';
import { config } from '../config.js';
import { needCategory, SINGLE } from '../finance/categories.js';
import { percentOf } from '../finance/split.js';
import { PrismaService } from '../prisma.service.js';
import { check } from '../validation.js';
import { serviceOffers, sprayOffers } from '../vendor/offers.js';
import { returnStock, tell } from '../vendor/rules.js';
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
  vendor?: { id?: string; name: string; specialRate?: number | null };
  /** What commission is taken of. */
  parts: { itemId?: string; name: string; group: string; quantity?: number; amount: number }[];
  /** The price is of this vendor. */
  direct?: boolean;
  items?: Record<string, number>;
  again?: { route: string; params?: object };
  visitsTotal?: number;
};

const MAX_SHOWN = 200;
const plural = (n: number, word: string) => `${n} ${word}${n === 1 ? '' : 's'}`;
const rupees = (n: number) => `₹${n.toLocaleString('en-IN')}`;
export const numberOf = (id: string) => (/^AD\d{1,9}$/.test(id) ? Number(id.slice(2)) : -1);
/** Why the office or the vendor ended it; customers know what they did themselves. */
const whyCancelled = (events: { text: string; own: boolean; office: boolean }[]) =>
  events.findLast(e => !e.own && !e.office && /^Cancelled: | cannot do it: /.test(e.text))?.text;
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
        awaitingPayment: b.awaitingPayment || undefined,
        details: b.details,
        bill: b.bill,
        step: b.step,
        cancelled: b.cancelled,
        cancelReason: b.cancelled ? whyCancelled(b.events) : undefined,
        createdAt: b.createdAt.getTime(),
        history: b.events.filter(e => !e.own && !e.office).map(e => ({ at: e.at.getTime(), text: e.text })),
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
      let discount = 0;
      if (coupon) {
        const base = sumOf(bill) - (draft.noCoupon ?? 0);
        discount = await this.discount(tx, userId, kind, coupon, base);
        bill.push({ label: `Coupon ${coupon}`, amount: -discount });
      }
      const total = sumOf(bill);
      if ('total' in dto && dto.total !== total) {
        throw new ConflictException(`The price has changed to ${rupees(total)}. Please check and try again`);
      }
      const { lines: _, noCoupon: __, vendor, parts, ...rest } = draft;
      // The percent of today stays with this booking, whatever is changed later.
      const lines: Prisma.BookingLineCreateWithoutBookingInput[] = [];
      for (const { group, ...part } of parts) {
        const category = await needCategory(tx, kind, group);
        lines.push({ ...part, category: category.name, rate: category.commission });
      }
      const specialRate = vendor?.specialRate ?? null;
      const payment = 'payment' in dto ? dto.payment : null;
      // Paid online first; the vendor gets it after that.
      const awaitingPayment = !!config.razorpay && !!payment && payment !== 'Cash' && total > 0;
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
          discount,
          payment,
          awaitingPayment,
          vendorId: vendor?.id,
          vendorName: vendor?.name,
          specialRate,
          commission: vendor?.id ? percentOf(specialRate, lines, 0) : 0,
          lines: { create: lines },
        },
      });
      if (vendor?.id && !awaitingPayment) {
        await tell(tx, vendor.id, `New request: ${saved.title}`, saved.number);
      }
      return saved.number;
    });
    return { id: codeOf(number), ...(await this.activity(userId)) };
  }

  /** Not paid online after all: cash at the end. */
  payCash(userId: string, id: string) {
    return this.change(userId, id, async (tx, b) => {
      if (!isOpen(b) || !b.awaitingPayment) {
        throw new ConflictException('This booking has changed. Please look at it again');
      }
      await this.save(tx, b, { payment: 'Cash', awaitingPayment: false }, 'Will be paid in cash');
      if (b.vendorId) {
        await tell(tx, b.vendorId, `New request: ${b.title}`, b.number);
      }
    });
  }

  cancel(userId: string, id: string) {
    return this.change(userId, id, async (tx, b) => {
      if (!isOpen(b) || b.step >= TOO_LATE) {
        throw new ConflictException('This can no longer be cancelled. Please write to us in Help');
      }
      await this.save(tx, b, { cancelled: true }, 'Cancelled by the customer');
      await freeMachine(tx, b);
      await returnStock(tx, b);
      if (!b.awaitingPayment) {
        await this.news(tx, b, 'cancelled by the customer');
      }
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
        await this.news(tx, b, 'quotation declined');
      } else if (answer === 'change') {
        if (!message) {
          throw new BadRequestException('Write what should change');
        }
        await this.save(tx, b, { quote: { ...quote, status: 'change', message } }, `Asked for a change: ${message}`);
        await this.news(tx, b, `the customer asks for a change: ${message}`);
      } else {
        if (!payment) {
          throw new BadRequestException('Choose how you will pay');
        }
        await this.save(tx, b, { step: QUOTED + 1, payment, quote: { ...quote, status: 'approved' } }, 'Approved');
        await this.news(tx, b, 'quotation approved');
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

  private async news(tx: Tx, b: Booking, text: string) {
    if (b.vendorId) {
      await tell(tx, b.vendorId, `${b.title}, ${codeOf(b.number)}: ${text}`, b.number);
    }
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
        const base = await tx.service.findFirst({ where: { id: d.serviceId, active: true, vendorId: null } });
        const offer = base ? undefined : (await serviceOffers(tx, d.serviceId))[0];
        const item = base ?? offer?.item;
        if (!item) {
          throw gone('This service');
        }
        if (offer && d.vendorId && d.vendorId !== offer.vendor.id) {
          throw new ConflictException(`This price is of ${offer.vendor.name}. Choose that vendor or any vendor`);
        }
        const vendor = offer?.vendor ?? (d.vendorId
          ? await tx.vendor.findFirst({ where: { id: d.vendorId, active: true, kinds: { has: 'service' } } })
          : undefined);
        if (vendor === null) {
          throw gone('This vendor');
        }
        return {
          title: item.name,
          itemId: item.id,
          when: d.when,
          vendor,
          direct: !!offer,
          lines: [{ label: `${item.name} (${item.unit})`, amount: item.price }],
          parts: [{ itemId: item.id, name: item.name, group: item.group, amount: item.price }],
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
          parts: [{ itemId: plan.id, name: plan.name, group: SINGLE.amc, amount: price }],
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
        const found = await tx.product.findMany({
          where: { id: { in: wanted.map(([id]) => id) }, active: true, OR: [{ vendorId: null }, { vendor: { active: true } }] },
          include: { vendor: true },
        });
        const lines = wanted.map(([id, quantity]) => {
          const product = found.find(p => p.id === id);
          if (!product || product.soldOut) {
            throw gone(product?.name ?? 'An item in your cart');
          }
          return { product, quantity };
        });
        const { vendor, vendorId } = lines[0].product;
        // Each seller packs and sends an own parcel, and has an own bill.
        if (lines.some(l => l.product.vendorId !== vendorId)) {
          throw new ConflictException('Your cart has products of different sellers. Please order them one seller at a time');
        }
        // In one order of ids, so two orders never wait for each other.
        for (const { product, quantity } of [...lines].sort((a, b) => (a.product.id < b.product.id ? -1 : 1))) {
          if (product.stock === null) {
            continue;
          }
          const taken = await tx.product.updateMany({
            where: { id: product.id, stock: { gte: quantity } },
            data: { stock: { decrement: quantity } },
          });
          if (!taken.count) {
            throw new ConflictException(`Only ${product.stock} of ${product.name} left. Please change your cart`);
          }
          await tx.product.updateMany({ where: { id: product.id, stock: 0 }, data: { soldOut: true } });
        }
        const items = lines.reduce((sum, l) => sum + l.product.price * l.quantity, 0);
        const settings = await tx.settings.findUniqueOrThrow({ where: { id: 1 } });
        const delivery = items >= settings.freeFrom ? 0 : settings.deliveryFee;
        const first = lines[0].product;
        return {
          title: lines.length > 1 ? `${first.name} and ${lines.length - 1} more` : first.name,
          itemId: first.id,
          vendor: vendor ?? undefined,
          direct: !!vendor,
          when: 'Delivery in 2 to 4 days',
          lines: [{ label: 'Items', amount: items }, { label: 'Delivery', amount: delivery }],
          noCoupon: delivery,
          parts: lines.map(({ product, quantity }) => ({
            itemId: product.id, name: product.name, group: product.group, quantity, amount: product.price * quantity,
          })),
          details: lines.map(l => [`${l.product.name} x ${l.quantity}`, rupees(l.product.price * l.quantity)]),
          items: d.items,
          again: { route: 'Cart' },
        };
      },
      rental: async (d: RentalBookingDto) => {
        const m = await tx.machine.findFirst({
          where: { id: d.machineId, active: true, OR: [{ vendorId: null }, { vendor: { active: true } }] },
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
        // Rent and operator; delivery and deposit are not earned.
        const part = { itemId: m.id, name: m.name, group: m.group, amount: sumOf(lines) };
        if (d.delivery) {
          lines.push({ label: 'Delivery and pickup', amount: m.delivery });
        }
        lines.push({ label: DEPOSIT, amount: m.deposit });
        return {
          title: m.name,
          itemId: m.id,
          when: d.when,
          // An approved owner gets the rental at once, so the commission and payout are counted.
          direct: !!m.vendor?.active,
          vendor: m.vendor?.active && m.vendor.kinds.includes('rental') ? m.vendor : { name: m.owner },
          lines,
          parts: [part],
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
        const base = await tx.spray.findFirst({ where: { id: d.sprayId, active: true } });
        const offer = base ? undefined : (await sprayOffers(tx, d.sprayId))[0];
        const spray = base ?? offer?.item;
        if (!spray) {
          throw gone('This spraying');
        }
        const acres = d.unit === 'Acre' ? d.area : d.area * 2.471;
        return {
          title: `Drone ${spray.name}`,
          itemId: spray.id,
          vendor: offer?.vendor,
          direct: !!offer,
          when: d.when,
          lines: [{ label: spray.name, amount: Math.round(spray.rate * acres) }],
          parts: [{ itemId: spray.id, name: spray.name, group: SINGLE.drone, amount: Math.round(spray.rate * acres) }],
          details: [['Crop', d.crop], ['Farm area', plural(d.area, d.unit.toLowerCase())]],
          again: { route: 'Drone' },
        };
      },
      b2b: async (d: B2bBookingDto) => ({
        title: `${d.need}, ${d.place}`,
        when: 'Team will contact you',
        lines: [],
        // The amount comes with the quotation.
        parts: [{ name: d.need, group: SINGLE.b2b, amount: 0 }],
        details: [['Requirement', d.detail], ['Site visit', d.visit ? 'Yes' : 'No']],
      }),
    };
    return makers[kind](dto);
  }
}
