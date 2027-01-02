import type { Item, Kind } from './api';
import { rupees } from './common';

export const kindNames: Record<string, string> = {
  service: 'Services', amc: 'AMC plans', order: 'Products', rental: 'Machines', drone: 'Drone',
};
const optionsOf = (kinds: string[]) => kinds.map(k => [k, kindNames[k]] as [string, string]);
const named = (kinds: unknown) => (kinds as string[]).map(k => kindNames[k]).join(', ');

export type Field = {
  key: string;
  label: string;
  type: 'text' | 'long' | 'lines' | 'rupees' | 'number' | 'date' | 'select' | 'many' | 'yes';
  /** For select and many: value and text. */
  options?: [value: string, text: string][];
  /** Value in a new row. */
  start?: unknown;
  /** Can depend on what is typed in the form. */
  hint?: string | ((values: Record<string, string>) => string);
  /** A heading above this field. */
  title?: string;
  /** The options are the vendors that take this kind of booking. */
  vendors?: string;
  /** Hidden while this other field is filled. */
  unless?: string;
  /** May stay empty; saved as null. */
  optional?: boolean;
  /** Suggests what other items already use. */
  suggest?: boolean;
  wide?: boolean;
};

const group: Field = { key: 'group', label: 'Category', type: 'text', suggest: true, hint: 'A new name makes a new category' };
const about: Field = { key: 'about', label: 'About', type: 'long', wide: true };
const position: Field = { key: 'position', label: 'List order', type: 'number', hint: 'Lower numbers come first' };
const home: Field = { key: 'home', label: 'Place on Home', type: 'number', optional: true, hint: 'Empty: not on the Home page' };

export type KindInfo = {
  title: string;
  one: string;
  /** The yes/no field that people change most, and the value that means "yes". */
  stock?: { key: string; yes: boolean; label: string; no: string };
  /** Shown as the price in the table. */
  price?: string;
  /** Has a photo. */
  photo?: boolean;
  /** Can be deleted for good, not only hidden. */
  canDelete?: boolean;
  /** Starts hidden, until something was checked. */
  startHidden?: boolean;
  /** Rentals and earnings of each row are shown. */
  use?: boolean;
  /** Something that still has to be done for a row, and the name of that filter. */
  todo?: { label: string; open: (x: Item) => boolean };
  /** Under the price. */
  priceNote?: (x: Item) => string;
  /** Under the name, and in the second column. */
  note: (x: Item) => string;
  side: { label: string; text: (x: Item) => string };
  /** What `active` means. */
  shown?: { label: string; no: string };
  help?: string;
  fields: Field[];
};

/** So many days at the price of one day, to compare with. */
const atDayRate = (days: number) => (values: Record<string, string>) =>
  Number(values.rateDay) > 0 ? `${days} single days cost ${rupees(Number(values.rateDay) * days)}` : `For ${days} days`;

export const kinds: Record<Kind, KindInfo> = {
  products: {
    title: 'Products',
    one: 'product',
    photo: true,
    canDelete: true,
    note: x => String(x.note),
    side: { label: 'Category', text: x => String(x.group) },
    stock: { key: 'soldOut', yes: false, label: 'In stock', no: 'Out of stock' },
    price: 'price',
    fields: [
      { key: 'name', label: 'Name', type: 'text' },
      { key: 'note', label: 'Short note', type: 'text', hint: 'Such as "4 inch pot"' },
      { key: 'price', label: 'Price', type: 'rupees' },
      { key: 'mrp', label: 'MRP', type: 'rupees', hint: 'Shown struck through' },
      group,
      { key: 'rating', label: 'Rating', type: 'number', hint: '0 to 5; the shop lists the best first' },
      about,
      position,
      home,
    ],
  },
  services: {
    title: 'Services',
    one: 'service',
    photo: true,
    note: x => String(x.unit),
    side: { label: 'Category', text: x => String(x.group) },
    price: 'price',
    fields: [
      { key: 'name', label: 'Name', type: 'text' },
      group,
      { key: 'price', label: 'Price', type: 'rupees' },
      { key: 'unit', label: 'Price is for', type: 'text', suggest: true, hint: 'Such as "per visit"' },
      about,
      { key: 'includes', label: 'What you get', type: 'lines', wide: true, hint: 'One on each line' },
      position,
      home,
    ],
  },
  machines: {
    title: 'Machines',
    one: 'machine',
    photo: true,
    canDelete: true,
    startHidden: true,
    use: true,
    todo: { label: 'Papers not checked', open: x => !x.checked },
    help: 'A machine turns to Booked when a rental is accepted and back to Available when it is returned.',
    note: x => `${x.group}, ${x.km} km`,
    side: { label: 'Owner', text: x => String(x.owner) },
    stock: { key: 'available', yes: true, label: 'Available', no: 'Booked' },
    price: 'rateDay',
    priceNote: x => `${rupees(x.rateHour)} per hour\n${rupees(x.rateWeek)} per week\n${rupees(x.rateMonth)} per month`,
    fields: [
      { key: 'name', label: 'Name', type: 'text' },
      { ...group, hint: 'Such as "Tractors"; a new name makes a new category' },
      { key: 'specs', label: 'Details', type: 'lines', wide: true, hint: 'One on each line, such as "45 HP diesel"' },
      { key: 'vendorId', label: 'Vendor', title: 'Owner', type: 'select', options: [], vendors: 'rental', optional: true, hint: 'New rentals and their payouts go to this vendor' },
      { key: 'owner', label: 'Name of the owner', type: 'text', suggest: true, unless: 'vendorId', hint: 'Customers see it' },
      { key: 'km', label: 'Distance in km', type: 'number', hint: 'The same for every customer for now' },
      { key: 'checked', label: 'Ownership papers and insurance are checked', type: 'yes', start: false, wide: true },
      { key: 'rateHour', label: 'Rent per hour', title: 'Rent', type: 'rupees' },
      { key: 'minHours', label: 'Shortest rental in hours', type: 'number', start: 1, hint: 'Only for rent by the hour' },
      { key: 'rateDay', label: 'Rent per day', type: 'rupees' },
      { key: 'rateWeek', label: 'Rent per week', type: 'rupees', hint: atDayRate(7) },
      { key: 'rateMonth', label: 'Rent per month', type: 'rupees', hint: atDayRate(30) },
      { key: 'driver', label: 'Operator per day', title: 'Other charges', type: 'rupees', hint: '0: no operator' },
      { key: 'delivery', label: 'Delivery and pickup', type: 'rupees' },
      { key: 'deposit', label: 'Refundable deposit', type: 'rupees', hint: 'Goes back after the machine is returned' },
      position,
    ],
  },
  plans: {
    title: 'AMC plans',
    one: 'plan',
    price: 'yearly',
    note: x => `${x.visits} visits a month`,
    side: { label: 'Monthly', text: x => `₹${Number(x.monthly).toLocaleString('en-IN')}` },
    help: 'Keep at least one plan in the app. The app works out the saving from the monthly price.',
    fields: [
      { key: 'name', label: 'Name', type: 'text' },
      { key: 'visits', label: 'Visits a month', type: 'number' },
      { key: 'monthly', label: 'Monthly price', type: 'rupees' },
      { key: 'quarterly', label: 'Quarterly price', type: 'rupees', hint: 'For all 3 months' },
      { key: 'yearly', label: 'Yearly price', type: 'rupees', hint: 'For all 12 months' },
      position,
      { key: 'points', label: 'What is included', type: 'lines', wide: true, hint: 'One on each line' },
    ],
  },
  vendorplans: {
    title: 'Vendor plans',
    one: 'plan',
    price: 'yearly',
    shown: { label: 'Offered', no: 'Not offered' },
    note: x => (x.points as string[]).join(', '),
    side: { label: 'Monthly', text: x => rupees(x.monthly) },
    help: 'What vendors can subscribe to. A new price counts from the next start or renewal; running subscriptions keep theirs.',
    fields: [
      { key: 'name', label: 'Name', type: 'text' },
      position,
      { key: 'monthly', label: 'Price for 1 month', type: 'rupees' },
      {
        key: 'yearly', label: 'Price for 1 year', type: 'rupees',
        hint: values => (Number(values.monthly) > 0 ? `12 single months cost ${rupees(Number(values.monthly) * 12)}` : 'For all 12 months'),
      },
      { key: 'points', label: 'What the vendor gets', type: 'lines', wide: true, hint: 'One on each line' },
    ],
  },
  sprays: {
    title: 'Drone rates',
    one: 'spraying',
    price: 'rate',
    note: x => String(x.about),
    side: { label: 'Rate is for', text: () => 'One acre' },
    help: 'Keep at least one kind of spraying in the app. The list of crops is in Settings.',
    fields: [
      { key: 'name', label: 'Name', type: 'text' },
      { key: 'rate', label: 'Rate per acre', type: 'rupees' },
      about,
      position,
    ],
  },
  coupons: {
    title: 'Coupons',
    one: 'coupon',
    note: x => String(x.text),
    side: { label: 'Works on', text: x => named(x.kinds) },
    fields: [
      { key: 'name', label: 'Code', type: 'text', hint: 'Capital letters and numbers, such as GREEN10' },
      { key: 'min', label: 'Needs a bill of', type: 'rupees', hint: '0: any bill' },
      { key: 'percent', label: 'Percent off', type: 'number', optional: true, hint: 'Fill this or rupees off' },
      { key: 'flat', label: 'Rupees off', type: 'rupees', optional: true },
      { key: 'max', label: 'Discount up to', type: 'rupees', optional: true, hint: 'Empty: no limit' },
      { key: 'endsOn', label: 'Last day', type: 'date', optional: true, hint: 'Empty: no end' },
      { key: 'text', label: 'Text in the app', type: 'long', wide: true, hint: 'Say what it gives and for which bill' },
      { key: 'kinds', label: 'Works on', type: 'many', wide: true, options: optionsOf(['service', 'amc', 'order', 'rental', 'drone']) },
      { key: 'once', label: 'Once per customer', type: 'yes', start: false },
      position,
    ],
  },
  vendors: {
    title: 'Vendors',
    one: 'vendor',
    stock: { key: 'checked', yes: true, label: 'Papers checked', no: 'Papers not checked' },
    shown: { label: 'Approved', no: 'Not approved' },
    note: x => `+91 ${x.mobile}, ${x.city}`,
    side: { label: 'Takes', text: x => named(x.kinds) },
    help: 'Only approved vendors can be given bookings. Switch Approved off to suspend a vendor.',
    fields: [
      { key: 'name', label: 'Name', type: 'text' },
      { key: 'mobile', label: 'Mobile number', type: 'text', hint: '10 digits' },
      { key: 'city', label: 'City', type: 'text', suggest: true },
      { key: 'commission', label: 'Commission in percent', type: 'number', hint: 'Agro Total keeps this part of each bill' },
      { key: 'kinds', label: 'Takes', type: 'many', wide: true, options: optionsOf(['service', 'order', 'rental', 'drone']) },
      { key: 'note', label: 'Note', type: 'long', wide: true, optional: true, hint: 'Only admins see it. Do not write bank or ID numbers here.' },
      position,
    ],
  },
  banners: {
    title: 'Banners',
    one: 'banner',
    photo: true,
    note: x => String(x.text),
    side: { label: 'Place', text: x => (x.place === 'top' ? 'Top of Home' : 'Middle of Home') },
    help: 'A top banner without a photo shows the video of the app.',
    fields: [
      { key: 'name', label: 'Title', type: 'long', wide: true, hint: 'Up to 3 short lines. On a top banner the last word is lime.' },
      { key: 'text', label: 'Text', type: 'text' },
      { key: 'button', label: 'Button', type: 'text' },
      { key: 'place', label: 'Place', type: 'select', options: [['top', 'Top of Home'], ['amc', 'Middle of Home']] },
      { key: 'link', label: 'Opens', type: 'select', options: [['Services', 'Services'], ['Shop', 'Shop'], ['Amc', 'AMC plans'], ['Rental', 'Machines'], ['Drone', 'Drone spraying'], ['Business', 'Business projects']] },
      position,
    ],
  },
  notices: {
    title: 'Notices',
    one: 'notice',
    note: x => String(x.text),
    side: { label: 'Sent', text: x => new Date(String(x.createdAt)).toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' }) },
    help: 'Every customer sees notices under Updates in the app. The phone does not ring.',
    fields: [
      { key: 'name', label: 'Title', type: 'text', wide: true },
      { key: 'text', label: 'Message', type: 'long', wide: true },
    ],
  },
  faqs: {
    title: 'Common questions',
    one: 'question',
    note: x => String(x.answer),
    side: { label: 'List order', text: x => String(x.position) },
    help: 'Shown under Help and support in the app.',
    fields: [
      { key: 'name', label: 'Question', type: 'text', wide: true },
      { key: 'answer', label: 'Answer', type: 'long', wide: true },
      position,
    ],
  },
};
