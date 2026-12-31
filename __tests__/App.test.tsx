import React from 'react';
import ReactTestRenderer from 'react-test-renderer';
import { Alert } from 'react-native';
import { createAsyncStorage } from '@react-native-async-storage/async-storage';
import App from '../App';
import {
  addSampleVisit, advance, answerQuote, Booking, BookingKind, canCancel, cancelBooking,
  createBooking, isActive, isDone, newId, statusText, STEPS, totalOf, waitsForAnswer,
} from '../src/data/bookings';
import { deliveryFor, discountFor, coupons, nextDays, percentOff, rupees } from '../src/pricing';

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
const storage = createAsyncStorage('agrodwar');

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
const has = (tree: Tree, text: string) =>
  JSON.stringify(tree.toJSON()).includes(text);

const openApp = async () => {
  let tree!: Tree;
  await act(async () => { tree = ReactTestRenderer.create(<App />); });
  await settle();
  return tree;
};
const closeApp = (tree: Tree) => act(async () => { tree.unmount(); });

const openHome = async () => {
  const tree = await openApp();
  await press(tree, 'Skip');
  await type(tree, 'Mobile number', '90000-00000');
  await press(tree, 'Send OTP');
  await type(tree, 'OTP', '1234');
  await press(tree, 'Verify');
  await type(tree, 'Your name', 'Test');
  await press(tree, 'Start');
  return tree;
};

beforeEach(async () => {
  await storage.clear();
  jest.useFakeTimers();
});
afterEach(() => jest.useRealTimers());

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
  expect(has(tree, 'Wrong OTP. Please try again.')).toBe(true);
  expect(has(tree, 'Tell us about you')).toBe(false);
  await press(tree, 'Change number');
  expect(has(tree, 'Login with mobile number')).toBe(true);
  expect(has(tree, 'Verify')).toBe(false);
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

  await press(tree, 'Test: next status');
  await press(tree, 'Test: next status');
  expect(has(tree, 'Cancel order')).toBe(false);
  await press(tree, 'Test: next status');
  expect(has(tree, 'Live tracking')).toBe(true);
  await press(tree, 'Test: next status');
  expect(has(tree, 'Test: next status')).toBe(false);
  expect(has(tree, 'Order again')).toBe(true);
  await press(tree, '4 stars');
  await press(tree, 'Send review');
  expect(has(tree, 'Your rating')).toBe(true);
  await press(tree, 'Back');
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
  await press(tree, 'Test: next status');
  await press(tree, 'Back');
  await press(tree, 'Add Areca Palm');
  await press(tree, 'Save Snake Plant to wishlist');
  await closeApp(tree);

  const text = (await storage.getItem('state.v1'))!;
  expect(text).not.toContain('photo');

  tree = await openApp();
  expect(has(tree, 'Explore Our Services')).toBe(true);
  expect(has(tree, 'Namaste, ')).toBe(true);
  expect(has(tree, '1 Test Street, Indore')).toBe(true);
  expect(has(tree, 'Cart, 1 items')).toBe(true);
  await press(tree, 'Open Snake Plant');
  expect(has(tree, 'Order AD1001')).toBe(true);
  expect(has(tree, 'Packed, now')).toBe(true);
  await press(tree, 'Back');

  // Logging out clears it all, also after the next start.
  await openTab(tree, 'Account');
  const alert = jest.spyOn(Alert, 'alert').mockImplementation(() => {});
  await press(tree, 'Log out');
  await act(async () => { alert.mock.lastCall![2]![1].onPress!(); });
  await settle();
  await closeApp(tree);
  tree = await openApp();
  expect(has(tree, 'Skip')).toBe(true);
  expect(JSON.parse((await storage.getItem('state.v1'))!)).toMatchObject({
    loggedIn: false, mobile: '', addresses: [], cart: {}, wishlist: [], bookings: [],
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

const sample = (kind: BookingKind): Booking =>
  createBooking(
    { kind, title: 'x', when: '', address: '', details: [], bill: [], visitsTotal: 2 },
    'AD1001',
  );

test('every kind of booking runs to its last step', () => {
  (Object.keys(STEPS) as BookingKind[]).forEach(kind => {
    let b = sample(kind);
    expect(canCancel(b)).toBe(true);
    for (let i = 0; i < 10; i++) {
      b = waitsForAnswer(b) ? answerQuote(b, { type: 'approve', payment: 'UPI' }) : advance(b);
    }
    expect(isDone(b)).toBe(true);
    expect(statusText(b)).toBe(STEPS[kind][STEPS[kind].length - 1]);
    expect(b.history).toHaveLength(STEPS[kind].length - 1);
    expect(cancelBooking(b)).toBe(b);
  });
});

test('quotations, visits and ids', () => {
  let b = advance(advance(sample('b2b')));
  expect(totalOf(b)).toBe(75000);
  expect(advance(b)).toBe(b);
  b = advance(answerQuote(b, { type: 'change', message: 'cheaper' }));
  expect([b.quote?.version, totalOf(b), waitsForAnswer(b)]).toEqual([2, 67500, true]);
  expect(isActive(answerQuote(b, { type: 'decline' }))).toBe(false);

  let amc = advance(advance(sample('amc')));
  for (let i = 0; i < 5; i++) {
    amc = addSampleVisit(amc);
  }
  expect(amc.visits).toHaveLength(2);

  expect(newId([])).toBe('AD1001');
  expect(newId([{ ...b, id: 'AD1007' }, b])).toBe('AD1008');
});

test('prices, coupons and dates', () => {
  expect(rupees(110000)).toBe('₹1,10,000');
  expect(percentOff(449, 499)).toBe(10);
  expect(deliveryFor(449)).toBe(49);
  expect(deliveryFor(499)).toBe(0);
  expect(discountFor(coupons.garden[1], 4999)).toBe(300);
  expect(discountFor(coupons.farm[1], 900)).toBe(0);
  expect(nextDays(2, new Date(2026, 11, 31))).toEqual(['Fri, 1 Jan', 'Sat, 2 Jan']);
});
