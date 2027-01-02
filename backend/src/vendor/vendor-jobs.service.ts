import {
  BadRequestException, ConflictException, HttpException, HttpStatus, Injectable, NotFoundException,
} from '@nestjs/common';
import { AdminBookingsService, conflict } from '../admin/admin-bookings.service.js';
import type { QuoteDto, VisitDto } from '../admin/admin.dto.js';
import { RETURNED } from '../bookings/machines.js';
import { isOpen, stepsOf, VISITS_RUNNING } from '../bookings/rules.js';
import { Prisma, type Vendor } from '../generated/prisma/client.js';
import { PrismaService } from '../prisma.service.js';
import { jobOf, needApproved } from './jobs.js';
import { pay } from '../finance/ledger.js';
import { totalOf } from './money.js';
import type { VendorStepDto } from './vendor.dto.js';

const MAX_SHOWN = 200;
const MAX_TRIES = 5;
const shown = { user: true, visits: { orderBy: { id: 'asc' } }, payments: true, lines: { orderBy: { id: 'asc' } } } as const;
const rupees = (n: number) => `₹${n.toLocaleString('en-IN')}`;

/** Jobs of one vendor: requests that are free to take, and the vendor's own ones. */
@Injectable()
export class VendorJobsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly bookings: AdminBookingsService,
  ) {}

  async list(v: Vendor) {
    const free = await this.free(v);
    const [open, mine] = await Promise.all([
      free ? this.prisma.booking.findMany({ where: free, orderBy: { number: 'desc' }, take: 50, include: shown }) : [],
      this.prisma.booking.findMany({
        where: { vendorId: v.id, awaitingPayment: false }, orderBy: { number: 'desc' }, take: MAX_SHOWN, include: shown,
      }),
    ]);
    return [...open.map(b => jobOf(b, false)), ...mine.map(b => jobOf(b, true))];
  }

  /**
   * Requests nobody has yet, in the vendor's city: a service or spraying that the vendor
   * offers too, a care plan or a project. The first one who accepts gets it.
   */
  private async free(v: Vendor): Promise<Prisma.BookingWhereInput | null> {
    if (!v.active || !v.online || !v.city) {
      return null;
    }
    const items = await this.prisma.vendorItem.findMany({
      where: { vendorId: v.id, available: true, live: { not: Prisma.DbNull }, kind: { in: v.kinds }, baseId: { not: null } },
      select: { kind: true, baseId: true },
    });
    const ids = (kind: string) => items.filter(x => x.kind === kind).map(x => x.baseId!);
    return {
      vendorId: null, cancelled: false, step: 0, direct: false, awaitingPayment: false,
      NOT: { passedBy: { has: v.id } },
      address: { contains: `, ${v.city} - `, mode: 'insensitive' },
      OR: [
        { kind: 'service', itemId: { in: ids('service') } },
        { kind: 'drone', itemId: { in: ids('drone') } },
        ...(v.kinds.includes('service') ? [{ kind: { in: ['amc', 'b2b'] } }] : []),
      ],
    };
  }

  async accept(v: Vendor, number: number) {
    needApproved(v);
    const free = await this.free(v);
    await this.bookings.locked(number, async (tx, b) => {
      if (!isOpen(b) || b.step !== 0 || b.awaitingPayment) {
        throw new ConflictException('This request is no longer open');
      }
      if (b.vendorId === v.id) {
        return this.bookings.advance(tx, b, v.name);
      }
      if (!free || !(await tx.booking.findFirst({ where: { AND: [free, { number }] } }))) {
        throw new ConflictException('Another vendor has taken this request');
      }
      const taken = await this.bookings.save(
        tx, b, await this.bookings.terms(tx, number, v), `${v.name} will take care of this`,
      );
      await this.bookings.advance(tx, taken, v.name);
    });
  }

  /** At the vendor's own price nobody else can do it, so it ends. Otherwise others can take it. */
  async reject(v: Vendor, number: number, reason: string) {
    const free = await this.free(v);
    await this.bookings.locked(number, async (tx, b) => {
      const mine = b.vendorId === v.id;
      if (!mine && (!free || !(await tx.booking.findFirst({ where: { AND: [free, { number }] } })))) {
        throw new NotFoundException('This request was not found');
      }
      if (!isOpen(b) || b.step !== 0 || b.awaitingPayment) {
        throw conflict();
      }
      if (b.direct) {
        await this.bookings.save(tx, b, { cancelled: true }, `${v.name} cannot do it: ${reason}`);
        await this.bookings.release(tx, b);
        return;
      }
      await tx.booking.update({
        where: { number },
        data: {
          passedBy: { push: v.id },
          ...(mine && { vendorId: null, vendorName: null, commission: 0, specialRate: null }),
          events: {
            create: [
              { text: `${v.name} cannot do it: ${reason}`, office: true },
              ...(mine ? [{ text: `${v.name} cannot do it. We are looking for another vendor` }] : []),
            ],
          },
        },
      });
    });
  }

  async step(v: Vendor, number: number, { from, code, damage }: VendorStepDto) {
    let wrong = false;
    await this.bookings.locked(number, async (tx, b) => {
      if (!isOpen(b) || b.step !== from || from === 0) {
        throw conflict();
      }
      const next = b.step + 1;
      if (next < stepsOf(b.kind).length - 1) {
        if (damage && b.kind === 'rental' && next === RETURNED) {
          if (!b.photos.length) {
            throw new BadRequestException('Add a photo of the damage first');
          }
          const change = await this.bookings.addCharge(tx, b, {
            reason: 'Damage', amount: damage.amount, note: damage.text, from: 'deposit',
          });
          return this.bookings.advance(tx, { ...b, ...change }, v.name);
        }
        return this.bookings.advance(tx, b, v.name);
      }

      // The last step: the customer agrees, and the money is settled.
      if (b.kind === 'drone' && !b.photos.length) {
        throw new BadRequestException('Add a photo of the finished work first');
      }
      if (b.kind === 'amc' && (await tx.visit.count({ where: { bookingNumber: number } })) < (b.visitsTotal ?? 0)) {
        throw new BadRequestException('Do all visits first');
      }
      if (b.code) {
        if (b.codeTries >= MAX_TRIES) {
          throw new HttpException('Too many wrong codes. Please call the office', HttpStatus.TOO_MANY_REQUESTS);
        }
        if (b.code !== code) {
          // Saved first; the vendor is told after that.
          wrong = true;
          await tx.booking.update({ where: { number }, data: { codeTries: { increment: 1 } } });
          return;
        }
      }
      const payments = await tx.payment.findMany({ where: { bookingNumber: number } });
      const paid = totalOf(payments, 'received') - totalOf(payments, 'refund');
      const price = b.total - b.deposit;
      if (b.kind === 'rental' && paid > price) {
        throw new BadRequestException(`The office must return the deposit of ${rupees(paid - price)} first. Please call the office`);
      }
      const cash = b.payment === 'Cash' ? price - paid : 0;
      await this.bookings.advance(tx, b, v.name);
      if (cash > 0) {
        await this.bookings.save(tx, b, {}, `Payment of ${rupees(cash)} received`);
        await pay(tx, {
          kind: 'received', amount: cash, method: 'Cash', note: 'Cash taken by the vendor', by: 'Vendor',
          vendorId: v.id, bookingNumber: number,
        });
      }
    }, v.id);
    if (wrong) {
      throw new BadRequestException('Wrong code. Ask the customer for the code in Updates of their app');
    }
  }

  visit(v: Vendor, number: number, body: VisitDto) {
    return this.bookings.visit(number, body, v.id);
  }
  quote(v: Vendor, number: number, body: QuoteDto) {
    return this.bookings.quote(number, body, v.id);
  }
  setPhotos(v: Vendor, number: number, photos: string[]) {
    return this.bookings.locked(number, async (tx, b) => {
      if (!isOpen(b) || b.step < VISITS_RUNNING) {
        throw conflict();
      }
      await tx.booking.update({ where: { number }, data: { photos } });
    }, v.id);
  }
}
