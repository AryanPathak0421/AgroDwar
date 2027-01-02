import { BadRequestException, ConflictException, Injectable, NotFoundException } from '@nestjs/common';
import { today } from '../bookings/rules.js';
import type { Prisma } from '../generated/prisma/client.js';
import { PrismaService } from '../prisma.service.js';
import type { CancelDto, MoneyDto, SubscribeDto } from './admin.dto.js';

/** So many days before the end a renewal is asked for. */
const SOON = 7;
const MONTHS = { Monthly: 1, Yearly: 12 } as const;

/** Days are text such as "2027-01-31", so they can be compared as they are. */
export function addDays(day: string, days: number) {
  const date = new Date(`${day}T00:00:00Z`);
  date.setUTCDate(date.getUTCDate() + days);
  return date.toISOString().slice(0, 10);
}
/** Last day of a term: 15 January to 14 February, and 31 January to 28 February. */
export function lastDay(start: string, months: number) {
  const [year, month, day] = start.split('-').map(Number);
  const length = new Date(Date.UTC(year, month - 1 + months + 1, 0)).getUTCDate();
  return new Date(Date.UTC(year, month - 1 + months, Math.min(day - 1, length))).toISOString().slice(0, 10);
}

type Term = { startsOn: string; endsOn: string; cancelledOn: string | null };
/** How a vendor stands today, from all of its terms. */
export function standing(terms: Term[], now = today()) {
  const live = terms.filter(t => !t.cancelledOn);
  const until = live.map(t => t.endsOn).sort().at(-1) ?? null;
  const running = live.some(t => t.startsOn <= now && now <= t.endsOn);
  const state = running
    ? until! <= addDays(now, SOON) ? 'ending' : 'active'
    : until === null ? 'none' : until < now ? 'ended' : 'upcoming';
  return { state, until } as const;
}

/** What vendors pay Agro Dwar for a month or a year. Every month or year is a row of its own. */
@Injectable()
export class AdminSubscriptionsService {
  constructor(private readonly prisma: PrismaService) {}

  /** Every vendor, also those without a subscription. */
  async all() {
    const now = today();
    const [vendors, plans, money] = await Promise.all([
      this.prisma.vendor.findMany({
        orderBy: { name: 'asc' },
        select: {
          id: true, name: true, mobile: true, city: true, active: true,
          subscriptions: {
            orderBy: [{ startsOn: 'desc' }, { id: 'desc' }],
            include: { payments: { orderBy: { id: 'asc' } } },
          },
        },
      }),
      this.prisma.vendorPlan.findMany({ where: { active: true }, orderBy: [{ position: 'asc' }, { id: 'asc' }] }),
      this.prisma.payment.aggregate({ where: { kind: 'subscription' }, _sum: { amount: true } }),
    ]);
    return {
      today: now,
      plans,
      received: money._sum.amount ?? 0,
      vendors: vendors.map(({ subscriptions, ...vendor }) => {
        const terms = subscriptions.map(t => {
          const received = t.payments.reduce((sum, p) => sum + p.amount, 0);
          return { ...t, received, due: t.cancelledOn ? 0 : t.price - received };
        });
        const { state, until } = standing(terms, now);
        return {
          ...vendor,
          state,
          until,
          due: terms.reduce((sum, t) => sum + t.due, 0),
          // The next one begins without a gap.
          next: until && until >= now ? addDays(until, 1) : now,
          terms,
        };
      }),
    };
  }

  /** Starts or renews. The price is copied, so a later change of the plan does not alter it. */
  async start(vendorId: string, { planId, period, price, startsOn, paid }: SubscribeDto, by: string) {
    await this.locked(vendorId, async tx => {
      const plan = await tx.vendorPlan.findFirst({ where: { id: planId, active: true } });
      if (!plan) {
        throw new ConflictException('This plan is not offered any more');
      }
      const now = period === 'Yearly' ? plan.yearly : plan.monthly;
      if (price !== now) {
        throw new ConflictException(`The price has changed to ₹${now.toLocaleString('en-IN')}. Please check and try again`);
      }
      if (startsOn < addDays(today(), -366) || startsOn > addDays(today(), 366 * 2)) {
        throw new BadRequestException('First day: choose a day within one year');
      }
      const endsOn = lastDay(startsOn, MONTHS[period]);
      const other = await tx.subscription.findFirst({
        where: { vendorId, cancelledOn: null, startsOn: { lte: endsOn }, endsOn: { gte: startsOn } },
      });
      if (other) {
        throw new ConflictException(`This vendor already has ${other.plan} from ${other.startsOn} to ${other.endsOn}`);
      }
      const term = await tx.subscription.create({ data: { vendorId, plan: plan.name, period, price, startsOn, endsOn, by } });
      if (paid) {
        await tx.payment.create({
          data: { kind: 'subscription', amount: price, method: paid.method, note: paid.note, by, vendorId, subscriptionId: term.id },
        });
      }
    });
    return this.all();
  }

  /** Writes down money that the vendor has already paid. */
  async pay(id: number, { amount, method, note }: MoneyDto, by: string) {
    await this.change(id, async (tx, term) => {
      const due = term.price - term.payments.reduce((sum, p) => sum + p.amount, 0);
      if (term.cancelledOn || amount > due) {
        throw new ConflictException(
          term.cancelledOn ? 'This subscription was stopped' : `Only ₹${due.toLocaleString('en-IN')} is still to pay`,
        );
      }
      await tx.payment.create({
        data: { kind: 'subscription', amount, method, note, by, vendorId: term.vendorId, subscriptionId: id },
      });
    });
    return this.all();
  }

  /** Ends it today. Money that came in stays in the accounts. */
  async cancel(id: number, { reason }: CancelDto) {
    await this.change(id, async (tx, term) => {
      if (term.cancelledOn || term.endsOn < today()) {
        throw new ConflictException('This subscription has already ended');
      }
      await tx.subscription.update({ where: { id }, data: { cancelledOn: today(), reason } });
    });
    return this.all();
  }

  private async change(
    id: number,
    work: (
      tx: Prisma.TransactionClient,
      term: Prisma.SubscriptionGetPayload<{ include: { payments: true } }>,
    ) => Promise<void>,
  ) {
    const found = await this.prisma.subscription.findUnique({ where: { id } });
    if (!found) {
      throw new NotFoundException('This subscription was not found');
    }
    await this.locked(found.vendorId, async tx =>
      work(tx, await tx.subscription.findUniqueOrThrow({ where: { id }, include: { payments: true } })),
    );
  }

  /** One change at a time for a vendor, so nothing is started or paid twice. */
  private locked(vendorId: string, work: (tx: Prisma.TransactionClient) => Promise<void>) {
    return this.prisma.$transaction(async tx => {
      const rows = await tx.$queryRaw<unknown[]>`SELECT 1 FROM "Vendor" WHERE id = ${vendorId} FOR UPDATE`;
      if (!rows.length) {
        throw new NotFoundException('This vendor was not found');
      }
      await work(tx);
    });
  }
}
