import type { Prisma } from '../generated/prisma/client.js';

type Db = Prisma.TransactionClient;
/** Kinds with one category each, as nothing in them is sorted. */
export const SINGLE: Record<string, string> = { drone: 'Drone spraying', amc: 'Care plans', b2b: 'Projects' };

const same = (kind: string, name: string) => ({ kind, name: { equals: name.trim(), mode: 'insensitive' as const } });

/** Makes the category if it is new, with the percent of the settings. */
export async function needCategory(db: Db, kind: string, name: string) {
  const found = await db.category.findFirst({ where: same(kind, name) });
  if (found) {
    return found;
  }
  const { vendorCommission } = await db.settings.findUniqueOrThrow({ where: { id: 1 } });
  const last = await db.category.aggregate({ where: { kind }, _max: { position: true } });
  await db.category.createMany({
    data: [{ kind, name: name.trim(), commission: vendorCommission, position: (last._max.position ?? 0) + 10 }],
    skipDuplicates: true,
  });
  return db.category.findFirstOrThrow({ where: same(kind, name) });
}

/** Every category that something in the catalog has. */
export async function needAllCategories(db: Db) {
  const by = { by: ['group' as const], orderBy: { group: 'asc' as const } };
  const [services, products, machines, known] = await Promise.all([
    db.service.groupBy(by), db.product.groupBy(by), db.machine.groupBy(by), db.category.findMany(),
  ]);
  const has = new Set(known.map(c => `${c.kind} ${c.name.toLowerCase()}`));
  const wanted = [
    ...services.map(x => ['service', x.group]), ...products.map(x => ['order', x.group]), ...machines.map(x => ['rental', x.group]),
    ...Object.entries(SINGLE),
  ];
  for (const [kind, name] of wanted) {
    if (!has.has(`${kind} ${name.trim().toLowerCase()}`)) {
      await needCategory(db, kind, name);
    }
  }
}
