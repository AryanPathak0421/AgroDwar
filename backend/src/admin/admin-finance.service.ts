import { randomUUID } from 'node:crypto';
import {
  BadRequestException, ConflictException, Injectable, Logger, NotFoundException, type OnApplicationBootstrap,
} from '@nestjs/common';
import { codeOf } from '../bookings/rules.js';
import { needAllCategories } from '../finance/categories.js';
import { enter, offset, settle } from '../finance/ledger.js';
import { scaled } from '../finance/split.js';
import type { Prisma } from '../generated/prisma/client.js';
import { PrismaService } from '../prisma.service.js';
import { done, lockVendor, OPEN, shared, vendorMoney } from '../vendor/money.js';
import { tell } from '../vendor/rules.js';
import { PAGE } from './admin-bookings.service.js';
import type { CategoryDto, ChangeCategoryDto, LedgerDto } from './admin-finance.dto.js';
import type { PeriodDto } from './admin.dto.js';

const DAY = 24 * 3600 * 1000;
const MAX_ROWS = 5000;
const rupees = (n: number) => `₹${n.toLocaleString('en-IN')}`;
const short = { select: { id: true, name: true } } as const;
const SUMS = { bank: true, held: true, wallet: true, owed: true, income: true } as const;
const none = { bank: 0, held: 0, wallet: 0, owed: 0, income: 0 };
type Sums = { [K in keyof typeof SUMS]: number | null };
const clean = (s: Sums) => Object.fromEntries(Object.entries(s).map(([k, n]) => [k, n ?? 0])) as typeof none;

/** Days in India, both included. */
export function periodOf({ from, to }: PeriodDto) {
  const start = new Date(`${from}T00:00:00+05:30`);
  const end = new Date(new Date(`${to}T00:00:00+05:30`).getTime() + DAY);
  if (!(start < end) || end.getTime() - start.getTime() > 367 * DAY) {
    throw new BadRequestException('Choose a period of up to one year');
  }
  return { gte: start, lt: end };
}

/** Commission by category, the ledger and the reports about money. */
@Injectable()
export class AdminFinanceService implements OnApplicationBootstrap {
  private readonly log = new Logger('Finance');
  constructor(private readonly prisma: PrismaService) {}

  /**
   * Payments and finished bookings of before there was a ledger get their entries, in the order
   * in which they happened. After the first time nothing is left to do.
   */
  async onApplicationBootstrap() {
    const count = await this.prisma.$transaction(async tx => {
      // Two servers that start together do it one after the other.
      await tx.$executeRaw`SELECT pg_advisory_xact_lock(7201)`;
      await needAllCategories(tx);
      const [payments, finished] = await Promise.all([
        tx.payment.findMany({
          where: {
            ledger: { none: {} },
            // Cash of a vendor has no entry of its own.
            NOT: { kind: 'received', vendorId: { not: null }, booking: { settledAt: { not: null } } },
          },
        }),
        tx.booking.findMany({ where: { AND: [done], settledAt: null }, select: { number: true, doneAt: true, createdAt: true } }),
      ]);
      const events = [
        ...payments.map(p => ({ at: p.at, run: () => enter(tx, p, p.at) })),
        ...finished.map(b => {
          const at = b.doneAt ?? b.createdAt;
          return { at, run: () => settle(tx, b.number, 'System', at) };
        }),
      ].sort((a, b) => a.at.getTime() - b.at.getTime());
      for (const event of events) {
        await event.run();
      }
      return payments.length;
    }, { maxWait: 30_000, timeout: 300_000 });
    if (count) {
      this.log.log(`${count} older payments are now in the ledger`);
    }
  }

  /* ---------- Categories ---------- */

  async categories() {
    const [rows, services, products, machines] = await Promise.all([
      this.prisma.category.findMany({
        orderBy: [{ kind: 'asc' }, { position: 'asc' }, { id: 'asc' }],
        include: { changes: { orderBy: { id: 'desc' }, take: 10 } },
      }),
      this.prisma.service.groupBy({ by: ['group'], where: { active: true }, _count: true }),
      this.prisma.product.groupBy({ by: ['group'], where: { active: true }, _count: true }),
      this.prisma.machine.groupBy({ by: ['group'], where: { active: true }, _count: true }),
    ]);
    const lists: Record<string, { group: string; _count: number }[]> = { service: services, order: products, rental: machines };
    return rows.map(c => ({
      ...c,
      items: lists[c.kind]
        ? lists[c.kind].reduce((n, g) => n + (g.group.trim().toLowerCase() === c.name.toLowerCase() ? g._count : 0), 0)
        : null,
    }));
  }

  async addCategory({ kind, name, commission }: CategoryDto) {
    if (!['service', 'order', 'rental'].includes(kind)) {
      throw new BadRequestException('This kind has one category only');
    }
    const last = await this.prisma.category.aggregate({ where: { kind }, _max: { position: true } });
    const { count } = await this.prisma.category.createMany({
      data: [{ kind, name, commission, position: (last._max.position ?? 0) + 10 }], skipDuplicates: true,
    });
    if (!count) {
      throw new ConflictException('This category exists already');
    }
    return this.categories();
  }

  /** For new bookings; those that were made keep their percent. */
  async changeCategory(id: number, { commission, active, before }: ChangeCategoryDto, by: string) {
    await this.prisma.$transaction(async tx => {
      const { count } = await tx.category.updateMany({ where: { id, commission: before }, data: { commission, active } });
      if (!count) {
        throw (await tx.category.findUnique({ where: { id } }))
          ? new ConflictException('Someone changed this meanwhile. Please look at it again')
          : new NotFoundException('This category was not found');
      }
      if (commission !== before) {
        await tx.commissionChange.create({ data: { categoryId: id, from: before, to: commission, by } });
      }
    });
    return this.categories();
  }

  /* ---------- Ledger ---------- */

  async ledger({ type, vendorId, from, to, q, page, all }: LedgerDto) {
    const number = /^(ad)?\s*(\d{1,9})$/i.exec(q)?.[2];
    const where: Prisma.LedgerEntryWhereInput = {
      ...(type && { type }),
      ...(vendorId && { vendorId }),
      ...(from && to && { at: periodOf({ from, to }) }),
      ...(q && (number
        ? { bookingNumber: Number(number) }
        : { OR: [{ text: { contains: q, mode: 'insensitive' } }, { vendor: { name: { contains: q, mode: 'insensitive' } } }] })),
    };
    const [total, rows, shown, now, money] = await Promise.all([
      this.prisma.ledgerEntry.count({ where }),
      this.prisma.ledgerEntry.findMany({
        where, orderBy: { id: 'desc' }, skip: all ? 0 : page * PAGE, take: all ? MAX_ROWS : PAGE, include: { vendor: short },
      }),
      this.prisma.ledgerEntry.aggregate({ where, _sum: SUMS }),
      this.prisma.ledgerEntry.aggregate({ _sum: SUMS }),
      this.prisma.payment.groupBy({
        by: ['kind'], where: { NOT: { kind: 'received', vendorId: { not: null } } }, _sum: { amount: true },
      }),
    ]);
    const sum = (kind: string) => money.find(m => m.kind === kind)?._sum.amount ?? 0;
    const balance = clean(now._sum);
    return {
      total,
      rows: rows.map(({ key: _, ...row }) => ({ ...row, bookingId: row.bookingNumber && codeOf(row.bookingNumber) })),
      shown: clean(shown._sum),
      balance,
      /** The ledger and the list of payments say the same. */
      matches: balance.bank === sum('received') + sum('payin') + sum('subscription') - sum('refund') - sum('payout'),
    };
  }

  /** Takes commission that a vendor owes out of the wallet. */
  async offset(vendorId: string, amount: number, by: string) {
    await this.prisma.$transaction(async tx => {
      await lockVendor(tx, vendorId);
      const [money] = await vendorMoney(tx, vendorId);
      const most = money ? Math.min(money.owed, money.free) : 0;
      if (amount > most) {
        throw new BadRequestException(most > 0 ? `Up to ${rupees(most)} can be taken` : 'Nothing can be taken from this wallet');
      }
      await offset(tx, vendorId, amount, by, randomUUID());
      await tell(tx, vendorId, `${rupees(amount)} commission was taken from your wallet`);
    });
    return { ok: true };
  }

  /* ---------- Report ---------- */

  /** What was earned in a period: bookings count on the day they were finished and paid. */
  async report(period: PeriodDto) {
    const at = periodOf(period);
    const [bookings, payments, income, vendors, open] = await Promise.all([
      this.prisma.booking.findMany({
        where: { settledAt: at }, orderBy: { settledAt: 'asc' }, include: { lines: true, vendor: short },
      }),
      this.prisma.payment.groupBy({ by: ['kind', 'method'], where: { at }, _sum: { amount: true }, _count: true }),
      this.prisma.ledgerEntry.groupBy({ by: ['type'], where: { at }, _sum: { income: true } }),
      vendorMoney(this.prisma),
      this.prisma.withdrawal.aggregate({ where: { status: { in: OPEN } }, _sum: { amount: true }, _count: true }),
    ]);
    const byCategory = new Map<string, { kind: string; name: string; bookings: number; sales: number; commission: number; own: number }>();
    const byVendor = new Map<string, { id: string; name: string; bookings: number; sales: number; commission: number; share: number }>();
    const sums = { bookings: bookings.length, sales: 0, commission: 0, coupons: 0, share: 0, own: 0 };
    for (const b of bookings) {
      const { price, vendor, platform, commission } = shared(b);
      const mine = !b.vendorId;
      if (mine) {
        sums.own += price;
      } else {
        sums.sales += price;
        sums.commission += commission;
        sums.coupons += commission - platform;
        sums.share += vendor;
        const v = byVendor.get(b.vendorId!) ?? { id: b.vendorId!, name: b.vendor!.name, bookings: 0, sales: 0, commission: 0, share: 0 };
        byVendor.set(v.id, {
          ...v, bookings: v.bookings + 1, sales: v.sales + price, commission: v.commission + commission, share: v.share + vendor,
        });
      }
      const was = b.total - b.deposit;
      // A booking of before there were categories.
      const lines = b.lines.length ? b.lines : [{ category: 'Before categories', amount: was, commission }];
      for (const name of new Set(lines.map(l => l.category))) {
        const part = lines.filter(l => l.category === name);
        const key = `${b.kind} ${name}`;
        const c = byCategory.get(key) ?? { kind: b.kind, name, bookings: 0, sales: 0, commission: 0, own: 0 };
        const amount = scaled(part.reduce((n, l) => n + l.amount, 0), price, was);
        byCategory.set(key, {
          ...c, bookings: c.bookings + 1,
          sales: c.sales + (mine ? 0 : amount),
          own: c.own + (mine ? amount : 0),
          commission: c.commission + (mine ? 0 : part.reduce((n, l) => n + (l.commission ?? 0), 0)),
        });
      }
    }
    const paid = (kind: string) => payments.reduce((n, p) => n + (p.kind === kind ? p._sum.amount ?? 0 : 0), 0);
    return {
      ...sums,
      income: income.reduce((n, x) => n + (x._sum.income ?? 0), 0),
      received: paid('received'), refunded: paid('refund'), paidOut: paid('payout'), payins: paid('payin'), subscriptions: paid('subscription'),
      methods: payments.filter(p => p.kind === 'received').map(p => ({ method: p.method, count: p._count, amount: p._sum.amount ?? 0 })),
      categories: [...byCategory.values()].sort((a, b) => b.sales + b.own - a.sales - a.own),
      vendors: [...byVendor.values()].sort((a, b) => b.sales - a.sales),
      /** As it is now, whatever the period. */
      now: {
        wallets: vendors.reduce((n, v) => n + v.wallet, 0),
        owed: vendors.reduce((n, v) => n + v.owed, 0),
        withdrawals: { count: open._count, amount: open._sum.amount ?? 0 },
        owing: vendors.filter(v => v.owed > 0).map(({ id, name, owed, wallet, blocked }) => ({ id, name, owed, wallet, blocked }))
          .sort((a, b) => b.owed - a.owed),
      },
    };
  }
}
