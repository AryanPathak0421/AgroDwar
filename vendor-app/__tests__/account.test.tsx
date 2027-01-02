import { act } from 'react-test-renderer';
import { Dialog } from '../src/components/Dialog';
import { createAsyncStorage } from '@react-native-async-storage/async-storage';
import { addPhoto, answer, closeApp, has, lastAlert, logIn, openApp, openTab, press, type, wait } from '../test-utils/app';
import { approved, server } from '../test-utils/server';

const storage = createAsyncStorage('agrodwar-vendor');
beforeEach(async () => {
  await storage.clear();
  server.reset();
  jest.useFakeTimers();
  jest.spyOn(Dialog, 'alert').mockImplementation(() => {});
});
afterEach(() => jest.useRealTimers());

test('registration checks each step, survives a restart, is refused, corrected and approved', async () => {
  let tree = await openApp();
  await type(tree, 'Mobile number', '9000000000');
  await press(tree, 'Send OTP');
  server.next = { status: 401, message: 'Wrong OTP' };
  await type(tree, 'OTP', '9999');
  await press(tree, 'Verify');
  expect(lastAlert()[1]).toBe('Wrong OTP');
  await type(tree, 'OTP', '1234');
  await press(tree, 'Verify');
  await press(tree, 'Next');
  expect(lastAlert()[1]).toMatch('business name');
  await type(tree, 'Your name', 'Half Done');
  await closeApp(tree);

  tree = await openApp();
  expect(has(tree, 'Half Done')).toBe(true);
  await type(tree, 'Business name', 'Test Nursery');
  await press(tree, 'Next');
  await press(tree, 'Gardening services');
  await press(tree, 'Products');
  await press(tree, 'Next');
  await type(tree, 'Business address', '1 Test Street');
  await type(tree, 'City or district', 'Indore');
  await type(tree, 'PIN code', '452001');
  await press(tree, 'Next');
  await press(tree, 'Next');
  expect(lastAlert()[1]).toMatch('Identity proof');
  await addPhoto(tree, 'Identity proof, missing');
  await addPhoto(tree, 'Business proof, missing');
  await press(tree, 'Next');
  await type(tree, 'Account holder name', 'Test Vendor');
  await type(tree, 'Account number', '123456789012');
  await type(tree, 'IFSC', 'abcde1234f');
  await press(tree, 'Send for approval');
  expect(lastAlert()[1]).toMatch('PAN number');
  await type(tree, 'IFSC', 'abcd0123456');
  server.next = s => ({ ...approved(), status: 'review', online: false, mobile: s.mobile });
  await press(tree, 'Send for approval');
  expect(server.last()).toMatchObject({
    what: 'PUT /vendor/profile',
    body: {
      ownerName: 'Half Done', name: 'Test Nursery', kinds: ['service', 'order'], days: ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'],
      papers: { identity: 'file1.jpg', business: 'file2.jpg' }, ifsc: 'ABCD0123456',
    },
  });
  expect(has(tree, 'We are checking your details')).toBe(true);

  server.state = { ...server.state, status: 'rejected', reason: 'Photo is not clear' };
  await wait();
  expect(has(tree, 'Photo is not clear')).toBe(true);
  await press(tree, 'Change details');
  expect(has(tree, 'Your business')).toBe(true);
  server.state = approved({ online: false });
  await wait();
  expect(has(tree, 'You are offline')).toBe(true);
  await closeApp(tree);
}, 60000);

test('wallet, editing, a new kind of business and log out', async () => {
  server.reset(approved({
    money: { wallet: 1500, owed: 300, blocked: false, available: 900, waiting: 600, requested: 0, earned: 2000, paid: 500 },
    finished: [{ id: 'AD1', kind: 'service', title: 'Lawn', at: Date.now(), gross: 2222, commission: 222 }],
    ledger: [
      { id: 2, type: 'sale', text: 'Lawn, the vendor took cash', wallet: 0, owed: 300, walletAfter: 1500, owedAfter: 300, at: 6, bookingId: 'AD1' },
      { id: 1, type: 'payout', text: 'Paid by UPI, UTR1', wallet: -500, owed: 0, walletAfter: 1500, owedAfter: 0, at: 5, bookingId: null },
    ],
    notices: [{ id: 1, text: 'Your account is approved', at: 5, bookingId: null },
      { id: 'diwali', title: 'Diwali', text: 'The office is closed on Monday', at: 4, bookingId: null }],
    unseen: 1,
  }));
  let tree = await openApp();
  await logIn(tree);
  expect(has(tree, 'Total earnings, ₹2,000')).toBe(true);
  server.next = s => ({ ...s, unseen: 0 });
  await press(tree, 'Notifications, 1 new');
  expect(server.last().what).toBe('POST /vendor/notices/read');
  expect(has(tree, 'Your account is approved')).toBe(true);
  expect(has(tree, 'Diwali') && has(tree, 'The office is closed on Monday')).toBe(true);
  await press(tree, 'Back');

  await openTab(tree, 'Wallet');
  expect(has(tree, 'Paid by UPI, UTR1')).toBe(true);
  expect(has(tree, 'Commission you owe')).toBe(true);
  expect(has(tree, 'Lawn, the vendor took cash')).toBe(false);
  await press(tree, 'Commission owed');
  expect(has(tree, 'Lawn, the vendor took cash')).toBe(true);
  await press(tree, 'Withdraw');
  await type(tree, 'Amount (₹)', '100');
  await press(tree, 'Ask for the payout');
  expect(lastAlert()[1]).toMatch('₹500');
  await type(tree, 'Amount (₹)', '901');
  await press(tree, 'Ask for the payout');
  expect(lastAlert()[1]).toMatch('₹900');
  await type(tree, 'Amount (₹)', '900');
  server.next = s => ({ ...s, withdrawals: [{ id: 1, amount: 900, status: 'pending', reason: null, account: '9012', upi: 'test@bank', at: 9 }] });
  await type(tree, 'UPI ID', 'test');
  await press(tree, 'Ask for the payout');
  expect(lastAlert()[1]).toMatch('name@bank');
  await type(tree, 'UPI ID', 'test@bank');
  await addPhoto(tree, 'Add QR code');
  await press(tree, 'Ask for the payout');
  expect(server.last()).toEqual({
    what: 'POST /vendor/withdrawals',
    body: {
      amount: 900,
      details: { holder: 'Test Vendor', account: '123456789012', ifsc: 'ABCD0123456', mobile: '9000000000', upi: 'test@bank', qr: 'file1.jpg' },
    },
  });
  expect(has(tree, 'To account ending 9012 or test@bank')).toBe(true);
  expect(has(tree, 'Requested')).toBe(true);

  // A new kind of business asks for its papers before anything is sent.
  await openTab(tree, 'Account');
  await press(tree, 'What you offer');
  await press(tree, 'Equipment rental');
  const before = server.calls.length;
  await press(tree, 'Save');
  expect(server.calls.length).toBe(before);
  await addPhoto(tree, 'Machine ownership paper, missing');
  server.next = s => ({ ...s, checking: true, askedKinds: ['service', 'rental'] });
  await press(tree, 'Save');
  expect(server.last().body).toMatchObject({ kinds: ['service', 'rental'], papers: { ownership: 'file2.jpg', identity: 'a.jpg' } });
  expect(has(tree, 'Changes wait for approval')).toBe(true);
  await press(tree, 'Sales report');
  expect(has(tree, '₹2,222')).toBe(true);
  await press(tree, 'Back');

  await press(tree, 'Log out');
  await answer('Log out');
  expect(has(tree, 'Vendor login')).toBe(true);
  await closeApp(tree);
  tree = await openApp();
  expect(has(tree, 'Vendor login')).toBe(true);
  await closeApp(tree);
}, 60000);

test('without internet the last data stays; an ended login goes back to the start', async () => {
  server.reset(approved());
  let tree = await openApp();
  await logIn(tree);
  await closeApp(tree);
  server.down = true;
  tree = await openApp();
  expect(has(tree, 'No connection')).toBe(true);
  expect(has(tree, 'Test Nursery')).toBe(true);
  server.down = false;
  server.next = { status: 401, message: 'Please log in again' };
  await press(tree, 'Running jobs, 0');
  (globalThis.fetch as jest.Mock).mockImplementation(async () => ({ status: 401, text: async () => '{"message":"Please log in again"}' }));
  await wait();
  expect(has(tree, 'Vendor login')).toBe(true);
  await closeApp(tree);
}, 60000);

test('an app that was updated starts with what it had saved before', async () => {
  const old: Partial<ReturnType<typeof approved>> = approved();
  for (const key of ['payTo', 'categories', 'ledger', 'maxOwed'] as const) {
    delete old[key];
  }
  server.down = true;
  await storage.setItem('login.v1', JSON.stringify({ token: 'x', draft: null, state: { ...old, money: { balance: 5, available: 0, waiting: 0, requested: 0, earned: 0, paid: 0 } } }));
  const tree = await openApp();
  await openTab(tree, 'Wallet');
  expect(has(tree, 'Nothing here yet.')).toBe(true);
  await closeApp(tree);
}, 60000);

test('more commission owed than allowed stops payouts', async () => {
  server.reset(approved({ money: { wallet: 5000, owed: 2100, blocked: true, available: 0, waiting: 0, requested: 0, earned: 0, paid: 0 } }));
  const tree = await openApp();
  await logIn(tree);
  await openTab(tree, 'Wallet');
  expect(has(tree, 'More than ₹2,000 is open')).toBe(true);
  await closeApp(tree);
}, 60000);

test('damaged data starts at the login', async () => {
  const warn = jest.spyOn(console, 'warn').mockImplementation(() => {});
  await storage.setItem('login.v1', '{"token":"app');
  const tree = await openApp();
  expect(has(tree, 'Vendor login')).toBe(true);
  expect(warn).toHaveBeenCalled();
  await closeApp(tree);
}, 60000);

test('a photo is chosen from two large tiles', async () => {
  jest.restoreAllMocks();
  const tree = await openApp();
  const [camera, gallery] = [jest.fn(), jest.fn()];
  await act(async () => {
    Dialog.alert('Add a photo', undefined, [
      { text: 'Cancel', style: 'cancel' }, { text: 'Gallery', icon: 'image', onPress: gallery }, { text: 'Camera', icon: 'camera', onPress: camera },
    ]);
  });
  expect(has(tree, 'Add a photo')).toBe(true);
  await press(tree, 'Camera');
  expect([camera, gallery].map(f => f.mock.calls.length)).toEqual([1, 0]);
  expect(has(tree, 'Add a photo')).toBe(false);
  await closeApp(tree);
});
