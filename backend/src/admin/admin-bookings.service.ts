import { randomInt } from 'node:crypto';
import { BadRequestException, ConflictException, Injectable, NotFoundException } from '@nestjs/common';
import { ACCEPTED, freeMachine, RETURNED, takeMachine } from '../bookings/machines.js';
import {
  CODE_AT, CODED, codeOf, DEPOSIT, isDone, isOpen, KINDS, type Line, QUOTED, type Quote, statusOf, STEPS, stepsOf, sumOf, vendorKind,
  VISITS_RUNNING,
} from '../bookings/rules.js';
import type { Booking, Prisma } from '../generated/prisma/client.js';
import { PrismaService } from '../prisma.service.js';
import { returnStock, tell } from '../vendor/rules.js';
import type {
  AssignDto, BookingsDto, CancelDto, ChargeDto, PaymentDto, QuoteDto, StepDto, VisitDto,
} from './admin.dto.js';

export const PAGE = 50;
const rupees = (n: number) => `₹${n.toLocaleString('en-IN')}`;
const total = (list: { kind: string; amount: number }[], kind: string) =>
  list.reduce((sum, p) => sum + (p.kind === kind ? p.amount : 0), 0);
export const conflict = () => new ConflictException('This booking has changed meanwhile. Please look at it again');

type Work = (tx: Prisma.TransactionClient, b: Booking) => Promise<unknown>;

@Injectable()
export class AdminBookingsService {
  constructor(private readonly prisma: PrismaService) {}

  async list({ kinds, state, q, page }: BookingsDto) {
    const wanted = KINDS.filter(kind => kinds.split(',').includes(kind));
    const last = (kind: (typeof KINDS)[number]) => STEPS[kind].length - 1;
    const where: Prisma.BookingWhereInput = { kind: { in: wanted }, AND: [] };
    const and = where.AND as Prisma.BookingWhereInput[];
    if (state === 'cancelled') {
      where.cancelled = true;
    } else if (state) {
      where.cancelled = false;
      and.push({
        OR: wanted.map(kind => ({
          kind,
          step: state === 'new' ? 0 : state === 'done' ? last(kind) : { lt: last(kind) },
        })),
      });
    }
    if (q) {
      const number = /^(ad)?\s*(\d{1,9})$/i.exec(q)?.[2];
      const contains = { contains: q, mode: 'insensitive' as const };
      and.push({
        OR: [
          { title: contains },
          { user: { OR: [{ name: contains }, { mobile: { contains: q } }] } },
          ...(number ? [{ number: Number(number) }] : []),
        ],
      });
    }
    const [count, rows] = await Promise.all([
      this.prisma.booking.count({ where }),
      this.prisma.booking.findMany({
        where,
        orderBy: { number: 'desc' },
        skip: page * PAGE,
        take: PAGE,
        include: { user: { select: { name: true, mobile: true } }, payments: true },
      }),
    ]);
    return {
      total: count,
      rows: rows.map(b => ({
        number: b.number,
        id: codeOf(b.number),
        kind: b.kind,
        title: b.title,
        when: b.when,
        customer: b.user,
        vendor: b.vendorName,
        status: statusOf(b),
        state: b.cancelled ? 'cancelled' : isDone(b) ? 'done' : b.step === 0 ? 'new' : 'open',
        total: b.total,
        paid: total(b.payments, 'received') - total(b.payments, 'refund'),
        createdAt: b.createdAt,
      })),
    };
  }

  async one(number: number) {
    const b = await this.prisma.booking.findUnique({
      where: { number },
      include: {
        user: { select: { name: true, mobile: true, kind: true } },
        events: { orderBy: { id: 'asc' }, select: { id: true, text: true, own: true, at: true } },
        visits: { orderBy: { id: 'asc' }, select: { id: true, text: true, at: true } },
        payments: { orderBy: { id: 'asc' } },
        requests: { orderBy: { id: 'asc' } },
      },
    });
    if (!b) {
      throw new NotFoundException('This booking was not found');
    }
    const vendors = await this.prisma.vendor.findMany({
      where: { active: true, kinds: { has: vendorKind(b.kind) } },
      orderBy: { name: 'asc' },
      select: { id: true, name: true, city: true, mobile: true },
    });
    const { key: _, userId: __, ...rest } = b;
    const next = this.next(b);
    return {
      ...rest,
      id: codeOf(number),
      steps: stepsOf(b.kind),
      status: statusOf(b),
      open: isOpen(b),
      next: next === null ? null : stepsOf(b.kind)[next],
      canQuote: this.canQuote(b),
      canVisit: this.canVisit(b, b.visits.length),
      canCharge: this.canCharge(b),
      received: total(b.payments, 'received'),
      refunded: total(b.payments, 'refund'),
      vendors,
    };
  }

  step(number: number, { from }: StepDto) {
    return this.change(number, async (tx, b) => {
      if (b.step !== from) {
        throw conflict();
      }
      await this.advance(tx, b);
    });
  }

  /** One step further, with everything that belongs to it. `data` is saved along with it. */
  async advance(tx: Prisma.TransactionClient, b: Booking, data: Prisma.BookingUpdateInput = {}) {
    const { number } = b;
    const next = this.next(b);
    if (next === null) {
      throw conflict();
    }
    const done = next === stepsOf(b.kind).length - 1;
    if (b.kind === 'rental') {
      if (next === ACCEPTED) {
        await takeMachine(tx, b);
      } else if (next === RETURNED) {
        await freeMachine(tx, b);
      } else if (done) {
        const payments = await tx.payment.findMany({ where: { bookingNumber: number } });
        const back = total(payments, 'received') - total(payments, 'refund') - (b.total - b.deposit);
        if (back > 0) {
          throw new BadRequestException(`Return ${rupees(back)} to the customer first and record it below`);
        }
      }
    }
    await this.save(tx, b, { ...data, step: next, doneAt: done ? new Date() : null }, stepsOf(b.kind)[next]);
    if (next === CODE_AT && CODED.includes(b.kind) && b.vendorId && !b.code) {
      const code = String(randomInt(10_000)).padStart(4, '0');
      await this.save(
        tx, b, { code }, `Your completion code is ${code}. Tell it to the vendor only when everything is done`,
      );
    }
  }

  assign(number: number, { vendorId }: AssignDto) {
    return this.change(number, async (tx, b) => {
      if (!isOpen(b)) {
        throw conflict();
      }
      if (vendorId === null) {
        await tx.booking.update({
          where: { number },
          data: { vendorId: null, vendorName: null, commission: 0 },
        });
        return;
      }
      const vendor = await tx.vendor.findFirst({
        where: { id: vendorId, active: true, kinds: { has: vendorKind(b.kind) } },
      });
      if (!vendor) {
        throw new BadRequestException('This vendor is not approved for this booking');
      }
      await this.save(
        tx, b,
        { vendor: { connect: { id: vendor.id } }, vendorName: vendor.name, commission: vendor.commission },
        `${vendor.name} will take care of this`,
      );
      await tell(tx, vendor.id, `New job from the office: ${b.title}`, number);
    });
  }

  visit(number: number, { text }: VisitDto, vendorId?: string) {
    return this.change(number, async (tx, b) => {
      if (!this.canVisit(b, await tx.visit.count({ where: { bookingNumber: number } }))) {
        throw conflict();
      }
      await this.save(tx, b, { visits: { create: { text } } }, `Visit report: ${text}`);
    }, vendorId);
  }

  quote(number: number, { bill, note }: QuoteDto, vendorId?: string) {
    return this.change(number, async (tx, b) => {
      if (!this.canQuote(b)) {
        throw conflict();
      }
      const lines = bill.map(({ label, amount }) => ({ label, amount }));
      const version = ((b.quote as Quote | null)?.version ?? 0) + 1;
      await this.save(
        tx, b,
        { step: QUOTED, bill: lines, total: sumOf(lines), quote: { version, status: 'sent', bill: lines, note } },
        version > 1 ? 'New quotation' : 'Quotation shared',
      );
    }, vendorId);
  }

  cancel(number: number, { reason }: CancelDto) {
    return this.change(number, async (tx, b) => {
      if (!isOpen(b)) {
        throw conflict();
      }
      await this.save(tx, b, { cancelled: true }, `Cancelled: ${reason}`);
      await this.release(tx, b);
      if (b.vendorId) {
        await tell(tx, b.vendorId, `${codeOf(number)} was cancelled by the office: ${reason}`, number);
      }
    });
  }
  /** What a cancelled booking held can be booked again. */
  async release(tx: Prisma.TransactionClient, b: Booking) {
    await freeMachine(tx, b);
    await returnStock(tx, b);
  }

  /** Damage, extra days and the like: kept from the deposit, or asked for on top. */
  charge(number: number, dto: ChargeDto) {
    return this.change(number, async (tx, b) => {
      await this.addCharge(tx, b, dto);
    });
  }
  async addCharge(tx: Prisma.TransactionClient, b: Booking, { reason, amount, note, from }: ChargeDto) {
    const { number } = b;
    if (!this.canCharge(b)) {
      throw conflict();
    }
    const kept = from === 'deposit';
    if (kept && amount > b.deposit) {
      throw new BadRequestException(`Only ${rupees(b.deposit)} of the deposit is left. Add the rest to the bill`);
    }
    if (kept && (await tx.payment.count({ where: { bookingNumber: number, kind: 'refund' } }))) {
      throw new BadRequestException('Money was already returned to the customer. Add this to the bill');
    }
    const deposit = kept ? b.deposit - amount : b.deposit;
    const label = note ? `${reason}: ${note}` : reason;
    const bill = [
      ...(b.bill as Line[]).filter(line => line.label !== DEPOSIT),
      { label, amount },
      ...(deposit ? [{ label: DEPOSIT, amount: deposit }] : []),
    ];
    await this.save(
      tx, b,
      { bill, deposit, total: sumOf(bill) },
      `${label}, ${rupees(amount)} ${kept ? 'taken from the deposit' : 'added to the bill'}`,
    );
    return { deposit, total: sumOf(bill) };
  }

  /** Writes down money that has already been moved; it moves none itself. */
  pay(number: number, { kind, amount, method, note }: PaymentDto, by: string) {
    return this.change(number, async (tx, b) => {
      const before = await tx.payment.findMany({ where: { bookingNumber: number } });
      const kept = total(before, 'received') - total(before, 'refund');
      if (kind === 'refund' && amount > kept) {
        throw new BadRequestException(`Only ${rupees(kept)} was received and not yet returned`);
      }
      if (kind === 'received' && (b.cancelled || total(before, 'received') + amount > b.total)) {
        throw new BadRequestException('This is more than the bill of this booking');
      }
      await this.save(
        tx, b,
        { payments: { create: { kind, amount, method, note, by } } },
        kind === 'refund' ? `${rupees(amount)} returned to you` : `Payment of ${rupees(amount)} received`,
      );
    });
  }

  /** The step an admin can go to; approving a quotation is up to the customer. */
  private next(b: Booking) {
    const waits = b.kind === 'b2b' && (b.step === QUOTED - 1 || b.step === QUOTED);
    return isOpen(b) && !waits ? b.step + 1 : null;
  }
  private canQuote(b: Booking) {
    return b.kind === 'b2b' && !b.cancelled && b.step <= QUOTED;
  }
  private canCharge(b: Booking) {
    return b.kind === 'rental' && isOpen(b) && b.step >= ACCEPTED;
  }
  private canVisit(b: Booking, visits: number) {
    return b.kind === 'amc' && isOpen(b) && b.step === VISITS_RUNNING && visits < (b.visitsTotal ?? 0);
  }

  save(tx: Prisma.TransactionClient, b: Booking, data: Prisma.BookingUpdateInput, text: string) {
    return tx.booking.update({
      where: { number: b.number },
      data: { ...data, events: { create: { text } } },
    });
  }

  private async change(number: number, work: Work, vendorId?: string) {
    await this.locked(number, work, vendorId);
    return this.one(number);
  }
  /** One at a time per booking. With `vendorId` only a booking of that vendor. */
  async locked(number: number, work: Work, vendorId?: string) {
    await this.prisma.$transaction(async tx => {
      await tx.$queryRaw`SELECT 1 FROM "Booking" WHERE number = ${number} FOR UPDATE`;
      const booking = await tx.booking.findUnique({ where: { number } });
      if (!booking || (vendorId && booking.vendorId !== vendorId)) {
        throw new NotFoundException('This booking was not found');
      }
      await work(tx, booking);
    });
  }
}
