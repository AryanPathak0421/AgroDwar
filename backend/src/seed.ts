// Adds the starting catalog. Rows that are already there keep their changes.
import { readFileSync } from 'node:fs';
import { PrismaPg } from '@prisma/adapter-pg';
import { config } from './config.js';
import { PrismaClient } from './generated/prisma/client.js';

const { services, products, machines, plans, sprays, coupons, banners, faqs, settings } = JSON.parse(readFileSync('prisma/catalog.json', 'utf8'));
const placed = (rows: any[]) => rows.map((row, i) => ({ ...row, position: (i + 1) * 10 }));

const prisma = new PrismaClient({
  adapter: new PrismaPg({ connectionString: config.databaseUrl }),
});
const skipDuplicates = true;
const added = await prisma.$transaction([
  prisma.service.createMany({ data: placed(services), skipDuplicates }),
  prisma.product.createMany({ data: placed(products), skipDuplicates }),
  prisma.machine.createMany({
    data: placed(machines).map(({ rates, ...machine }) => ({
      ...machine,
      rateHour: rates.Hour,
      rateDay: rates.Day,
      rateWeek: rates.Week,
      rateMonth: rates.Month,
    })),
    skipDuplicates,
  }),
  prisma.plan.createMany({ data: placed(plans), skipDuplicates }),
  prisma.spray.createMany({ data: placed(sprays), skipDuplicates }),
  prisma.coupon.createMany({
    data: placed(coupons).map(c => ({ ...c, id: c.name.toLowerCase() })),
    skipDuplicates,
  }),
  prisma.banner.createMany({ data: placed(banners), skipDuplicates }),
  prisma.faq.createMany({ data: placed(faqs), skipDuplicates }),
  prisma.settings.createMany({ data: [{ id: 1, ...settings }], skipDuplicates }),
]);
await prisma.$disconnect();
console.log(`Catalog: ${added.reduce((sum, a) => sum + a.count, 0)} new rows`);
