import type { Prisma } from '../generated/prisma/client.js';

type Tx = Prisma.TransactionClient;

/** Photos of papers that a vendor has to send; `kind`: only for this kind of work. */
export const PAPERS: { id: string; title: string; kind?: string }[] = [
  { id: 'identity', title: 'Identity proof' },
  { id: 'business', title: 'Business proof' },
  { id: 'ownership', title: 'Machine ownership paper', kind: 'rental' },
  { id: 'drone', title: 'Drone registration', kind: 'drone' },
  { id: 'pilot', title: 'Drone pilot certificate', kind: 'drone' },
];
export const papersFor = (kinds: string[]) => PAPERS.filter(p => !p.kind || kinds.includes(p.kind));

export type VendorStatus = 'approved' | 'rejected' | 'suspended' | 'review' | 'registering';
export function vendorStatus(v: {
  active: boolean; rejected: string | null; approvedAt: Date | null; submittedAt: Date | null;
}): VendorStatus {
  if (v.active) {
    return 'approved';
  }
  if (v.rejected) {
    return 'rejected';
  }
  return v.approvedAt ? 'suspended' : v.submittedAt ? 'review' : 'registering';
}
/** The same as `vendorStatus`, for a query. */
export const whereStatus: Record<VendorStatus, Prisma.VendorWhereInput> = {
  approved: { active: true },
  rejected: { active: false, rejected: { not: null } },
  suspended: { active: false, rejected: null, approvedAt: { not: null } },
  review: { active: false, rejected: null, approvedAt: null, submittedAt: { not: null } },
  registering: { active: false, rejected: null, approvedAt: null, submittedAt: null },
};
/** An approved vendor who has sent other papers or wants to do more kinds of work. */
export const asksAgain: Prisma.VendorWhereInput = {
  active: true, submittedAt: { not: null }, OR: [{ checked: false }, { askedKinds: { isEmpty: false } }],
};

/** Puts news in the vendor app. The phone does not ring. */
export const tell = (tx: Tx, vendorId: string, text: string, bookingNumber?: number) =>
  tx.vendorNotice.create({ data: { vendorId, text, bookingNumber } });

/** A cancelled order puts its pieces back; products that are not counted stay as they are. */
export async function returnStock(tx: Tx, b: { kind: string; items: Prisma.JsonValue }) {
  if (b.kind !== 'order' || !b.items) {
    return;
  }
  for (const [id, n] of Object.entries(b.items as Record<string, number>).sort()) {
    const wasEmpty = await tx.product.updateMany({ where: { id, stock: 0 }, data: { stock: n, soldOut: false } });
    if (!wasEmpty.count) {
      await tx.product.updateMany({ where: { id, stock: { gt: 0 } }, data: { stock: { increment: n } } });
    }
  }
}
