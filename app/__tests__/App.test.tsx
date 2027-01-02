import React from 'react';
import ReactTestRenderer from 'react-test-renderer';
import { AppState, PermissionsAndroid, Platform } from 'react-native';
import { createAsyncStorage } from '@react-native-async-storage/async-storage';
import Geolocation from '@react-native-community/geolocation';
import RazorpayCheckout from 'react-native-razorpay';
import App from '../App';
import { fakeServer } from './fakeServer';
import firstCatalog from '../src/data/catalog.json';
import { Dialog } from '../src/components/Dialog';
import { billHtml } from '../src/bill';
import { Booking, dueOf } from '../src/data/bookings';
import { deliveryFor, discountFor, nextDays, percentOff, rupees } from '../src/pricing';

jest.mock(
  'react-native-safe-area-context',
  () => require('react-native-safe-area-context/jest/mock').default,
);

jest.mock('@react-native-async-storage/async-storage', () =>
  require('@react-native-async-storage/async-storage/jest'),
);
jest.mock('react-native-video', () => ({
  __esModule: true,
  default: 'Video',
  ViewType: { TEXTURE: 0 },
}));
jest.mock('react-native-razorpay', () => ({ __esModule: true, default: { open: jest.fn() } }));
const mockPrint = jest.fn((_name: string, _html: string) => Promise.resolve());
jest.mock('../src/specs/NativePrint', () => ({
  __esModule: true,
  default: { print: (name: string, html: string) => mockPrint(name, html) },
}));
const mockMove = jest.fn();
jest.mock('react-native-maps', () => {
  const { createElement, forwardRef, useImperativeHandle } = require('react');
  return {
    __esModule: true,
    PROVIDER_GOOGLE: 'google',
    default: forwardRef((props: any, ref: any) => {
      useImperativeHandle(ref, () => ({
        animateToRegion: (region: any) => { mockMove(region); props.onRegionChangeComplete(region); },
      }));
      return createElement('Map', props);
    }),
  };
});
jest.mock('@react-native-community/geolocation', () => ({
  __esModule: true,
  default: { getCurrentPosition: jest.fn() },
}));
const storage = createAsyncStorage('agrodwar');
let server: ReturnType<typeof fakeServer>;

type Tree = ReactTestRenderer.ReactTestRenderer;
const { act } = ReactTestRenderer;

const settle = () => act(async () => { jest.advanceTimersByTime(1000); });
const press = async (tree: Tree, label: string) => {
  const hits = tree.root.findAll(
    n => n.props.accessibilityLabel === label && typeof n.props.onPress === 'function',
  );
  if (!hits.length) {
    throw new Error(`No button called "${label}"`);
  }
  await act(async () => { hits[hits.length - 1].props.onPress(); });
  await settle();
};
const openTab = async (tree: Tree, name: string) => {
  const hits = tree.root.findAll(
    n => typeof n.props.onPress === 'function' && n.findAll(x => x.props.children === name).length > 0,
  );
  await act(async () => { hits[hits.length - 1].props.onPress({ preventDefault() {} }); });
  await settle();
};
const type = (tree: Tree, label: string, value: string) =>
  act(async () => {
    const hits = tree.root.findAll(
      n => n.props.accessibilityLabel === label && typeof n.props.onChangeText === 'function',
    );
    hits[hits.length - 1].props.onChangeText(value);
  });
/** The open page asks for news every 30 seconds. */
const news = async () => {
  await act(async () => { jest.advanceTimersByTime(30_000); });
  await settle();
};
const has = (tree: Tree, text: string) =>
  // This one prop holds a React element, which points back to itself.
  JSON.stringify(tree.toJSON(), (key, value) => (key === 'refreshControl' ? undefined : value)).includes(text);

const openApp = async (maps?: boolean) => {
  let tree!: Tree;
  await act(async () => { tree = ReactTestRenderer.create(<App maps={maps} />); });
  await settle();
  return tree;
};
const closeApp = (tree: Tree) => act(async () => { tree.unmount(); });

const logIn = async (tree: Tree, mobile = '90000-00000') => {
  await type(tree, 'Mobile number', mobile);
  await press(tree, 'Send OTP');
  await type(tree, 'OTP', '1234');
  await press(tree, 'Verify');
};
const openHome = async (maps?: boolean) => {
  const tree = await openApp(maps);
  await press(tree, 'Skip');
  await logIn(tree);
  await type(tree, 'Your name', 'Test');
  await press(tree, 'Start');
  return tree;
};

beforeEach(async () => {
  await storage.clear();
  jest.useFakeTimers();
  server = fakeServer();
  globalThis.fetch = server.fetch as any;
});
afterEach(() => {
  jest.useRealTimers();
  jest.restoreAllMocks();
});

test('welcome, login and profile lead to Home', async () => {
  const tree = await openHome();
  expect(has(tree, 'Explore Our Services')).toBe(true);

  // The banner video runs on Home only.
  const paused = () => tree.root.findByType('Video' as any).props.paused;
  expect(paused()).toBe(false);
  await press(tree, 'Book a Service');
  expect(paused()).toBe(true);
  await press(tree, 'Back');
  expect(paused()).toBe(false);
}, 30000);

test('OTP page rejects a missing or wrong code', async () => {
  const tree = await openApp();
  await press(tree, 'Skip');
  await type(tree, 'Mobile number', '9000000000');
  await press(tree, 'Send OTP');
  expect(has(tree, '9000000000')).toBe(true);
  await press(tree, 'Verify');
  expect(has(tree, 'Enter the 4 digit OTP')).toBe(true);
  await type(tree, 'OTP', '9999');
  await press(tree, 'Verify');
  expect(has(tree, 'Wrong OTP. Please check and try again')).toBe(true);
  expect(has(tree, 'Tell us about you')).toBe(false);
  await press(tree, 'Change number');
  expect(has(tree, 'Login with mobile number')).toBe(true);
  expect(has(tree, 'Verify')).toBe(false);
}, 30000);

test('Buy Plants opens the shop every time', async () => {
  const tree = await openHome();
  const shopOpen = () =>
    tree.root.findAll(
      n => n.props['aria-selected'] === true && n.findAll(x => x.props.children === 'Shop').length > 0,
    ).length > 0;
  for (let i = 0; i < 2; i++) {
    await press(tree, 'Buy Plants');
    expect([i, shopOpen()]).toEqual([i, true]);
    await openTab(tree, 'Home');
    expect(shopOpen()).toBe(false);
  }
}, 30000);

test('every page opens from Home', async () => {
  const pages: [string, string][] = [
    ['Rent Tools', 'Machines for your farm'],
    ['AMC Plans', 'Your garden, cared for all year'],
    ['Drone Spraying', 'Spraying by drone'],
    ['Business Projects', 'Projects and bulk orders'],
    ['Rooftop Farming', 'What you get'],
    ['Updates, 0 new', 'No updates yet'],
    ['Change address', 'House no, street or village'],
  ];
  const tree = await openHome();
  for (const [button, text] of pages) {
    await press(tree, button);
    expect(has(tree, text)).toBe(true);
    await press(tree, 'Back');
  }
}, 60000);

const addAddress = async (tree: Tree) => {
  await type(tree, 'Address', '1 Test Street');
  await type(tree, 'City or district', 'Indore');
  await type(tree, 'PIN code', '452001');
  await press(tree, 'Save address');
};

test('an order is placed, followed, delivered and rated', async () => {
  const tree = await openHome();
  await press(tree, 'Add Snake Plant');
  await press(tree, 'Cart, 1 items');
  expect(has(tree, '₹498')).toBe(true);
  await press(tree, 'Increase');
  expect(has(tree, 'You get free delivery')).toBe(true);
  await press(tree, 'Checkout');
  await addAddress(tree);
  await press(tree, 'Place order, ₹898');
  expect(has(tree, 'Order placed')).toBe(true);
  expect(has(tree, '1 Test Street, Indore - 452001')).toBe(true);
  await press(tree, 'Back to home');
  expect(has(tree, 'Order placed')).toBe(true);
  await press(tree, 'Cart, 0 items');
  await press(tree, 'Back');
  await press(tree, 'Open Snake Plant');
  expect(has(tree, 'Order AD1001')).toBe(true);
  expect(has(tree, 'Snake Plant x 2')).toBe(true);

  await press(tree, 'Report a problem');
  await type(tree, 'What went wrong?', 'Leaf is torn');
  await press(tree, 'Send');
  expect(has(tree, 'Leaf is torn')).toBe(true);
  await press(tree, 'Back');

  const b = server.activityOf('9000000000').bookings[0];
  expect(server.sent[0]).toMatchObject({ kind: 'order', items: { snake: 2 }, total: 898, payment: 'Cash' });
  server.move(b);
  server.move(b);
  expect(has(tree, 'Cancel order')).toBe(true);
  await news();
  expect(has(tree, 'Cancel order')).toBe(false);
  server.move(b);
  await news();
  expect(has(tree, 'is on the way to you')).toBe(true);
  server.move(b);
  b.paid = 898;
  await news();
  expect(has(tree, 'Order again')).toBe(true);
  await press(tree, '4 stars');
  await press(tree, 'Send review');
  expect(has(tree, 'Your rating')).toBe(true);
  await press(tree, 'Back');
  expect(b.rating).toBe(4);
  await press(tree, 'Updates, 4 new');
  expect(has(tree, 'Out for delivery')).toBe(true);
}, 60000);

test('a rental shows its deposit and can be cancelled', async () => {
  const tree = await openHome();
  await press(tree, 'Rent Tools');
  await press(tree, 'Tractor 45 HP');
  await addAddress(tree);
  expect(has(tree, 'Refundable deposit')).toBe(true);
  await press(tree, 'Request rental, ₹10,900');
  expect(has(tree, 'Booking request sent')).toBe(true);
  await press(tree, 'View booking');
  await press(tree, 'Cancel rental');
  await press(tree, 'No, keep it');
  await press(tree, 'Cancel rental');
  await press(tree, 'Yes, cancel');
  expect(has(tree, 'Cancelled')).toBe(true);
  expect(has(tree, 'Bill (PDF)')).toBe(false);
}, 60000);

test('login, cart, address and bookings survive closing the app', async () => {
  let tree = await openHome();
  await press(tree, 'Add Snake Plant');
  await press(tree, 'Cart, 1 items');
  await press(tree, 'Checkout');
  await addAddress(tree);
  await press(tree, 'Place order, ₹498');
  await press(tree, 'Track order');
  server.move(server.activityOf('9000000000').bookings[0]);
  await news();
  await press(tree, 'Back');
  await press(tree, 'Add Areca Palm');
  await press(tree, 'Save Snake Plant to wishlist');
  await closeApp(tree);

  const text = (await storage.getItem('state.v1'))!;
  expect(text).not.toContain('photo');
  // The saved copy opens without internet.
  server.offline = true;

  tree = await openApp();
  expect(has(tree, 'Explore Our Services')).toBe(true);
  expect(has(tree, 'Namaste, ')).toBe(true);
  expect(has(tree, '1 Test Street, Indore')).toBe(true);
  expect(has(tree, 'Cart, 1 items')).toBe(true);
  await press(tree, 'Open Snake Plant');
  expect(has(tree, 'Order AD1001')).toBe(true);
  expect(has(tree, 'Packed, now')).toBe(true);
  await press(tree, 'Back');
  server.offline = false;

  // Logging out clears it all, also after the next start.
  await openTab(tree, 'Account');
  const alert = jest.spyOn(Dialog, 'alert').mockImplementation(() => {});
  await press(tree, 'Log out');
  await act(async () => { alert.mock.lastCall![2]![1].onPress!(); });
  await settle();
  await closeApp(tree);
  tree = await openApp();
  expect(has(tree, 'Skip')).toBe(true);
  expect(server.logins.size).toBe(0);
  expect(JSON.parse((await storage.getItem('state.v1'))!)).toMatchObject({
    token: null, loggedIn: false, mobile: '', addresses: [], cart: {}, wishlist: [], bookings: [],
  });
}, 60000);

test('a half finished login or damaged data starts at the beginning', async () => {
  let tree = await openApp();
  await press(tree, 'Skip');
  await type(tree, 'Mobile number', '9000000000');
  await press(tree, 'Send OTP');
  await closeApp(tree);
  tree = await openApp();
  expect(has(tree, 'Skip')).toBe(true);
  await closeApp(tree);

  const warn = jest.spyOn(console, 'warn').mockImplementation(() => {});
  await storage.setItem('state.v1', '{"loggedIn":tr');
  tree = await openApp();
  expect(has(tree, 'Skip')).toBe(true);
  expect(warn).toHaveBeenCalled();
}, 60000);

test('a known customer goes straight Home, with the profile and address from the server', async () => {
  server.users.set('9111111111', {
    mobile: '9111111111', name: 'Asha', kind: 'Business', defaultAddressId: 'b',
    addresses: [
      { id: 'a', kind: 'Home', line: '1 Old Road', city: 'Indore', pin: '452001' },
      { id: 'b', kind: 'Farm', line: '2 New Road', city: 'Dewas', pin: '455001' },
    ],
  });
  const tree = await openApp();
  await press(tree, 'Skip');
  await logIn(tree, '9111111111');
  expect(has(tree, 'Tell us about you')).toBe(false);
  expect(has(tree, 'Asha')).toBe(true);
  expect(has(tree, '2 New Road, Dewas')).toBe(true);

  await press(tree, 'Change address');
  await press(tree, 'Use Home');
  expect(server.users.get('9111111111')!.defaultAddressId).toBe('a');
  await press(tree, 'Delete Home');
  await press(tree, 'Back');
  expect(has(tree, '2 New Road, Dewas')).toBe(true);

  await openTab(tree, 'Account');
  await press(tree, 'Edit profile');
  await type(tree, 'Your name', ' Asha K ');
  await press(tree, 'Save');
  expect(server.users.get('9111111111')!.name).toBe('Asha K');
  expect(has(tree, 'Asha K')).toBe(true);
}, 60000);

test('without internet: login and changes say so, a logged in app still opens', async () => {
  const alert = jest.spyOn(Dialog, 'alert').mockImplementation(() => {});
  const noInternet = expect.stringContaining('Check your internet');
  let tree = await openApp();
  await press(tree, 'Skip');
  server.offline = true;
  await type(tree, 'Mobile number', '9000000000');
  await press(tree, 'Send OTP');
  expect(alert).toHaveBeenLastCalledWith(expect.anything(), noInternet);
  expect(has(tree, 'Enter OTP')).toBe(false);
  server.offline = false;
  await press(tree, 'Send OTP');
  server.offline = true;
  await type(tree, 'OTP', '1234');
  await press(tree, 'Verify');
  expect(has(tree, 'Check your internet')).toBe(true);
  server.offline = false;
  await press(tree, 'Verify');
  await type(tree, 'Your name', 'Test');
  await press(tree, 'Start');
  await press(tree, 'Change address');
  await addAddress(tree);
  await closeApp(tree);

  server.offline = true;
  tree = await openApp();
  expect(has(tree, '1 Test Street, Indore')).toBe(true);
  await press(tree, 'Change address');
  await press(tree, 'Delete Home');
  expect(alert).toHaveBeenLastCalledWith(expect.anything(), noInternet);
  expect(has(tree, '1 Test Street, Indore')).toBe(true);
}, 60000);

test('an ended login asks to log in again; only the same person finds the cart', async () => {
  const alert = jest.spyOn(Dialog, 'alert').mockImplementation(() => {});
  let tree = await openHome();
  await press(tree, 'Add Snake Plant');
  await closeApp(tree);

  server.logins.clear();
  tree = await openApp();
  expect(has(tree, 'Login with mobile number')).toBe(true);
  expect(alert).toHaveBeenCalledTimes(1);
  await logIn(tree);
  expect(has(tree, 'Cart, 1 items')).toBe(true);

  server.logins.clear();
  await press(tree, 'Change address');
  await addAddress(tree);
  expect(alert).toHaveBeenCalledTimes(2);
  await logIn(tree, '9222222222');
  await type(tree, 'Your name', 'Other');
  await press(tree, 'Start');
  expect(has(tree, 'Cart, 0 items')).toBe(true);
}, 60000);

test('a slow answer neither runs twice nor replaces a newer one', async () => {
  let tree = await openHome();
  let release = () => {};
  const slow = () => new Promise<void>(done => { release = done; });
  await press(tree, 'Change address');
  server.hold = slow();
  await addAddress(tree);
  await press(tree, 'Save address');
  expect(server.calls.filter(c => c === 'POST /me/addresses')).toHaveLength(1);
  await act(async () => release());
  await closeApp(tree);

  // The refresh at the start is slow; the address is deleted meanwhile.
  server.hold = slow();
  tree = await openApp();
  await press(tree, 'Change address');
  await press(tree, 'Delete Home');
  await act(async () => release());
  await settle();
  expect(has(tree, '1 Test Street')).toBe(false);
}, 60000);

test('data from before the server: log in again, the cart stays', async () => {
  await storage.setItem('state.v1', JSON.stringify({
    loggedIn: true, name: 'Test', kind: 'Individual', mobile: '9000000000', addressId: 1,
    addresses: [{ id: 1, kind: 'Home', line: 'x', city: 'y', pin: '452001' }],
    cart: { snake: 2 }, wishlist: [], bookings: [], requests: [], seen: 0,
  }));
  const tree = await openApp();
  await press(tree, 'Skip');
  await logIn(tree);
  await type(tree, 'Your name', 'Test');
  await press(tree, 'Start');
  expect(has(tree, 'Cart, 2 items')).toBe(true);
}, 60000);

test('prices, stock and items come from the server and stay without internet', async () => {
  const find = (id: string) => server.catalog.products.find(p => p.id === id)!;
  find('snake').price = 399;
  server.catalog.products.push({
    ...find('areca'), id: 'fern', name: 'Boston Fern', group: 'Ferns', home: 1, icon: 'no-such-icon',
    photo: 'https://example.com/fern.jpg',
  });
  server.catalog.services = server.catalog.services.filter(x => x.id !== 'terrace');
  server.catalog.services[0].photo = '/photos/new.jpg';
  let tree = await openHome();
  expect(has(tree, '₹399')).toBe(true);
  expect(has(tree, 'https://example.com/fern.jpg')).toBe(true);
  expect(has(tree, 'http://localhost:4000/photos/new.jpg')).toBe(true);
  expect(has(tree, 'Terrace & Balcony Garden')).toBe(false);
  await openTab(tree, 'Shop');
  expect(has(tree, 'Ferns')).toBe(true);
  await closeApp(tree);

  server.offline = true;
  tree = await openApp();
  expect(has(tree, 'Boston Fern')).toBe(true);
  await closeApp(tree);

  // Damaged data or a wrong answer never reaches the screens.
  await storage.setItem('catalog.v1', '{"services":1}');
  server.offline = false;
  server.catalog = { oops: true } as any;
  tree = await openApp();
  expect(has(tree, 'Terrace & Balcony Garden')).toBe(true);
}, 60000);

test('an item that is sold out or gone cannot be ordered', async () => {
  const front = jest.spyOn(AppState, 'addEventListener');
  // Without the apps that earlier tests left open.
  front.mockClear();
  const tree = await openHome();
  const comeBack = async () => {
    await act(async () => { jest.advanceTimersByTime(61_000); });
    await act(async () => { front.mock.calls.forEach(([, listener]) => listener('active')); });
    await settle();
  };
  await press(tree, 'Add Snake Plant');
  await press(tree, 'Add Areca Palm');
  await press(tree, 'Cart, 2 items');
  await press(tree, 'Checkout');
  await addAddress(tree);
  expect(has(tree, 'Place order, ')).toBe(true);

  server.catalog.products.find(p => p.id === 'snake')!.soldOut = true;
  await comeBack();
  expect(has(tree, 'Snake Plant is out of stock')).toBe(true);
  expect(has(tree, 'Place order, ')).toBe(false);

  server.catalog.products = server.catalog.products.filter(p => p.id !== 'snake');
  await comeBack();
  expect(has(tree, 'Place order, ')).toBe(true);
  await press(tree, 'Back');
  expect(has(tree, 'Cart (1 item)')).toBe(true);
  await press(tree, 'Back');

  await press(tree, 'Rent Tools');
  await press(tree, 'Tractor 45 HP');
  server.catalog.machines = server.catalog.machines.filter(m => m.id !== 'tractor');
  await comeBack();
  expect(has(tree, 'Not available any more')).toBe(true);
}, 60000);

test('a lost answer never books twice, and the cart stays until it is booked', async () => {
  const alert = jest.spyOn(Dialog, 'alert').mockImplementation(() => {});
  const tree = await openHome();
  await press(tree, 'Add Snake Plant');
  await press(tree, 'Cart, 1 items');
  await press(tree, 'Checkout');
  await addAddress(tree);
  server.loseAnswers = true;
  await press(tree, 'Place order, ₹498');
  expect(alert).toHaveBeenLastCalledWith('Not booked yet', expect.stringContaining('internet'), undefined, expect.anything());
  expect(has(tree, 'Place order, ₹498')).toBe(true);
  server.loseAnswers = false;
  await press(tree, 'Place order, ₹498');
  expect(has(tree, 'Order placed')).toBe(true);
  expect(server.activityOf('9000000000').bookings).toHaveLength(1);
  await press(tree, 'Back to home');
  expect(has(tree, 'Cart, 0 items')).toBe(true);
}, 60000);

test('a price that changed meanwhile is shown before booking', async () => {
  const alert = jest.spyOn(Dialog, 'alert').mockImplementation(() => {});
  const tree = await openHome();
  await press(tree, 'Add Snake Plant');
  await press(tree, 'Cart, 1 items');
  await press(tree, 'Checkout');
  await addAddress(tree);
  server.catalog.products.find(p => p.id === 'snake')!.price = 400;
  await press(tree, 'Place order, ₹498');
  expect(alert).toHaveBeenLastCalledWith('Not booked yet', expect.stringContaining('₹449'), undefined, expect.anything());
  expect(has(tree, 'Place order, ₹449')).toBe(true);
}, 60000);

test('plan, drone, service and project are sent with the choices on the page', async () => {
  const tree = await openHome();
  server.catalog.vendors.push({ id: 'v1', name: 'Green Team', city: 'Indore', kinds: ['service'] });
  await press(tree, 'AMC Plans');
  await addAddress(tree);
  await press(tree, 'Basic Care');
  await press(tree, 'Apply GARDEN15');
  await press(tree, 'Start plan, ₹7,850');
  expect(server.sent[0]).toMatchObject({
    kind: 'amc', planId: 'basic', period: 'Yearly', total: 7850, coupon: 'GARDEN15',
  });
  await press(tree, 'View booking');
  const plan = server.activityOf('9000000000').bookings[0];
  server.move(plan);
  server.move(plan);
  plan.visits!.push({ at: Date.now(), text: 'Watered all beds' });
  await news();
  expect(has(tree, 'Watered all beds')).toBe(true);
  await press(tree, 'Back');

  await press(tree, 'Drone Spraying');
  await type(tree, 'Area in acres', '2.5');
  await press(tree, 'Book drone, ₹1,250');
  expect(server.sent[1]).toMatchObject({ kind: 'drone', sprayId: 'pesticide', crop: 'Wheat', unit: 'Acre', area: 2.5 });
  await press(tree, 'Back to home');

  await press(tree, 'Business Projects');
  await type(tree, 'Your requirement', 'Big lawn');
  await press(tree, 'Ask for quotation');
  expect(server.sent[2]).toMatchObject({ kind: 'b2b', need: 'Garden project', detail: 'Big lawn', visit: true });
  await press(tree, 'View booking');
  const project = server.activityOf('9000000000').bookings[0];
  const bill = [{ label: 'Work', amount: 9000 }];
  Object.assign(project, { step: 2, bill, quote: { version: 1, status: 'sent', bill, note: '6 days' } });
  await news();
  await press(tree, 'Ask for a change');
  await type(tree, 'What should change?', 'cheaper');
  await press(tree, 'Send');
  expect(has(tree, 'You asked for a change')).toBe(true);
  const less = [{ label: 'Work', amount: 8000 }];
  Object.assign(project, { bill: less, quote: { version: 2, status: 'sent', bill: less, note: '6 days' } });
  await news();
  await press(tree, 'Approve quotation, ₹8,000');
  expect(project.quote!.status).toBe('approved');
}, 90000);

test('banners, news, questions and replies come from the server', async () => {
  server.catalog.banners.push({
    id: 'b2', name: 'Monsoon sale', text: 'This week', button: 'Shop now', place: 'top', link: 'Shop',
    photo: '/photos/sale.jpg',
  });
  server.catalog.banners = server.catalog.banners.filter(b => b.id !== 'amc');
  server.catalog.notices = [{ id: 'n1', name: 'Holiday', text: 'Closed on Monday', createdAt: Date.now() }];
  server.catalog.faqs = [{ id: 'f1', name: 'Open on Sunday?', answer: 'Yes, until noon.' }];
  const tree = await openHome();
  expect(has(tree, 'photos/sale.jpg')).toBe(true);
  expect(has(tree, 'View AMC Plans')).toBe(false);
  await press(tree, 'Updates, 1 new');
  expect(has(tree, 'Closed on Monday')).toBe(true);
  await press(tree, 'Back');
  expect(has(tree, 'Updates, 0 new')).toBe(true);
  await press(tree, 'Shop now');
  await openTab(tree, 'Account');
  await press(tree, 'Help and support');
  await press(tree, 'Open on Sunday?');
  expect(has(tree, 'Yes, until noon.')).toBe(true);
  await press(tree, 'Ask a question');
  await type(tree, 'Write your question', 'Do you come to Dewas?');
  await press(tree, 'Send');
  expect(has(tree, 'Waiting for reply')).toBe(true);
  server.activityOf('9000000000').requests[0].reply = 'Yes, every week.';
  await news();
  expect(has(tree, 'Yes, every week.')).toBe(true);
}, 60000);

test('prices, coupons and dates', () => {
  const { settings } = firstCatalog;
  const coupon = (name: string) => firstCatalog.coupons.find(c => c.name === name)!;
  expect(rupees(110000)).toBe('₹1,10,000');
  expect(percentOff(449, 499)).toBe(10);
  expect(deliveryFor(449, settings)).toBe(49);
  expect(deliveryFor(499, settings)).toBe(0);
  expect(discountFor(coupon('GARDEN15'), 4999)).toBe(300);
  expect(discountFor(coupon('FARM5'), 900)).toBe(0);
  expect(nextDays(2, new Date(2026, 11, 31))).toEqual(['Fri, 1 Jan', 'Sat, 2 Jan']);
});

test('online payment opens after booking; only the server says that it is paid', async () => {
  const alert = jest.spyOn(Dialog, 'alert').mockImplementation(() => {});
  const open = RazorpayCheckout.open as jest.Mock;
  server.catalog.settings.payOnline = true;
  const tree = await openHome();
  await press(tree, 'Add Snake Plant');
  await press(tree, 'Cart, 1 items');
  await press(tree, 'Checkout');
  await addAddress(tree);

  // The person closes the payment page: booked, not paid.
  open.mockRejectedValueOnce({ code: 0 });
  await press(tree, 'Place order, ₹498');
  expect(open).toHaveBeenCalledTimes(1);
  expect(open.mock.calls[0][0]).toMatchObject({
    key: 'rzp_test_x', order_id: 'order_AD1001', amount: 49800, currency: 'INR',
    prefill: { contact: '+919000000000', method: 'upi' },
  });
  expect(alert).toHaveBeenLastCalledWith('Not paid yet', expect.stringContaining('AD1001'), undefined, expect.anything());
  expect(has(tree, 'Almost done')).toBe(true);

  // The page says paid, but the server has not seen the money.
  open.mockResolvedValueOnce({ razorpay_payment_id: 'pay_1' });
  await press(tree, 'Pay ₹498 online');
  expect(alert).toHaveBeenLastCalledWith('Checking your payment', expect.any(String), undefined, expect.anything());

  // From the booking page, and this time it arrives.
  await press(tree, 'Track order');
  open.mockImplementationOnce(async () => { server.paidOnline.add('AD1001'); return {}; });
  await press(tree, 'Pay ₹498 online');
  expect(open).toHaveBeenCalledTimes(3);
  expect(alert).toHaveBeenCalledTimes(2);
  expect(has(tree, 'Paid')).toBe(true);
  expect(has(tree, 'Pay ₹498 online')).toBe(false);
  open.mockReset();
}, 60000);

test('a booking that waits for its payment says so, and can be paid in cash', async () => {
  jest.spyOn(Dialog, 'alert').mockImplementation(() => {});
  const open = RazorpayCheckout.open as jest.Mock;
  server.catalog.settings.payOnline = true;
  const tree = await openHome();
  await press(tree, 'Add Snake Plant');
  await press(tree, 'Cart, 1 items');
  await press(tree, 'Checkout');
  await addAddress(tree);
  open.mockRejectedValueOnce({ code: 0 });
  await press(tree, 'Place order, ₹498');
  expect(has(tree, 'Almost done')).toBe(true);
  await press(tree, 'Pay cash instead');
  expect(server.calls).toContain('POST /bookings/AD1001/cash');
  expect(has(tree, 'Order placed')).toBe(true);
  expect(has(tree, 'Pay cash instead')).toBe(false);
  open.mockReset();
}, 60000);

test('cash, or a server without Razorpay, opens no payment page', async () => {
  const open = RazorpayCheckout.open as jest.Mock;
  server.catalog.settings.payOnline = true;
  const tree = await openHome();
  await press(tree, 'Add Snake Plant');
  await press(tree, 'Cart, 1 items');
  await press(tree, 'Checkout');
  await addAddress(tree);
  await press(tree, 'Cash');
  await press(tree, 'Place order, ₹498');
  expect(has(tree, 'Order placed')).toBe(true);
  expect(open).not.toHaveBeenCalled();
  expect(has(tree, 'Pay ₹498 online')).toBe(true);
}, 60000);

describe('the map', () => {
  const ready = () => {
    mockMove.mockClear();
    Platform.OS = 'android';
  };
  const asked = () => server.calls.filter(c => c.includes('/maps/'));
  const allow = (answer: string) =>
    jest.spyOn(PermissionsAndroid, 'requestMultiple').mockResolvedValue({
      'android.permission.ACCESS_FINE_LOCATION': answer, 'android.permission.ACCESS_COARSE_LOCATION': answer,
    } as any);
  const os = Platform.OS;
  afterEach(() => { Platform.OS = os; });

  test('the header opens it, and the place where the person is becomes the address', async () => {
    ready();
    allow('granted');
    (Geolocation.getCurrentPosition as jest.Mock).mockImplementation(ok => ok({ coords: { latitude: 22.72, longitude: 75.86 } }));
    const tree = await openHome(true);
    await press(tree, 'Change address');
    await settle();
    expect(has(tree, 'Test Road, Test Nagar')).toBe(true);
    await press(tree, 'Use this place');
    await type(tree, 'House, flat or farm', '24');
    await press(tree, 'Save address');
    expect(server.users.get('9000000000')!.addresses).toMatchObject([
      { kind: 'Home', line: '24, Test Road, Test Nagar', city: 'Indore', pin: '452001', lat: 22.72, lng: 75.86 },
    ]);
    expect(has(tree, 'Explore Our Services')).toBe(true);
    expect(has(tree, '24, Test Road, Test Nagar, Indore')).toBe(true);
    // The saved place is where the map opens next time; the phone is not asked again.
    await press(tree, 'Change address');
    expect(tree.root.findByType('Map' as any).props.initialRegion).toMatchObject({ latitude: 22.72, longitude: 75.86 });
    expect(PermissionsAndroid.requestMultiple).toHaveBeenCalledTimes(1);
    await press(tree, 'Saved addresses');
    expect(has(tree, 'Add new address')).toBe(true);
  }, 30000);

  test('without the location a search finds the place', async () => {
    ready();
    allow('denied');
    const tree = await openHome(true);
    await press(tree, 'Change address');
    expect(mockMove).not.toHaveBeenCalled();
    expect(asked()).toEqual([]);
    await type(tree, 'Search a place', 'Rajw');
    await settle();
    await press(tree, 'Rajwada');
    await settle();
    expect(mockMove).toHaveBeenLastCalledWith(expect.objectContaining({ latitude: 22.718, longitude: 75.855 }));
    expect(asked()).toEqual(['POST /maps/search', 'POST /maps/place', 'POST /maps/address']);
    await press(tree, 'Use this place');
    expect(tree.root.findAll(n => n.props.value === '452001').length).toBeGreaterThan(0);
  }, 30000);

  test('when Google does not answer, the address can be typed', async () => {
    ready();
    allow('granted');
    server.mapDown = true;
    (Geolocation.getCurrentPosition as jest.Mock).mockImplementation(ok => ok({ coords: { latitude: 22.72, longitude: 75.86 } }));
    const tree = await openHome(true);
    await press(tree, 'Change address');
    await settle();
    expect(has(tree, 'Address not found')).toBe(true);
    await press(tree, 'Saved addresses');
    await addAddress(tree);
    expect(server.users.get('9000000000')!.addresses).toHaveLength(1);
  }, 30000);
});

describe('the lower part of Home', () => {
  const home = (tree: Tree) =>
    tree.root.findAll(n => n.props.testID === 'home' && typeof n.props.onScroll === 'function')[0].props;
  const scrollToEnd = async (tree: Tree) => {
    await act(async () => {
      home(tree).onScroll({ nativeEvent: {
        contentOffset: { x: 0, y: 2000 }, layoutMeasurement: { width: 400, height: 700 }, contentSize: { width: 400, height: 2700 },
      } });
    });
  };
  const products = (tree: Tree) =>
    new Set(tree.root.findAll(n => /^Save .* to wishlist$/.test(n.props.accessibilityLabel ?? ''))
      .map(n => n.props.accessibilityLabel)).size;

  test('a category opens the shop on that group, and Buy Plants shows all again', async () => {
    const tree = await openHome();
    const count = (group?: string) => server.catalog.products.filter(p => !group || p.group === group).length;
    for (const group of ['Seeds', 'Tools']) {
      await press(tree, `Shop ${group}`);
      expect(tree.root.findAll(n => Array.isArray(n.props.children) && n.props.children[0] === count(group) && n.props.children[1] === ' products').length).toBeGreaterThan(0);
      await openTab(tree, 'Home');
    }
    await press(tree, 'Buy Plants');
    expect(tree.root.findAll(n => Array.isArray(n.props.children) && n.props.children[0] === count() && n.props.children[1] === ' products').length).toBeGreaterThan(0);
  }, 30000);

  test('more products come while scrolling, until all are shown', async () => {
    const tree = await openHome();
    const before = products(tree);
    expect(has(tree, 'Did not find what you need?')).toBe(false);
    await scrollToEnd(tree);
    expect(products(tree)).toBeGreaterThan(before);
    await scrollToEnd(tree);
    await scrollToEnd(tree);
    expect(products(tree)).toBe(server.catalog.products.length);
    expect(has(tree, 'Did not find what you need?')).toBe(true);
  }, 30000);

  test('what the admin changes shows after pulling down; empty lists leave nothing behind', async () => {
    const tree = await openHome();
    expect(has(tree, 'Offers for You')).toBe(true);
    expect(has(tree, 'Latest News')).toBe(false);
    server.catalog.coupons = [];
    server.catalog.machines = [];
    server.catalog.faqs = [];
    server.catalog.notices = [{ id: 'n1', name: 'Diwali sale', text: 'From Monday', createdAt: 1 }];
    server.catalog.plans[0].name = 'New plan';
    await act(async () => { await home(tree).refreshControl.props.onRefresh(); });
    await settle();
    for (const gone of ['Offers for You', 'Machines on Rent', 'Common Questions']) {
      expect([gone, has(tree, gone)]).toEqual([gone, false]);
    }
    expect(has(tree, 'Diwali sale')).toBe(true);
    expect(has(tree, 'New plan')).toBe(true);
  }, 30000);

  test('every card opens its page', async () => {
    const tree = await openHome();
    for (const label of ['Offer GARDEN15', 'Rent Tractor 45 HP', 'Plan Basic Care', 'Spray Pesticide Spray', 'Service Lawn Care', 'See all, Common Questions']) {
      await press(tree, label);
      await press(tree, 'Back');
    }
    await press(tree, 'Can I cancel?');
    expect(has(tree, 'Yes, until the vendor is on the way')).toBe(true);
  }, 30000);
});

test('a service of one vendor is booked without choosing a vendor', async () => {
  const [first, second] = server.catalog.services;
  second.seller = { id: 'v1', name: 'Own Work' };
  const tree = await openHome();
  await press(tree, 'Book Service');
  await press(tree, first.name);
  await press(tree, 'Book now');
  expect(has(tree, 'Choose a vendor')).toBe(true);
  await press(tree, 'Back');
  await press(tree, 'Back');
  await press(tree, second.name);
  await press(tree, 'Book now');
  expect(has(tree, 'Service address')).toBe(true);
  expect(has(tree, 'Choose a vendor')).toBe(false);
}, 60000);

test('the cart stops a second seller before the checkout', async () => {
  const [first, second] = server.catalog.products;
  second.seller = { id: 'v1', name: 'Seed Shop' };
  second.rating = 0;
  const tree = await openHome();
  await press(tree, 'Buy Plants');
  await press(tree, `Add ${first.name}`);
  await press(tree, `Add ${second.name}`);
  await press(tree, 'Cart, 2 items');
  expect(has(tree, 'Sold by Seed Shop')).toBe(true);
  expect(has(tree, 'Sold by Agro Total')).toBe(true);
  expect(has(tree, 'One seller at a time')).toBe(true);
  expect(has(tree, '"Checkout"')).toBe(false);
  await press(tree, 'Decrease');
  expect(has(tree, 'One seller at a time')).toBe(false);
  await press(tree, 'Checkout');
  expect(has(tree, 'Deliver to')).toBe(true);
}, 60000);

test('a cancelled booking says why, and a bill opens as a PDF', async () => {
  const tree = await openHome();
  await press(tree, 'Add Snake Plant');
  await press(tree, 'Cart, 1 items');
  await press(tree, 'Checkout');
  await addAddress(tree);
  await press(tree, 'Place order, ₹498');
  await press(tree, 'Track order');
  await press(tree, 'Bill (PDF)');
  expect(mockPrint).toHaveBeenCalledTimes(1);
  expect(mockPrint.mock.calls[0][0]).toBe('AgroTotal-Bill-AD1001');
  expect(mockPrint.mock.calls[0][1]).toContain('₹498');
  const alert = jest.spyOn(Dialog, 'alert').mockImplementation(() => {});
  mockPrint.mockRejectedValueOnce(new Error('no printer'));
  await press(tree, 'Bill (PDF)');
  expect(alert.mock.calls[0][0]).toBe('Bill not opened');
  Object.assign(server.activityOf('9000000000').bookings[0], {
    cancelled: true, cancelReason: 'Seed Shop cannot do it: Not available',
  });
  await news();
  expect(has(tree, 'Seed Shop cannot do it: Not available')).toBe(true);
  expect(has(tree, 'Bill (PDF)')).toBe(false);
}, 60000);

test('the bill: typed text is never HTML, and a deposit that is back is not due', () => {
  const b: Booking = {
    id: 'AD1003', kind: 'rental', title: 'Tractor <b>45</b>', when: '', address: '1 "A" & B', step: 4,
    payment: 'Cash', details: [], createdAt: 0, history: [], paid: 0, refunded: 0,
    bill: [{ label: 'Rent', amount: 4200 }, { label: 'Refundable deposit', amount: 2000 }],
  };
  const html = billHtml(b, '<script>x</script>');
  expect(html).not.toMatch(/<script|<b>/);
  expect(html).toContain('1 &quot;A&quot; &amp; B');
  expect(html).toContain('Deposit given back');
  expect(dueOf(b)).toBe(4200);
  expect(dueOf({ ...b, step: 2 })).toBe(6200);
  expect(dueOf({ ...b, paid: 6200, refunded: 2000 })).toBe(0);
});

test('a dialog of the app asks first; cancel, the back button and a second tap are safe', async () => {
  const tree = await openHome();
  await openTab(tree, 'Account');
  await press(tree, 'Log out');
  expect(has(tree, 'Your cart and wishlist on this phone')).toBe(true);
  await press(tree, 'Stay');
  expect(has(tree, 'Your cart and wishlist on this phone')).toBe(false);

  const done = jest.fn();
  await act(async () => {
    Dialog.alert('First', 'One', [{ text: 'No', style: 'cancel' }, { text: 'Yes', onPress: done }]);
    Dialog.alert('Second');
  });
  expect(has(tree, '"First"')).toBe(true);
  expect(has(tree, '"Second"')).toBe(false);
  const yes = tree.root.findAll(n => n.props.accessibilityLabel === 'Yes' && n.props.onPress)[0].props.onPress;
  await act(async () => { yes(); yes(); });
  expect(done).toHaveBeenCalledTimes(1);
  expect(has(tree, '"Second"')).toBe(true);
  await act(async () => { tree.root.findAll(n => n.props.onRequestClose)[0].props.onRequestClose(); });
  expect(has(tree, '"Second"')).toBe(false);
}, 60000);
