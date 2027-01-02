import type { Choice, Item, ItemData, VendorState } from '../api';
import type { Option } from '../components/ui';
import { rupees } from './format';

/** The four kinds of business one vendor account can run, as the server calls them. */
export type Category = 'service' | 'order' | 'rental' | 'drone';

export const categoryOptions: (Option & { id: Category })[] = [
  { id: 'service', title: 'Gardening services', text: 'Garden care, AMC plans and projects', icon: 'tulip', tone: 'green' },
  { id: 'order', title: 'Products', text: 'Plants, seeds, pots, soil and tools', icon: 'storefront', tone: 'red' },
  { id: 'rental', title: 'Equipment rental', text: 'Tractor, thresher, rotavator and more', icon: 'tractor', tone: 'yellow' },
  { id: 'drone', title: 'Drone spraying', text: 'Pesticide and fertilizer spraying', icon: 'spray', tone: 'blue' },
];
export const categoryOf = (id: Category) => categoryOptions.find(o => o.id === id)!;
export const NOUN: Record<Category, string> = { service: 'service', order: 'product', rental: 'machine', drone: 'spraying' };

/* ---------- Papers ---------- */

export const PAPERS: { id: string; title: string; text: string; kind?: Category }[] = [
  { id: 'identity', title: 'Identity proof', text: 'Aadhaar card or PAN card' },
  { id: 'business', title: 'Business proof', text: 'Shop licence, Udyam or address proof' },
  { id: 'ownership', title: 'Machine ownership paper', text: 'RC book or purchase bill', kind: 'rental' },
  { id: 'drone', title: 'Drone registration', text: 'UIN certificate of the drone', kind: 'drone' },
  { id: 'pilot', title: 'Drone pilot certificate', text: 'Remote pilot certificate of the operator', kind: 'drone' },
];
export const papersFor = (kinds: Category[]) => PAPERS.filter(p => !p.kind || kinds.includes(p.kind));

/* ---------- Forms of products and machines ---------- */

export type FormField = {
  key: string;
  label: string;
  hint?: string;
  /** Whole numbers only. */
  number?: boolean;
  multiline?: boolean;
  /** Left empty it counts as 0. */
  optional?: boolean;
  /** Shown as chips. The first one is the default. */
  options?: string[];
};
export type FormSection = { title: string; note?: string; fields: FormField[] };
export type OwnKind = 'order' | 'rental';
export const isOwn = (kind: Category): kind is OwnKind => kind === 'order' || kind === 'rental';

export const FORMS: Record<OwnKind, FormSection[]> = {
  order: [
    { title: 'Product', fields: [
      { key: 'name', label: 'Product name', hint: 'For example, Tulsi plant' },
      { key: 'note', label: 'Size or weight', hint: '6 inch pot, 5 kg' },
    ] },
    { title: 'Category', fields: [{ key: 'group', label: 'Category', options: ['Plants', 'Seeds', 'Pots', 'Soil', 'Fertilizer', 'Tools', 'Irrigation', 'Kits'] }] },
    { title: 'Price and stock', fields: [
      { key: 'price', label: 'Selling price (₹)', hint: '199', number: true },
      { key: 'mrp', label: 'MRP (₹)', hint: '249', number: true },
      { key: 'stock', label: 'Pieces in stock', hint: '25', number: true },
    ] },
    { title: 'Details', fields: [{ key: 'about', label: 'Description', hint: 'What does the customer get?', multiline: true }] },
  ],
  rental: [
    { title: 'Machine', fields: [{ key: 'name', label: 'Machine name', hint: 'For example, Tractor 45 HP' }] },
    { title: 'Type of machine', fields: [{ key: 'group', label: 'Type of machine', options: ['Tractors', 'Soil preparation', 'Harvesting', 'Water pumps', 'Garden care', 'Other'] }] },
    { title: 'Rent', note: 'Customers can choose any of these four.', fields: [
      { key: 'rateHour', label: 'Per hour (₹)', number: true },
      { key: 'rateDay', label: 'Per day (₹)', number: true },
      { key: 'rateWeek', label: 'Per week (₹)', number: true },
      { key: 'rateMonth', label: 'Per month (₹)', number: true },
      { key: 'minHours', label: 'Shortest rental in hours', hint: '1', number: true },
    ] },
    { title: 'Other charges', fields: [
      { key: 'deposit', label: 'Security deposit (₹)', number: true, optional: true },
      { key: 'driver', label: 'Driver or operator per day (₹)', number: true, optional: true },
      { key: 'delivery', label: 'Delivery and pickup (₹)', number: true, optional: true },
    ] },
    { title: 'Details', fields: [{ key: 'specs', label: 'Specifications, one on each line', hint: '45 HP diesel\nPower steering', multiline: true }] },
  ],
};
const fieldsOf = (kind: OwnKind) => FORMS[kind].flatMap(section => section.fields);

export type Values = Record<string, string>;
/** What the form starts with: the item as it was sent last, with the pieces that are left now. */
export const valuesOf = (kind: OwnKind, item?: Item): Values =>
  Object.fromEntries(
    fieldsOf(kind).map(f => {
      const value = f.key === 'stock' && item?.stock != null ? item.stock : item?.data[f.key];
      return [f.key, Array.isArray(value) ? value.join('\n') : value !== undefined ? String(value) : f.options?.[0] ?? ''];
    }),
  );

/** The first thing wrong with a form, or '' when it can be sent. */
export function formError(kind: OwnKind, v: Values): string {
  const empty = fieldsOf(kind).find(f => !f.optional && !v[f.key].trim());
  if (empty) {
    return `Fill "${empty.label}".`;
  }
  return kind === 'order' && Number(v.mrp) < Number(v.price) ? 'MRP cannot be less than the selling price.' : '';
}
/** The form as the server takes it. */
export const dataOf = (kind: OwnKind, v: Values): ItemData =>
  Object.fromEntries(
    fieldsOf(kind).map(f => [
      f.key,
      f.key === 'specs' ? v.specs.split('\n').map(x => x.trim()).filter(Boolean) : f.number ? Number(v[f.key]) : v[f.key].trim(),
    ]),
  );

/* ---------- Names and prices ---------- */

export const choiceOf = ({ choices }: VendorState, item: Pick<Item, 'kind' | 'baseId'>): Choice | undefined =>
  isOwn(item.kind) ? undefined : choices[item.kind].find(c => c.id === item.baseId);
export const nameOf = (state: VendorState, item: Item) =>
  isOwn(item.kind) ? String(item.data.name) : choiceOf(state, item)?.name ?? 'No longer offered';

export function priceText(state: VendorState, item: Item, data: ItemData = item.data): string {
  if (item.kind === 'rental') {
    return `${rupees(Number(data.rateDay))} per day`;
  }
  return [rupees(Number(data.price)), choiceOf(state, item)?.unit].filter(Boolean).join(' ');
}
