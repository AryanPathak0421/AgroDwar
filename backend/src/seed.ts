// Fills empty tables with the starting catalog. A table with rows is left alone, so what an
// admin changed stays changed and what was deleted stays deleted.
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
/** The rows, or none when the table has some already. */
const fresh = async <T>(table: { count(): Promise<number> }, rows: T[]) => ((await table.count()) ? [] : rows);
const added = await prisma.$transaction([
  prisma.service.createMany({ data: await fresh(prisma.service, placed(services)), skipDuplicates }),
  prisma.product.createMany({ data: await fresh(prisma.product, placed(products)), skipDuplicates }),
  prisma.machine.createMany({
    data: (await fresh(prisma.machine, placed(machines))).map(({ rates, ...machine }) => ({
      ...machine,
      rateHour: rates.Hour,
      rateDay: rates.Day,
      rateWeek: rates.Week,
      rateMonth: rates.Month,
    })),
    skipDuplicates,
  }),
  prisma.plan.createMany({ data: await fresh(prisma.plan, placed(plans)), skipDuplicates }),
  prisma.spray.createMany({ data: await fresh(prisma.spray, placed(sprays)), skipDuplicates }),
  prisma.coupon.createMany({
    data: (await fresh(prisma.coupon, placed(coupons))).map(c => ({ ...c, id: c.name.toLowerCase() })),
    skipDuplicates,
  }),
  prisma.banner.createMany({ data: await fresh(prisma.banner, placed(banners)), skipDuplicates }),
  prisma.faq.createMany({ data: await fresh(prisma.faq, placed(faqs)), skipDuplicates }),
  prisma.settings.createMany({ data: [{ id: 1, ...settings }], skipDuplicates }),
]);
await prisma.$disconnect();
console.log(`Catalog: ${added.reduce((sum, a) => sum + a.count, 0)} new rows`);
