import { Injectable } from '@nestjs/common';
import { today } from '../bookings/rules.js';
import { config } from '../config.js';
import { PrismaService } from '../prisma.service.js';
import { serviceOffers, sprayOffers } from '../vendor/offers.js';

const asc = 'asc' as const;
const inOrder = { where: { active: true }, orderBy: [{ position: asc }, { id: asc }] };
const hidden = { position: true, active: true, updatedAt: true };

@Injectable()
export class CatalogService {
  constructor(private readonly prisma: PrismaService) {}

  /** Everything the app shows that does not depend on the customer. */
  async get() {
    const db = this.prisma;
    const withOwn = <T extends object>(own: { item: T }[]) =>
      own.map(({ item }) =>
        Object.fromEntries(Object.entries(item).filter(([key]) => !Object.hasOwn(hidden, key))));
    const [services, products, machines, plans, sprays, coupons, vendors, banners, faqs, notices, settings, ownServices, ownSprays] =
      await Promise.all([
        db.service.findMany({
          ...inOrder, where: { active: true, vendorId: null }, omit: { ...hidden, vendorId: true, available: true },
        }),
        db.product.findMany({
          where: { active: true, OR: [{ vendorId: null }, { vendor: { active: true } }] },
          orderBy: inOrder.orderBy,
          omit: { ...hidden, stock: true },
          include: { vendor: { select: { name: true } } },
        }),
        db.machine.findMany({
          ...inOrder,
          // A suspended vendor's machines are not shown either.
          where: { active: true, OR: [{ vendorId: null }, { vendor: { active: true } }] },
          omit: { ...hidden, vendorId: true, checked: true },
        }),
        db.plan.findMany({ ...inOrder, omit: hidden }),
        db.spray.findMany({ ...inOrder, omit: hidden }),
        db.coupon.findMany({
          where: { active: true, OR: [{ endsOn: null }, { endsOn: { gte: today() } }] },
          orderBy: inOrder.orderBy,
          omit: { ...hidden, id: true },
        }),
        // Nothing private: no mobile number, commission or note.
        db.vendor.findMany({ ...inOrder, select: { id: true, name: true, city: true, kinds: true } }),
        db.banner.findMany({ ...inOrder, omit: hidden }),
        db.faq.findMany({ ...inOrder, select: { id: true, name: true, answer: true } }),
        db.notice.findMany({
          where: { active: true, audience: { in: ['customers', 'everyone'] } },
          orderBy: { createdAt: 'desc' },
          take: 50,
          select: { id: true, name: true, text: true, createdAt: true },
        }),
        db.settings.findUniqueOrThrow({
          where: { id: 1 },
          select: { deliveryFee: true, freeFrom: true, crops: true },
        }),
        serviceOffers(db),
        sprayOffers(db),
      ]);
    return {
      // Own rates of vendors come after the admin's, as services of their own.
      services: [
        ...services,
        // Booked with this vendor only, so the app offers no other one.
        ...withOwn(ownServices).map((item, i) => ({
          ...item, seller: { id: ownServices[i].vendor.id, name: ownServices[i].vendor.name },
        })),
      ],
      products: products.map(({ vendor, vendorId, ...product }) =>
        vendor
          ? {
              ...product,
              about: `${product.about.replace(/([^.!?])\s*$/, '$1.')} Sold by ${vendor.name}.`,
              // An order has products of one seller only.
              seller: { id: vendorId, name: vendor.name },
            }
          : product),
      machines: machines.map(({ rateHour, rateDay, rateWeek, rateMonth, ...machine }) => ({
        ...machine,
        rates: { Hour: rateHour, Day: rateDay, Week: rateWeek, Month: rateMonth },
      })),
      plans,
      sprays: [...sprays, ...withOwn(ownSprays)],
      coupons,
      vendors,
      banners,
      faqs,
      notices: notices.map(n => ({ ...n, createdAt: n.createdAt.getTime() })),
      settings: { ...settings, ...(config.razorpay && { payOnline: true }) },
    };
  }
}
