import { Prisma } from '../generated/prisma/client.js';

type Db = Prisma.TransactionClient;
export type Rate = { price: number };

/** Own rates of vendors for services or drone spraying that can be booked right now. */
function offers(db: Db, kind: 'service' | 'drone', id?: string) {
  return db.vendorItem.findMany({
    where: {
      id, kind, available: true, live: { not: Prisma.DbNull }, baseId: { not: null },
      vendor: { active: true, online: true, kinds: { has: kind } },
    },
    orderBy: { id: 'asc' },
    include: { vendor: { select: { id: true, name: true, city: true, specialRate: true } } },
  });
}
/** What a service is called when a vendor has an own rate for it. */
const named = (name: string, vendor: { name: string }) => `${name} by ${vendor.name}`;

/** Services with the price and name of the vendor, in the shape of the admin's services. */
export async function serviceOffers(db: Db, id?: string) {
  const list = await offers(db, 'service', id);
  const [bases, own] = await Promise.all([
    db.service.findMany({ where: { active: true, vendorId: null, id: { in: list.map(x => x.baseId!) } } }),
    // Services that a vendor has made up.
    db.service.findMany({
      where: { id, active: true, available: true, vendor: { active: true, online: true, kinds: { has: 'service' } } },
      orderBy: { id: 'asc' },
      include: { vendor: { select: { id: true, name: true, city: true, specialRate: true } } },
    }),
  ]);
  const made = own.map(({ vendor, vendorId: _, available: __, ...item }) => ({
    vendor: vendor!, item: { ...item, name: named(item.name, vendor!), home: null },
  }));
  const rated = list.flatMap(({ id, baseId, live, vendor }) => {
    const base = bases.find(b => b.id === baseId);
    if (!base) {
      return [];
    }
    const { vendorId: _, available: __, ...item } = base;
    return [{ vendor, item: { ...item, id, name: named(base.name, vendor), price: (live as Rate).price, home: null } }];
  });
  return [...rated, ...made];
}
export async function sprayOffers(db: Db, id?: string) {
  const list = await offers(db, 'drone', id);
  const bases = await db.spray.findMany({ where: { active: true, id: { in: list.map(x => x.baseId!) } } });
  return list.flatMap(({ id, baseId, live, vendor }) => {
    const base = bases.find(b => b.id === baseId);
    return base
      ? [{ vendor, item: { ...base, id, name: named(base.name, vendor), rate: (live as Rate).price } }]
      : [];
  });
}
