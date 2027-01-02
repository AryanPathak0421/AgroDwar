import { randomBytes } from 'node:crypto';
import { stat } from 'node:fs/promises';
import {
  BadRequestException, ConflictException, Injectable, NotFoundException, type Type,
} from '@nestjs/common';
import { ACCEPTED, RETURNED } from '../bookings/machines.js';
import { codeOf, stepsOf } from '../bookings/rules.js';
import { Prisma, type Vendor, type VendorItem } from '../generated/prisma/client.js';
import { FILE, PRIVATE, storePhoto, UPLOADS } from '../photos.js';
import { PrismaService } from '../prisma.service.js';
import { check } from '../validation.js';
import { done, lockVendor, shared, vendorMoney } from './money.js';
import { needApproved } from './jobs.js';
import { papersFor, vendorStatus } from './rules.js';
import { VendorJobsService } from './vendor-jobs.service.js';
import {
  MachineItemDto, type PayDetailsDto, ProductItemDto, type ProfileDto, RateDto, ServiceItemDto, type WithdrawDto,
} from './vendor.dto.js';

type Db = Prisma.TransactionClient;
const MAX_SHOWN = 200;
const MAX_ITEMS = 300;
const forVendors = { active: true, audience: { in: ['vendors', 'everyone'] } };
const rupees = (n: number) => `₹${n.toLocaleString('en-IN')}`;

/** Items with what customers see now: admins can edit products and machines too. */
export async function withRows<T extends VendorItem>(db: Db, items: T[]) {
  const ids = items.map(x => x.id);
  const [services, products, machines] = await Promise.all([
    db.service.findMany({ where: { id: { in: ids } } }),
    db.product.findMany({ where: { id: { in: ids } } }),
    db.machine.findMany({ where: { id: { in: ids } } }),
  ]);
  return items.map(x => {
    const service = services.find(s => s.id === x.id);
    const product = products.find(p => p.id === x.id);
    const machine = machines.find(m => m.id === x.id);
    return {
      ...x,
      available: product ? !product.soldOut : machine ? machine.available : x.available,
      stock: product?.stock ?? null,
      /** The admin took it out of the app. */
      hidden: product ? !product.active : machine ? !machine.active : service ? !service.active : false,
    };
  });
}

@Injectable()
export class VendorService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly jobs: VendorJobsService,
  ) {}

  /** Everything the vendor app shows. Every call answers with this, so the app always has the latest. */
  async state(vendorId: string) {
    const db = this.prisma;
    const v = await db.vendor.findUniqueOrThrow({ where: { id: vendorId } });
    const [
      settings, items, services, sprays, jobs, [money], finished, payments, withdrawals, notices, unseen, news, unseenNews, categories, ledger,
    ] =
      await Promise.all([
        db.settings.findUniqueOrThrow({ where: { id: 1 } }),
        db.vendorItem.findMany({ where: { vendorId }, orderBy: { requestedAt: 'desc' } }).then(x => withRows(db, x)),
        db.service.findMany({ where: { active: true, vendorId: null }, orderBy: [{ position: 'asc' }, { id: 'asc' }] }),
        db.spray.findMany({ where: { active: true }, orderBy: [{ position: 'asc' }, { id: 'asc' }] }),
        this.jobs.list(v),
        vendorMoney(db, vendorId),
        db.booking.findMany({
          where: { vendorId, AND: [done] },
          orderBy: { number: 'desc' },
          include: { lines: true },
        }),
        db.payment.findMany({ where: { vendorId }, orderBy: { id: 'desc' }, take: MAX_SHOWN }),
        db.withdrawal.findMany({ where: { vendorId }, orderBy: { id: 'desc' }, take: MAX_SHOWN }),
        db.vendorNotice.findMany({ where: { vendorId }, orderBy: { id: 'desc' }, take: 100 }),
        db.vendorNotice.count({ where: { vendorId, id: { gt: v.seenNotice } } }),
        // Broadcasts are for approved vendors.
        v.active ? db.notice.findMany({ where: forVendors, orderBy: { createdAt: 'desc' }, take: 50 }) : [],
        v.active ? db.notice.count({ where: { ...forVendors, createdAt: { gt: v.newsSeenAt } } }) : 0,
        db.category.findMany({ where: { active: true }, orderBy: [{ position: 'asc' }, { id: 'asc' }] }),
        db.ledgerEntry.findMany({
          where: { vendorId, type: { not: 'subscription' }, OR: [{ wallet: { not: 0 } }, { owed: { not: 0 } }] },
          orderBy: { id: 'desc' }, take: MAX_SHOWN,
        }),
      ]);
    // What was left after each entry, from the newest back.
    let { wallet, owed } = money;
    const entries = ledger.map(e => {
      const row = {
        id: e.id, type: e.type, text: e.text, wallet: e.wallet, owed: e.owed, at: e.at.getTime(),
        bookingId: e.bookingNumber && codeOf(e.bookingNumber), walletAfter: wallet, owedAfter: owed,
      };
      wallet -= e.wallet;
      owed -= e.owed;
      return row;
    });
    return {
      mobile: v.mobile,
      status: vendorStatus(v),
      reason: v.rejected,
      profile: {
        ownerName: v.ownerName, name: v.name, kinds: v.kinds, address: v.address, city: v.city, pin: v.pin,
        radius: v.radius, days: v.days, opens: v.opens, closes: v.closes, papers: v.papers,
        holder: v.holder, account: v.account, ifsc: v.ifsc, gst: v.gst,
      },
      payTo: { holder: v.holder, account: v.account, ifsc: v.ifsc, mobile: v.payMobile || v.mobile, upi: v.upi, qr: v.qr },
      askedKinds: v.askedKinds,
      checking: v.active && (!v.checked || v.askedKinds.length > 0),
      online: v.online,
      commission: v.specialRate ?? settings.vendorCommission,
      /** Agreed with this vendor, in place of the percents of the categories. */
      specialRate: v.specialRate,
      categories: categories.map(c => ({ kind: c.kind, name: c.name, commission: v.specialRate ?? c.commission })),
      minWithdrawal: settings.minWithdrawal,
      maxOwed: settings.maxOwed,
      choices: {
        service: services.map(({ id, name, group, price, unit, about, photo }) => ({ id, name, group, price, unit, about, photo })),
        drone: sprays.map(({ id, name, rate, about }) => ({
          id, name, group: 'Drone spraying', price: rate, unit: 'per acre', about, photo: null,
        })),
      },
      items: items.map(x => ({
        id: x.id, kind: x.kind, baseId: x.baseId, data: x.data, live: x.live, status: x.status, reason: x.reason,
        available: x.available, hidden: x.hidden, stock: x.stock,
      })),
      jobs,
      money: {
        // Below zero in apps of before, which knew one number only.
        balance: money.wallet - money.owed, wallet: money.wallet, owed: money.owed, blocked: money.blocked, available: money.available, waiting: money.waiting, requested: money.requested,
        earned: money.earned, paid: money.paid,
      },
      /** For the sales report. */
      finished: finished.map(b => ({
        id: codeOf(b.number), kind: b.kind, title: b.title, at: (b.doneAt ?? b.createdAt).getTime(),
        gross: shared(b).vendor + shared(b).commission, commission: shared(b).commission,
      })),
      ledger: entries,
      payments: payments.map(p => ({
        id: p.id, kind: p.kind, amount: p.amount, method: p.method, note: p.by === 'Vendor' ? '' : p.note,
        at: p.at.getTime(), bookingId: p.bookingNumber && codeOf(p.bookingNumber),
      })),
      withdrawals: withdrawals.map(w => ({
        id: w.id, amount: w.amount, status: w.status, reason: w.reason, account: w.account.slice(-4), upi: w.upi, at: w.createdAt.getTime(),
      })),
      notices: [
        ...notices.map(n => ({
          id: n.id, title: null, text: n.text, at: n.at.getTime(), bookingId: n.bookingNumber && codeOf(n.bookingNumber),
        })),
        ...news.map(n => ({ id: n.id, title: n.name, text: n.text, at: n.createdAt.getTime(), bookingId: null })),
      ].sort((x, y) => y.at - x.at),
      unseen: unseen + unseenNews,
    };
  }

  /* ---------- Profile ---------- */

  async saveProfile(v: Vendor, { kinds, papers, ...rest }: ProfileDto) {
    if (v.active && v.approvedAt === null) {
      // Approved before vendors could register; from now on changes are checked like for the others.
      v.approvedAt = new Date();
    }
    const own = (v.papers ?? {}) as Record<string, string>;
    const sent: Record<string, string> = {};
    for (const paper of papersFor(kinds)) {
      const name = papers[paper.id];
      if (!name) {
        throw new BadRequestException(`Add a photo: ${paper.title}`);
      }
      if (name !== own[paper.id] && !(FILE.test(name) && (await stat(`${PRIVATE}/${name}`).catch(() => null)))) {
        throw new BadRequestException(`Add the photo again: ${paper.title}`);
      }
      sent[paper.id] = name;
    }
    const newPaper = Object.entries(sent).some(([id, name]) => own[id] !== name);
    const more = kinds.some(k => !v.kinds.includes(k));
    await this.prisma.$transaction(async tx => {
      await tx.vendor.update({
        where: { id: v.id },
        data: {
          ...rest,
          papers: { ...own, ...sent },
          ...(v.active
            ? {
                approvedAt: v.approvedAt,
                // An approved vendor goes on working while an admin looks at the change.
                ...(more ? { askedKinds: kinds } : { kinds, askedKinds: [] }),
                ...(newPaper && { checked: false }),
                ...((more || newPaper) && { submittedAt: new Date() }),
              }
            : { kinds, checked: false, rejected: null, submittedAt: new Date() }),
        },
      });
      await tx.machine.updateMany({ where: { vendorId: v.id, owner: { not: rest.name } }, data: { owner: rest.name } });
    });
  }
  async savePaper(photo: unknown) {
    return { paper: await storePhoto(photo, PRIVATE) };
  }
  async savePhoto(photo: unknown) {
    return { photo: `/photos/${await storePhoto(photo, UPLOADS)}` };
  }
  ownPaper(v: Vendor, name: string) {
    if (name !== v.qr && !Object.values(v.papers as Record<string, string>).includes(name)) {
      throw new NotFoundException('This photo was not found');
    }
    return name;
  }

  /** Where the money goes. */
  async savePayDetails(v: Vendor, { mobile, qr, ...rest }: PayDetailsDto) {
    if (!rest.account && !rest.upi) {
      throw new BadRequestException('Enter a bank account or a UPI ID');
    }
    if (rest.account && !rest.ifsc) {
      throw new BadRequestException('IFSC has 11 letters and numbers, such as ABCD0123456');
    }
    if (qr && qr !== v.qr && !(FILE.test(qr) && (await stat(`${PRIVATE}/${qr}`).catch(() => null)))) {
      throw new BadRequestException('Add the photo of the QR code again');
    }
    return this.prisma.vendor.update({ where: { id: v.id }, data: { ...rest, payMobile: mobile, qr } });
  }

  async setOnline(v: Vendor, online: boolean) {
    needApproved(v);
    await this.prisma.vendor.update({ where: { id: v.id }, data: { online } });
  }
  async readNotices(v: Vendor) {
    const newest = await this.prisma.vendorNotice.findFirst({ where: { vendorId: v.id }, orderBy: { id: 'desc' } });
    await this.prisma.vendor.update({ where: { id: v.id }, data: { seenNotice: newest?.id ?? 0, newsSeenAt: new Date() } });
  }

  /* ---------- What the vendor offers ---------- */

  async addItem(v: Vendor, kind: string, body: unknown) {
    needApproved(v);
    if (!v.kinds.includes(kind)) {
      throw new BadRequestException('Add this kind of work in your profile first');
    }
    if ((await this.prisma.vendorItem.count({ where: { vendorId: v.id } })) >= MAX_ITEMS) {
      throw new BadRequestException(`You can offer up to ${MAX_ITEMS} things`);
    }
    const { baseId, name, data } = await this.read(kind, body);
    const words = name.toLowerCase().replace(/[^a-z0-9]+/g, '-').slice(0, 40).replace(/^-|-$/g, '');
    try {
      await this.prisma.vendorItem.create({
        data: { id: `${words || 'item'}-${randomBytes(5).toString('hex')}`, vendorId: v.id, kind, baseId, data },
      });
    } catch (error) {
      if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === 'P2002') {
        throw new ConflictException('You offer this already. Change the rate there');
      }
      throw error;
    }
  }

  /** What was approved stays in the app until the change is approved too. Stock counts at once. */
  async changeItem(v: Vendor, id: string, body: unknown) {
    needApproved(v);
    const item = await this.mine(v, id);
    const { data } = await this.read(item.kind, { ...(body as object), ...(item.baseId && { baseId: item.baseId }) });
    const { stock, ...next } = data as Record<string, unknown>;
    const { stock: _, ...live } = (item.live ?? {}) as Record<string, unknown>;
    const same = Object.keys(next).every(key => JSON.stringify(next[key]) === JSON.stringify(live[key]));
    await this.prisma.$transaction(async tx => {
      if (item.kind === 'order') {
        const product = await tx.product.findUnique({ where: { id } });
        if (product && product.stock !== stock) {
          await tx.product.update({
            where: { id },
            // New pieces bring it back; a product that was switched off with pieces left stays off.
            data: { stock: stock as number, soldOut: stock === 0 || (product.soldOut && product.stock !== 0) },
          });
        }
      }
      await tx.vendorItem.update({
        where: { id },
        data: same
          ? { data, status: 'approved', reason: null }
          : { data, status: 'pending', reason: null, requestedAt: new Date() },
      });
    });
  }

  async setAvailable(v: Vendor, id: string, available: boolean) {
    const item = await this.mine(v, id);
    if (item.kind === 'order') {
      const product = await this.prisma.product.findUnique({ where: { id } });
      if (available && product?.stock === 0) {
        throw new BadRequestException('Add the pieces in stock first');
      }
      await this.prisma.product.updateMany({ where: { id }, data: { soldOut: !available } });
    } else if (item.kind === 'rental') {
      await this.notOnRent(id, [ACCEPTED, RETURNED - 1]);
      await this.prisma.machine.updateMany({ where: { id }, data: { available } });
    } else {
      await this.prisma.$transaction([
        this.prisma.vendorItem.update({ where: { id }, data: { available } }),
        this.prisma.service.updateMany({ where: { id, vendorId: v.id }, data: { available } }),
      ]);
    }
  }

  async removeItem(v: Vendor, id: string) {
    const item = await this.mine(v, id);
    if (item.kind === 'rental') {
      await this.notOnRent(id, [0, stepsOf('rental').length - 2]);
    }
    await this.prisma.$transaction([
      this.prisma.vendorItem.delete({ where: { id } }),
      this.prisma.product.deleteMany({ where: { id, vendorId: v.id } }),
      this.prisma.machine.deleteMany({ where: { id, vendorId: v.id } }),
      this.prisma.service.deleteMany({ where: { id, vendorId: v.id } }),
    ]);
  }

  private async notOnRent(id: string, [gte, lte]: [number, number]) {
    const rental = await this.prisma.booking.findFirst({
      where: { kind: 'rental', itemId: id, cancelled: false, step: { gte, lte } },
    });
    if (rental) {
      throw new ConflictException(`Finish ${codeOf(rental.number)} first, it is a rental of this machine`);
    }
  }
  private async mine(v: Vendor, id: string) {
    const item = await this.prisma.vendorItem.findFirst({ where: { id, vendorId: v.id } });
    if (!item) {
      throw new NotFoundException('This was not found. It may have been deleted');
    }
    return item;
  }

  private async read(kind: string, body: unknown): Promise<{ baseId?: string; name: string; data: Prisma.InputJsonObject }> {
    if (kind === 'service' && !(body as { baseId?: unknown } | null)?.baseId) {
      const row = await check(ServiceItemDto, body);
      return { name: row.name, data: { ...row } as unknown as Prisma.InputJsonObject };
    }
    if (kind === 'service' || kind === 'drone') {
      const { baseId, price } = await check(RateDto, body);
      const where = { id: baseId, active: true };
      const base = kind === 'service'
        ? await this.prisma.service.findFirst({ where: { ...where, vendorId: null } })
        : await this.prisma.spray.findFirst({ where });
      if (!base) {
        throw new ConflictException('The office does not offer this any more. Choose another one');
      }
      return { baseId, name: base.name, data: { price } };
    }
    if (kind !== 'order' && kind !== 'rental') {
      throw new NotFoundException('This kind does not exist');
    }
    const row = await check<ProductItemDto | MachineItemDto>(
      (kind === 'order' ? ProductItemDto : MachineItemDto) as Type<ProductItemDto | MachineItemDto>, body,
    );
    if (row instanceof ProductItemDto && row.mrp < row.price) {
      throw new BadRequestException('MRP cannot be lower than the price');
    }
    return { name: row.name, data: { ...row } as unknown as Prisma.InputJsonObject };
  }

  /* ---------- Money ---------- */

  async withdraw(before: Vendor, { amount, details }: WithdrawDto) {
    const v = details ? await this.savePayDetails(before, details) : before;
    return this.prisma.$transaction(async tx => {
      await lockVendor(tx, v.id);
      const { minWithdrawal } = await tx.settings.findUniqueOrThrow({ where: { id: 1 } });
      if (amount < minWithdrawal) {
        throw new BadRequestException(`Ask for ${rupees(minWithdrawal)} or more`);
      }
      if (!v.account && !v.upi) {
        throw new BadRequestException('Add your bank account or UPI ID first');
      }
      const [{ available, blocked, owed }] = await vendorMoney(tx, v.id);
      if (blocked) {
        throw new BadRequestException(`Pay your commission of ${rupees(owed)} to the office first`);
      }
      if (amount > available) {
        throw new BadRequestException(`You can ask for up to ${rupees(available)}`);
      }
      const { holder, account, ifsc, upi, qr } = v;
      const last = await tx.withdrawal.findFirst({ where: { vendorId: v.id, status: 'paid' }, orderBy: { id: 'desc' } });
      await tx.withdrawal.create({
        data: {
          vendorId: v.id, amount, holder, account, ifsc, upi, qr, mobile: v.payMobile || v.mobile,
          // The office looks twice when the money goes somewhere else than last time.
          changed: !!last && (last.account !== account || last.ifsc !== ifsc || last.upi !== upi || last.qr !== qr),
        },
      });
    });
  }
}
