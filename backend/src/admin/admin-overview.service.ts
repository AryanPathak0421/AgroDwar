import { BadRequestException, ConflictException, Injectable, NotFoundException } from '@nestjs/common';
import { codeOf, isDone, isOpen, KINDS, statusOf, STEPS, today } from '../bookings/rules.js';
import type { Prisma } from '../generated/prisma/client.js';
import { PrismaService } from '../prisma.service.js';
import { PAGE } from './admin-bookings.service.js';
import { standing } from './admin-subscriptions.service.js';
import type { CustomersDto, PageDto, PayoutDto, PeriodDto, ReplyDto, RequestsDto, SettingsDto, TrendsDto } from './admin.dto.js';

const DAY = 24 * 3600 * 1000;
const short = { select: { id: true, name: true } } as const;
const who = { select: { name: true, mobile: true } } as const;
/** Not cancelled and at the last step. */
const done: Prisma.BookingWhereInput = {
  cancelled: false,
  OR: KINDS.map(kind => ({ kind, step: STEPS[kind].length - 1 })),
};
/** What the vendor gets of a finished booking: without the deposit and the commission. */
const share = (b: { total: number; deposit: number; commission: number }) =>
  Math.round(((b.total - b.deposit) * (100 - b.commission)) / 100);

/** The day in India of a moment, such as "2027-01-31". */
const dayOf = (at: Date) => new Date(at.getTime() + 5.5 * 3600 * 1000).toISOString().slice(0, 10);
/** Names and pieces of an order. A deleted product has only the name that is in the booking. */
function soldIn(b: { items: Prisma.JsonValue; details: Prisma.JsonValue }, names: Map<string, string>) {
  const items = Object.entries((b.items ?? {}) as Record<string, number>);
  if (items.every(([id]) => names.has(id))) {
    return items.map(([id, n]) => [names.get(id)!, n] as const);
  }
  return (b.details as [string, string][]).flatMap(([line]) => {
    const [, name, n] = /^(.+) x (\d+)$/.exec(line) ?? [];
    return name ? [[name, Number(n)] as const] : [];
  });
}
const topTen = (sold: Map<string, number>) =>
  [...sold].sort((a, b) => b[1] - a[1]).slice(0, 10).map(([name, count]) => ({ name, count }));

@Injectable()
export class AdminOverviewService {
  constructor(private readonly prisma: PrismaService) {}

  async dashboard() {
    const db = this.prisma;
    const since = (days: number) => ({ gte: new Date(Date.now() - days * DAY) });
    const items = (table: { count(args?: object): Promise<number> }) =>
      Promise.all([
        table.count({ where: { active: true } }),
        table.count({ where: { active: false } }),
      ]).then(([shown, hidden]) => ({ shown, hidden }));
    const [
      customers, newCustomers, products, services, machines, soldOut, booked, open, waiting, vendors, money, terms,
    ] = await Promise.all([
      db.user.count(),
      db.user.count({ where: { createdAt: since(7) } }),
      items(db.product as never),
      items(db.service as never),
      items(db.machine as never),
      db.product.findMany({ where: { active: true, soldOut: true }, orderBy: { name: 'asc' }, ...short }),
      db.machine.findMany({ where: { active: true, available: false }, orderBy: { name: 'asc' }, ...short }),
      db.booking.groupBy({ by: ['kind', 'step'], where: { cancelled: false }, _count: true }),
      db.supportRequest.count({ where: { reply: null } }),
      db.vendor.count({ where: { active: false } }),
      db.payment.groupBy({ by: ['kind'], where: { at: since(30) }, _sum: { amount: true } }),
      db.subscription.findMany({ where: { cancelledOn: null, endsOn: { gte: today() } } }),
    ]);
    const bookings = Object.fromEntries(
      KINDS.map(kind => {
        const rows = open.filter(row => row.kind === kind && row.step < STEPS[kind].length - 1);
        const count = (list: typeof rows) => list.reduce((sum, row) => sum + row._count, 0);
        return [kind, { open: count(rows), fresh: count(rows.filter(row => row.step === 0)) }];
      }),
    );
    const sum = (kind: string) => money.find(m => m.kind === kind)?._sum.amount ?? 0;
    const states = [...new Set(terms.map(t => t.vendorId))]
      .map(id => standing(terms.filter(t => t.vendorId === id)).state);
    const ending = states.filter(s => s === 'ending').length;
    return {
      subscriptions: { active: states.filter(s => s === 'active').length + ending, ending },
      customers, newCustomers, products, services, machines, soldOut, booked, bookings, waiting, vendors,
      received: sum('received'),
      refunded: sum('refund'),
    };
  }

  /** What the charts show. Every day is there, also one without anything. */
  async trends({ days }: TrendsDto) {
    const start = new Date(new Date(`${today()}T00:00:00+05:30`).getTime() - (days - 1) * DAY);
    const [bookings, money, products, groups] = await Promise.all([
      this.prisma.booking.findMany({
        where: { createdAt: { gte: start } },
        select: { kind: true, step: true, cancelled: true, items: true, details: true, createdAt: true },
      }),
      this.prisma.payment.findMany({
        where: { at: { gte: start }, kind: { in: ['received', 'refund'] } },
        select: { kind: true, amount: true, at: true },
      }),
      this.prisma.product.findMany(short),
      this.prisma.product.groupBy({ by: ['group'], where: { active: true }, _count: true }),
    ]);
    const list = Array.from({ length: days }, (_, i) => ({
      day: dayOf(new Date(start.getTime() + i * DAY)), bookings: 0, received: 0, refunded: 0,
    }));
    const byDay = new Map(list.map(d => [d.day, d]));
    const states = { done: 0, open: 0, new: 0, cancelled: 0 };
    const kinds = new Map(KINDS.map(kind => [kind as string, 0]));
    const names = new Map(products.map(p => [p.id, p.name]));
    const sold = new Map<string, number>();
    for (const b of bookings) {
      const day = byDay.get(dayOf(b.createdAt));
      if (day) {
        day.bookings++;
      }
      states[b.cancelled ? 'cancelled' : isDone(b) ? 'done' : b.step === 0 ? 'new' : 'open']++;
      kinds.set(b.kind, (kinds.get(b.kind) ?? 0) + 1);
      if (b.items && !b.cancelled) {
        soldIn(b, names).forEach(([name, n]) => sold.set(name, (sold.get(name) ?? 0) + n));
      }
    }
    for (const p of money) {
      const day = byDay.get(dayOf(p.at));
      if (day) {
        day[p.kind === 'refund' ? 'refunded' : 'received'] += p.amount;
      }
    }
    return {
      days: list,
      states,
      kinds: [...kinds].map(([kind, count]) => ({ kind, count })),
      top: topTen(sold).slice(0, 6),
      groups: groups.map(g => ({ name: g.group, count: g._count })).sort((a, b) => b.count - a.count),
    };
  }

  /** Newest first, 50 at a time. */
  async customers({ q, page }: CustomersDto) {
    const where = q
      ? { OR: [{ name: { contains: q, mode: 'insensitive' as const } }, { mobile: { contains: q } }] }
      : {};
    const [total, rows] = await Promise.all([
      this.prisma.user.count({ where }),
      this.prisma.user.findMany({
        where,
        orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
        skip: page * PAGE,
        take: PAGE,
        select: {
          id: true,
          name: true,
          mobile: true,
          kind: true,
          createdAt: true,
          defaultAddressId: true,
          _count: { select: { bookings: true } },
          addresses: {
            orderBy: { createdAt: 'asc' },
            select: { id: true, kind: true, line: true, city: true, pin: true },
          },
        },
      }),
    ]);
    return { total, rows: rows.map(({ _count, ...row }) => ({ ...row, bookings: _count.bookings })) };
  }

  /* ---------- Money ---------- */

  async payments({ page }: PageDto) {
    const [total, rows, sums, finished, unpaid] = await Promise.all([
      this.prisma.payment.count(),
      this.prisma.payment.findMany({
        orderBy: { id: 'desc' },
        skip: page * PAGE,
        take: PAGE,
        include: { vendor: short, booking: { select: { title: true, user: who } } },
      }),
      this.prisma.payment.groupBy({ by: ['kind'], _sum: { amount: true } }),
      this.vendorMoney(this.prisma),
      this.prisma.booking.findMany({
        where: { OR: [done, { cancelled: true, payments: { some: {} } }] },
        select: { cancelled: true, total: true, payments: { select: { kind: true, amount: true } } },
      }),
    ]);
    const sum = (kind: string) => sums.find(s => s.kind === kind)?._sum.amount ?? 0;
    let due = 0;
    let toReturn = 0;
    for (const b of unpaid) {
      const got = b.payments.reduce((n, p) => n + (p.kind === 'received' ? p.amount : 0), 0);
      const back = b.payments.reduce((n, p) => n + (p.kind === 'refund' ? p.amount : 0), 0);
      if (b.cancelled) {
        toReturn += got - back;
      } else {
        due += b.total - got;
      }
    }
    return {
      total,
      rows: rows.map(p => ({
        ...p,
        bookingId: p.bookingNumber && codeOf(p.bookingNumber),
      })),
      received: sum('received'),
      refunded: sum('refund'),
      paidOut: sum('payout'),
      subscriptions: sum('subscription'),
      due,
      toReturn,
      vendors: finished,
    };
  }

  /** Writes down a payment to a vendor that was already made. */
  payout({ vendorId, amount, method, note }: PayoutDto, by: string) {
    return this.prisma.$transaction(async tx => {
      await tx.$queryRaw`SELECT 1 FROM "Vendor" WHERE id = ${vendorId} FOR UPDATE`;
      const vendor = (await this.vendorMoney(tx)).find(v => v.id === vendorId);
      if (!vendor || amount > vendor.due) {
        throw new BadRequestException('This is more than the vendor should get');
      }
      await tx.payment.create({ data: { kind: 'payout', amount, method, note, by, vendorId } });
      return { ok: true };
    });
  }

  private async vendorMoney(db: Prisma.TransactionClient) {
    const vendors = await db.vendor.findMany({
      where: { OR: [{ bookings: { some: done } }, { payments: { some: { kind: 'payout' } } }] },
      orderBy: { name: 'asc' },
      select: {
        id: true,
        name: true,
        bookings: { where: done, select: { total: true, deposit: true, commission: true } },
        payments: { where: { kind: 'payout' }, select: { amount: true } },
      },
    });
    return vendors.map(v => {
      const earned = v.bookings.reduce((sum, b) => sum + share(b), 0);
      const paid = v.payments.reduce((sum, p) => sum + p.amount, 0);
      return { id: v.id, name: v.name, jobs: v.bookings.length, earned, paid, due: earned - paid };
    });
  }

  /** Days are days in India; both ends are included. */
  async report({ from, to }: PeriodDto) {
    const start = new Date(`${from}T00:00:00+05:30`);
    const end = new Date(new Date(`${to}T00:00:00+05:30`).getTime() + DAY);
    if (!(start < end) || end.getTime() - start.getTime() > 367 * DAY) {
      throw new BadRequestException('Choose a period of up to one year');
    }
    const period = { gte: start, lt: end };
    const [bookings, money, products] = await Promise.all([
      this.prisma.booking.findMany({
        where: { createdAt: period },
        orderBy: { number: 'asc' },
        include: { user: who, payments: { select: { kind: true, amount: true } } },
      }),
      this.prisma.payment.groupBy({ by: ['kind'], where: { at: period }, _sum: { amount: true } }),
      this.prisma.product.findMany(short),
    ]);
    const sum = (kind: string) => money.find(m => m.kind === kind)?._sum.amount ?? 0;
    const names = new Map(products.map(p => [p.id, p.name]));
    const sold = new Map<string, number>();
    const add = (name: string, n: number) => sold.set(name, (sold.get(name) ?? 0) + n);
    for (const b of bookings.filter(b => !b.cancelled)) {
      if (b.items) {
        soldIn(b, names).forEach(([name, n]) => add(name, n));
      } else if (b.kind !== 'b2b') {
        add(b.title, 1);
      }
    }
    return {
      received: sum('received'),
      refunded: sum('refund'),
      paidOut: sum('payout'),
      subscriptions: sum('subscription'),
      kinds: KINDS.map(kind => {
        const list = bookings.filter(b => b.kind === kind);
        const kept = list.filter(b => !b.cancelled);
        const value = (rows: typeof list) => rows.reduce((n, b) => n + b.total - b.deposit, 0);
        return {
          kind,
          count: list.length,
          done: list.filter(isDone).length,
          open: list.filter(isOpen).length,
          cancelled: list.length - kept.length,
          value: value(kept),
          commission: kept.filter(isDone).reduce((n, b) => n + b.total - b.deposit - share(b), 0),
        };
      }),
      top: topTen(sold),
      rows: bookings.map(b => ({
        id: codeOf(b.number),
        createdAt: b.createdAt,
        kind: b.kind,
        title: b.title,
        customer: b.user.name,
        mobile: b.user.mobile,
        vendor: b.vendorName,
        status: statusOf(b),
        total: b.total,
        deposit: b.deposit,
        received: b.payments.reduce((n, p) => n + (p.kind === 'received' ? p.amount : 0), 0),
        refunded: b.payments.reduce((n, p) => n + (p.kind === 'refund' ? p.amount : 0), 0),
      })),
    };
  }

  /* ---------- Reviews and requests ---------- */

  async reviews({ page }: PageDto) {
    const where = { rating: { not: null } };
    const [total, rows, stars] = await Promise.all([
      this.prisma.booking.count({ where }),
      this.prisma.booking.findMany({
        where,
        orderBy: { reviewedAt: 'desc' },
        skip: page * PAGE,
        take: PAGE,
        select: {
          number: true, kind: true, title: true, vendorName: true, rating: true, review: true,
          reviewedAt: true, user: who,
        },
      }),
      this.prisma.booking.groupBy({ by: ['rating'], where, _count: true }),
    ]);
    return {
      total,
      rows: rows.map(row => ({ ...row, id: codeOf(row.number) })),
      stars: [5, 4, 3, 2, 1].map(n => ({ n, count: stars.find(s => s.rating === n)?._count ?? 0 })),
    };
  }

  async requests({ state, page }: RequestsDto) {
    const where =
      state === 'waiting' ? { reply: null } : state === 'answered' ? { reply: { not: null } } : {};
    const [total, rows] = await Promise.all([
      this.prisma.supportRequest.count({ where }),
      this.prisma.supportRequest.findMany({
        where,
        orderBy: { id: 'desc' },
        skip: page * PAGE,
        take: PAGE,
        include: { user: who, booking: { select: { title: true, kind: true } } },
      }),
    ]);
    return {
      total,
      rows: rows.map(({ userId: _, ...row }) => ({
        ...row,
        bookingId: row.bookingNumber && codeOf(row.bookingNumber),
      })),
    };
  }

  async reply(id: number, { text }: ReplyDto) {
    const changed = await this.prisma.supportRequest.updateMany({
      where: { id, reply: null },
      data: { reply: text, repliedAt: new Date() },
    });
    if (changed.count === 0) {
      throw (await this.prisma.supportRequest.findUnique({ where: { id } }))
        ? new ConflictException('Someone has already replied to this')
        : new NotFoundException('This request was not found');
    }
    return { ok: true };
  }

  /* ---------- Settings ---------- */

  settings() {
    return this.prisma.settings.findUniqueOrThrow({ where: { id: 1 } });
  }
  saveSettings({ deliveryFee, freeFrom, crops }: SettingsDto) {
    return this.prisma.settings.update({ where: { id: 1 }, data: { deliveryFee, freeFrom, crops } });
  }
}
