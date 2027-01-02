import type { Area } from './api';

export type Section = {
  /** Also its address: #products */
  id: string;
  title: string;
  /** Lines of a 24 x 24 icon. */
  icon: string;
  /** Which admins have it; without: everyone. */
  area?: Area;
};

export const groups: { title?: string; sections: Section[] }[] = [
  { sections: [{ id: 'dashboard', title: 'Dashboard', icon: 'M4 4h7v9H4zM13 4h7v5h-7zM13 11h7v9h-7zM4 15h7v5H4z' }] },
  {
    title: 'Catalog',
    sections: [
      { id: 'products', title: 'Products', icon: 'M5 8h14l-1 12H6zM9 8V7a3 3 0 0 1 6 0v1' },
      { id: 'services', title: 'Services', icon: 'M12 21v-9M12 12C12 7 8 5 4 5c0 5 3 7 8 7M12 15c0-4 3-6 8-6 0 4-3 6-8 6' },
      { id: 'machines', title: 'Machines', icon: 'M7 20a4 4 0 1 0 0-8 4 4 0 0 0 0 8zM18 20a2 2 0 1 0 0-4 2 2 0 0 0 0 4zM11 17h5M5 12V5h7l2 6h5v5' },
      { id: 'plans', title: 'AMC plans', icon: 'M5 6h14v14H5zM5 10h14M9 3v4M15 3v4M9 15l2 2 4-4' },
      { id: 'categories', title: 'Categories', icon: 'M4 4h7v7H4zM13 4h7v7h-7zM4 13h7v7H4zM16.5 13v7M13 16.5h7' },
      { id: 'sprays', title: 'Drone rates', icon: 'M12 3c4 5 6 8 6 11a6 6 0 0 1-12 0c0-3 2-6 6-11zM9 14a3 3 0 0 0 3 3' },
    ],
  },
  {
    title: 'Bookings',
    sections: [
      { id: 'bookings', title: 'Service bookings', icon: 'M6 4h12v17H6zM9 9h6M9 13h6M9 17h3' },
      { id: 'orders', title: 'Product orders', icon: 'M4 8l8-4 8 4v9l-8 4-8-4zM4 8l8 4 8-4M12 12v9' },
      { id: 'rentals', title: 'Machine rentals', icon: 'M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18zM12 7v5l3 2' },
      { id: 'drones', title: 'Drone bookings', icon: 'M9 10h6v5H9zM9 10L6 7M15 10l3-3M9 15l-3 3M15 15l3 3M3 6h6M15 6h6M3 19h6M15 19h6' },
    ],
  },
  {
    title: 'Vendors',
    sections: [
      { id: 'vendors', title: 'Vendors', icon: 'M4 10v10h16V10M3 10l2-6h14l2 6zM10 20v-6h4v6' },
      { id: 'approvals', title: 'Vendor approvals', icon: 'M6 4h12v17H6zM9 13l2 2 4-5' },
      { id: 'payouts', title: 'Payouts', icon: 'M3 7h18v12H3zM3 7l3-3h12v3M16 13h2' },
    ],
  },
  {
    title: 'Customers',
    sections: [
      { id: 'customers', title: 'Customers', icon: 'M12 12a4 4 0 1 0 0-8 4 4 0 0 0 0 8zM4 21c0-4 3-6 8-6s8 2 8 6' },
    ],
  },
  {
    title: 'Money',
    sections: [
      { id: 'payments', title: 'Payments', icon: 'M3 6h18v13H3zM3 10h18M7 15h4' },
      { id: 'subscriptions', title: 'Subscriptions', icon: 'M20 12a8 8 0 1 1-2.5-5.8M20 3v5h-5M12 8v4l3 2' },
      { id: 'vendorplans', title: 'Vendor plans', icon: 'M4 5h16v5H4zM4 14h16v5H4zM8 7.5h.01M8 16.5h.01' },
      { id: 'coupons', title: 'Coupons', icon: 'M3 7h18v3a2 2 0 0 0 0 4v3H3v-3a2 2 0 0 0 0-4zM14 7v2M14 11v2M14 15v2' },
      { id: 'ledger', title: 'Ledger', icon: 'M5 3h14v18H5zM9 3v18M12 8h4M12 12h4M12 16h4' },
      { id: 'finance', title: 'Finance report', icon: 'M12 21a9 9 0 1 1 9-9h-9zM15 3.5A9 9 0 0 1 20.5 9H15z' },
      { id: 'reports', title: 'Booking report', icon: 'M5 20v-7M12 20V5M19 20v-10M3 20h18' },
    ],
  },
  {
    title: 'App',
    sections: [
      { id: 'broadcast', title: 'Broadcast', icon: 'M4 10v5h3l8 4V6l-8 4zM7 15v5h3v-3.5M18.5 9.5a4.5 4.5 0 0 1 0 6' },
      { id: 'banners', title: 'Banners', icon: 'M3 5h18v14H3zM3 16l5-5 4 4 3-3 6 6M15.5 9h.01' },
      { id: 'reviews', title: 'Reviews', icon: 'M12 4l2.4 5 5.6.8-4 3.9.9 5.5-4.9-2.6-4.9 2.6.9-5.5-4-3.9 5.6-.8z' },
      { id: 'support', title: 'Support', icon: 'M4 5h16v11H9l-5 4z' },
      { id: 'faqs', title: 'Common questions', icon: 'M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18zM9.5 9.5a2.5 2.5 0 1 1 3.5 2.3c-.7.3-1 .8-1 1.7M12 16.5h.01' },
      { id: 'settings', title: 'Settings', icon: 'M4 7h9M17 7h3M15 5v4M4 12h3M11 12h9M9 10v4M4 17h9M17 17h3M15 15v4' },
    ],
  },
  {
    title: 'Office',
    sections: [
      { id: 'team', title: 'Admins and roles', icon: 'M9 11a3.5 3.5 0 1 0 0-7 3.5 3.5 0 0 0 0 7zM3 20c0-3.5 2.5-5.5 6-5.5s6 2 6 5.5M16 4.5a3.5 3.5 0 0 1 0 6.5M18 15c2 .8 3 2.5 3 5' },
      { id: 'activity', title: 'Activity', icon: 'M3 12h4l3-8 4 16 3-8h4' },
    ],
  },
];

const AREAS: Partial<Record<Area, string[]>> = {
  catalog: ['products', 'services', 'machines', 'plans', 'sprays', 'coupons', 'banners', 'faqs'],
  'bookings.see': ['bookings', 'orders', 'rentals', 'drones'],
  'vendors.see': ['vendors'],
  vendors: ['approvals'],
  money: ['payouts', 'payments', 'subscriptions', 'vendorplans', 'categories', 'ledger', 'finance', 'reports'],
  customers: ['customers'],
  broadcasts: ['broadcast'],
  requests: ['reviews', 'support'],
  settings: ['settings'],
  admins: ['team', 'activity'],
};
for (const [area, ids] of Object.entries(AREAS) as [Area, string[]][]) {
  groups.flatMap(group => group.sections).filter(s => ids.includes(s.id)).forEach(s => { s.area = area; });
}
export const mayOpen = (s: Section, areas: Area[]) =>
  !s.area || areas.includes(s.area) || (s.id === 'categories' && areas.includes('catalog'));

export const sections = groups.flatMap(group => group.sections);
