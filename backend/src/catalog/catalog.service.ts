import { Injectable } from '@nestjs/common';
import { today } from '../bookings/rules.js';
import { config } from '../config.js';
import { PrismaService } from '../prisma.service.js';

const asc = 'asc' as const;
const inOrder = { where: { active: true }, orderBy: [{ position: asc }, { id: asc }] };
const hidden = { position: true, active: true, updatedAt: true };

@Injectable()
export class CatalogService {
  constructor(private readonly prisma: PrismaService) {}

  /** Everything the app shows that does not depend on the customer. */
  async get() {
    const db = this.prisma;
    const [services, products, machines, plans, sprays, coupons, vendors, banners, faqs, notices, settings] =
      await Promise.all([
        db.service.findMany({ ...inOrder, omit: hidden }),
        db.product.findMany({ ...inOrder, omit: hidden }),
        db.machine.findMany({ ...inOrder, omit: { ...hidden, vendorId: true, checked: true } }),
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
          where: { active: true },
          orderBy: { createdAt: 'desc' },
          take: 50,
          select: { id: true, name: true, text: true, createdAt: true },
        }),
        db.settings.findUniqueOrThrow({
          where: { id: 1 },
          select: { deliveryFee: true, freeFrom: true, crops: true },
        }),
      ]);
    return {
      services,
      products,
      machines: machines.map(({ rateHour, rateDay, rateWeek, rateMonth, ...machine }) => ({
        ...machine,
        rates: { Hour: rateHour, Day: rateDay, Week: rateWeek, Month: rateMonth },
      })),
      plans,
      sprays,
      coupons,
      vendors,
      banners,
      faqs,
      notices: notices.map(n => ({ ...n, createdAt: n.createdAt.getTime() })),
      settings: { ...settings, ...(config.razorpay && { payOnline: true }) },
    };
  }
}
