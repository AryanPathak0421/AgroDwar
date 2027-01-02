import { SetMetadata } from '@nestjs/common';

/** What an admin may see or do. `bookings.see` and `vendors.see` are for looking only. */
export const AREAS = [
  'bookings.see', 'bookings', 'customers', 'requests', 'broadcasts', 'catalog', 'vendors.see', 'vendors', 'money', 'settings', 'admins',
] as const;
export type Area = (typeof AREAS)[number];

export const ROLES: Record<string, readonly Area[]> = {
  super: AREAS,
  finance: ['bookings.see', 'vendors.see', 'money'],
  catalog: ['catalog', 'vendors.see', 'vendors'],
  support: ['bookings.see', 'bookings', 'customers', 'requests', 'broadcasts', 'vendors.see'],
};
export const areasOf = (role: string): readonly Area[] => ROLES[role] ?? [];

export const NEEDS = 'needs';
/** One of these is enough. A route without this mark is for the super admin only. */
export const Needs = (...areas: Area[]) => SetMetadata(NEEDS, areas);
/** Every admin who is logged in. */
export const AnyAdmin = () => SetMetadata(NEEDS, []);
