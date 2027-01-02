import { BadRequestException, ConflictException, Injectable, NotFoundException } from '@nestjs/common';
import { codeOf, statusOf } from '../bookings/rules.js';
import { Prisma } from '../generated/prisma/client.js';
import { PrismaService } from '../prisma.service.js';
import { needCategory } from '../finance/categories.js';
import { pay } from '../finance/ledger.js';
import { lockVendor, OPEN, vendorMoney } from '../vendor/money.js';
import { asksAgain, PAPERS, papersFor, tell, type VendorStatus, vendorStatus, whereStatus } from '../vendor/rules.js';
import type { MachineItemDto, ProductItemDto, ServiceItemDto } from '../vendor/vendor.dto.js';
import { withRows } from '../vendor/vendor.service.js';
import { PAGE } from './admin-bookings.service.js';
import type { Area } from './roles.js';
import type {
  DecidedDto, ItemDecisionDto, PayinDto, VendorDecisionDto, VendorsDto, WithdrawalDecisionDto,
} from './admin-vendors.dto.js';

type Tx = Prisma.TransactionClient;
const rupees = (n: number) => `₹${n.toLocaleString('en-IN')}`;
const changed = () => new ConflictException('This has changed meanwhile. Please look at it again');
const short = { select: { id: true, name: true, mobile: true, city: true } } as const;

/** Vendors like restaurants in a delivery app: registration, what they offer, and payouts. */
@Injectable()
export class AdminVendorsService {
  constructor(private readonly prisma: PrismaService) {}

  async list({ state, q, page }: VendorsDto) {
    const where: Prisma.VendorWhereInput = {
      AND: [
        state === 'review'
          ? { OR: [whereStatus.review, asksAgain] }
          : state ? whereStatus[state as VendorStatus] : {},
        q ? { OR: [{ name: { contains: q, mode: 'insensitive' } }, { ownerName: { contains: q, mode: 'insensitive' } }, { city: { contains: q, mode: 'insensitive' } }, { mobile: { contains: q } }] } : {},
      ],
    };
    const [total, rows, waiting] = await Promise.all([
      this.prisma.vendor.count({ where }),
      this.prisma.vendor.findMany({
        where, orderBy: [{ submittedAt: { sort: 'desc', nulls: 'last' } }, { id: 'desc' }], skip: page * PAGE, take: PAGE,
        include: { _count: { select: { items: true, bookings: true } } },
      }),
      this.prisma.vendor.count({ where: { OR: [whereStatus.review, asksAgain] } }),
    ]);
    return {
      total,
      waiting,
      rows: rows.map(v => ({
        id: v.id, name: v.name, ownerName: v.ownerName, mobile: v.mobile, city: v.city, kinds: v.kinds,
        specialRate: v.specialRate, online: v.active && v.online, status: vendorStatus(v), asksAgain: this.again(v),
        items: v._count.items, bookings: v._count.bookings, submittedAt: v.submittedAt,
      })),
    };
  }

  /** Bank details and money only for those who work with money. */
  async one(id: string, areas: readonly Area[]) {
    const v = await this.prisma.vendor.findUnique({
      where: { id },
      include: {
        items: { orderBy: { requestedAt: 'desc' } },
        bookings: { orderBy: { number: 'desc' }, take: 20 },
        withdrawals: { orderBy: { id: 'desc' }, take: 20 },
      },
    });
    if (!v) {
      throw new NotFoundException('This vendor was not found');
    }
    const [[money], items] = await Promise.all([vendorMoney(this.prisma, id), this.named(v.items)]);
    const papers = v.papers as Record<string, string>;
    const { bookings, items: _, seenNotice: __, withdrawals, holder, account, ifsc, upi, qr, payMobile, ...rest } = v;
    const finance = areas.includes('money');
    return {
      ...rest,
      ...(finance && { holder, account, ifsc, upi, qr, payMobile, withdrawals }),
      status: vendorStatus(v),
      asksAgain: this.again(v),
      papers: PAPERS.filter(p => areas.includes('vendors') && papers[p.id]).map(p => ({ id: p.id, title: p.title, file: papers[p.id] })),
      missing: papersFor([...v.kinds, ...v.askedKinds]).filter(p => !papers[p.id]).map(p => p.title),
      items,
      money: finance ? money : null,
      bookings: bookings.map(b => ({
        number: b.number, id: codeOf(b.number), title: b.title, status: statusOf(b), total: b.total, createdAt: b.createdAt,
      })),
    };
  }

  async decide(id: string, { decision, reason, specialRate, updatedAt }: VendorDecisionDto, areas: readonly Area[]) {
    await this.prisma.$transaction(async tx => {
      await lockVendor(tx, id);
      const v = await tx.vendor.findUnique({ where: { id } });
      if (!v) {
        throw new NotFoundException('This vendor was not found');
      }
      if (v.updatedAt.getTime() !== new Date(updatedAt).getTime()) {
        throw changed();
      }
      if (decision === 'approve') {
        if (!v.name || !v.city || !v.kinds.length) {
          throw new BadRequestException('This vendor has not filled the profile yet');
        }
        await tx.vendor.update({
          where: { id },
          data: {
            active: true, checked: true, rejected: null, specialRate, askedKinds: [],
            kinds: v.askedKinds.length ? v.askedKinds : v.kinds,
            approvedAt: v.approvedAt ?? new Date(),
          },
        });
        return tell(tx, id, v.active ? 'Your changes are approved' : 'Your account is approved. Go online to get requests');
      }
      if (!reason) {
        throw new BadRequestException('Write the reason. The vendor sees it');
      }
      if (decision === 'reject' && v.active) {
        // The change is refused; what was approved before goes on.
        if (!this.again(v)) {
          throw new BadRequestException('Nothing is waiting here. Suspend this vendor instead');
        }
        await tx.vendor.update({ where: { id }, data: { askedKinds: [], checked: true } });
        return tell(tx, id, `Your changes are refused: ${reason}`);
      }
      await tx.vendor.update({
        where: { id },
        data: { active: false, online: false, rejected: decision === 'reject' ? reason : null },
      });
      return tell(tx, id, `Your account is ${decision === 'reject' ? 'refused' : 'suspended'}: ${reason}`);
    });
    return this.one(id, areas);
  }
  /** For new bookings. */
  async setCommission(id: string, specialRate: number | null, areas: readonly Area[]) {
    await this.prisma.vendor.updateMany({ where: { id }, data: { specialRate } });
    return this.one(id, areas);
  }

  private again(v: { active: boolean; submittedAt: Date | null; checked: boolean; askedKinds: string[] }) {
    return v.active && !!v.submittedAt && (!v.checked || v.askedKinds.length > 0);
  }

  /* ---------- What vendors offer ---------- */

  async items({ state, page }: DecidedDto) {
    const where = state ? { status: state } : {};
    const [total, rows] = await Promise.all([
      this.prisma.vendorItem.count({ where }),
      this.prisma.vendorItem.findMany({
        where, orderBy: [{ requestedAt: 'desc' }, { id: 'desc' }], skip: page * PAGE, take: PAGE, include: { vendor: short },
      }),
    ]);
    return { total, rows: await this.named(rows) };
  }
  /** With the name and the admin's own price of the service or spraying. */
  private async named<T extends Parameters<typeof withRows>[1][number]>(items: T[]) {
    const ids = items.flatMap(x => x.baseId ?? []);
    const [services, sprays, rows] = await Promise.all([
      this.prisma.service.findMany({ where: { id: { in: ids } } }),
      this.prisma.spray.findMany({ where: { id: { in: ids } } }),
      withRows(this.prisma, items),
    ]);
    return rows.map(x => {
      const service = x.kind === 'service' ? services.find(s => s.id === x.baseId) : undefined;
      const spray = x.kind === 'drone' ? sprays.find(s => s.id === x.baseId) : undefined;
      return {
        ...x,
        name: service?.name ?? spray?.name ?? (x.data as { name?: string }).name ?? 'No longer offered',
        base: service ? { price: service.price, unit: service.unit } : spray ? { price: spray.rate, unit: 'per acre' } : null,
      };
    });
  }

  async decideItem(id: string, { approve, reason, updatedAt, km }: ItemDecisionDto) {
    await this.prisma.$transaction(async tx => {
      await tx.$queryRaw`SELECT 1 FROM "VendorItem" WHERE id = ${id} FOR UPDATE`;
      const item = await tx.vendorItem.findUnique({ where: { id }, include: { vendor: true } });
      if (!item) {
        throw new NotFoundException('The vendor has deleted this');
      }
      if (item.status !== 'pending' || item.updatedAt.getTime() !== new Date(updatedAt).getTime()) {
        throw changed();
      }
      if (!approve && !reason) {
        throw new BadRequestException('Write the reason. The vendor sees it');
      }
      await tx.vendorItem.update({
        where: { id },
        data: approve
          ? { status: 'approved', reason: null, live: item.data as Prisma.InputJsonValue }
          : { status: 'rejected', reason },
      });
      const [{ name }] = await this.named([item]);
      if (approve) {
        await this.publish(tx, item, km);
      }
      await tell(tx, item.vendorId, approve ? `${name} is approved. Customers can see it` : `${name} is refused: ${reason}`);
    });
    return { ok: true };
  }

  /** Products and machines become a row of the catalog, with the same id. */
  private async publish(
    tx: Tx, { id, kind, baseId, data, vendorId, vendor }: Prisma.VendorItemGetPayload<{ include: { vendor: true } }>, km?: number,
  ) {
    // A category the vendor has thought of is made with the percent of the settings.
    const category = async (name: string) => (await needCategory(tx, kind, name)).name;
    if (kind === 'service' && !baseId) {
      const d = data as unknown as ServiceItemDto;
      const row = {
        name: d.name, group: await category(d.group), price: d.price, unit: d.unit, about: d.about, includes: d.includes, photo: d.photo,
      };
      const last = await tx.service.aggregate({ _max: { position: true } });
      await tx.service.upsert({
        where: { id },
        update: row,
        create: { ...row, id, vendorId, position: (last._max.position ?? 0) + 10 },
      });
    } else if (kind === 'order') {
      const { stock, name, note, group, price, mrp, about, photo } = data as unknown as ProductItemDto;
      const row = { name, note, group: await category(group), price, mrp, about, photo };
      const last = await tx.product.aggregate({ _max: { position: true } });
      await tx.product.upsert({
        where: { id },
        update: row,
        // Nobody has rated it yet. The stock is the vendor's to change from now on.
        create: { ...row, id, vendorId, stock, soldOut: stock === 0, rating: 0, position: (last._max.position ?? 0) + 10 },
      });
    } else if (kind === 'rental') {
      const d = data as unknown as MachineItemDto;
      const row = {
        name: d.name, group: await category(d.group), photo: d.photo, rateHour: d.rateHour, rateDay: d.rateDay, rateWeek: d.rateWeek,
        rateMonth: d.rateMonth, minHours: d.minHours, driver: d.driver, delivery: d.delivery, deposit: d.deposit,
        specs: d.specs, owner: vendor.name, checked: true, km,
      };
      const last = await tx.machine.aggregate({ _max: { position: true } });
      await tx.machine.upsert({
        where: { id },
        update: row,
        create: { ...row, id, vendorId, km: km ?? 0, position: (last._max.position ?? 0) + 10 },
      });
    }
  }

  /* ---------- Payouts ---------- */

  async withdrawals({ state, page }: DecidedDto) {
    const where = state === 'open' ? { status: { in: OPEN } } : state ? { status: state } : {};
    const [total, rows, waiting, vendors] = await Promise.all([
      this.prisma.withdrawal.count({ where }),
      this.prisma.withdrawal.findMany({
        where, orderBy: { id: 'desc' }, skip: page * PAGE, take: PAGE, include: { vendor: short, payment: true },
      }),
      this.prisma.withdrawal.aggregate({ where: { status: { in: OPEN } }, _sum: { amount: true }, _count: true }),
      vendorMoney(this.prisma),
    ]);
    return { total, rows, waiting: { count: waiting._count, amount: waiting._sum.amount ?? 0 }, vendors };
  }

  /** It is right and will be paid; the money is still to be sent. */
  async approveWithdrawal(id: number) {
    await this.prisma.$transaction(async tx => {
      const { count } = await tx.withdrawal.updateMany({ where: { id, status: 'pending' }, data: { status: 'approved' } });
      const w = await tx.withdrawal.findUnique({ where: { id } });
      if (!w) {
        throw new NotFoundException('This request was not found');
      }
      if (!count) {
        throw new ConflictException('This request was already answered');
      }
      await tell(tx, w.vendorId, `Payout of ${rupees(w.amount)} is approved. The money is on its way`);
    });
    return { ok: true };
  }

  /** Writes down that the money was sent; it moves none itself. */
  async decideWithdrawal(id: number, { pay: sent, method, reference, reason }: WithdrawalDecisionDto, by: string) {
    await this.prisma.$transaction(async tx => {
      const found = await tx.withdrawal.findUnique({ where: { id } });
      if (!found) {
        throw new NotFoundException('This request was not found');
      }
      await lockVendor(tx, found.vendorId);
      const w = await tx.withdrawal.findUniqueOrThrow({ where: { id } });
      if (!OPEN.includes(w.status)) {
        throw new ConflictException('This request was already answered');
      }
      const answered = { where: { id }, data: { decidedAt: new Date() } };
      if (!sent) {
        if (!reason) {
          throw new BadRequestException('Write the reason. The vendor sees it');
        }
        await tx.withdrawal.update({ ...answered, data: { ...answered.data, status: 'rejected', reason } });
        return tell(tx, w.vendorId, `Payout of ${rupees(w.amount)} is refused: ${reason}`);
      }
      if (!method || !reference) {
        throw new BadRequestException('Enter how it was paid and the transaction number');
      }
      const [{ wallet }] = await vendorMoney(tx, w.vendorId);
      if (w.amount > wallet) {
        throw new BadRequestException(`Only ${rupees(Math.max(0, wallet))} is left in the wallet of this vendor`);
      }
      const payment = await pay(tx, {
        kind: 'payout', amount: w.amount, method, note: reference, by, vendorId: w.vendorId,
      });
      await tx.withdrawal.update({ ...answered, data: { ...answered.data, status: 'paid', paymentId: payment.id } });
      return tell(tx, w.vendorId, `${rupees(w.amount)} was sent to you by ${method}. Number: ${reference}`);
    });
    return { ok: true };
  }

  /** Commission of cash jobs that a vendor has handed in. */
  async payin(vendorId: string, { amount, method, note }: PayinDto, by: string) {
    await this.prisma.$transaction(async tx => {
      await lockVendor(tx, vendorId);
      const [money] = await vendorMoney(tx, vendorId);
      if (!money || amount > money.owed) {
        throw new BadRequestException('This is more than the vendor owes');
      }
      await pay(tx, { kind: 'payin', amount, method, note, by, vendorId });
      await tell(tx, vendorId, `The office received ${rupees(amount)} from you`);
    });
    return { ok: true };
  }
}
