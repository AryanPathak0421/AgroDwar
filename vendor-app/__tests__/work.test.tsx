import { Linking } from 'react-native';
import { Dialog } from '../src/components/Dialog';
import { createAsyncStorage } from '@react-native-async-storage/async-storage';
import { VendorState } from '../src/api';
import { addPhoto, answer, closeApp, flip, has, lastAlert, logIn, openApp, openTab, press, Tree, type, wait } from '../test-utils/app';
import { approved, item, job, server } from '../test-utils/server';

const storage = createAsyncStorage('agrodwar-vendor');
let tree: Tree;
const start = async (part: Partial<VendorState>) => {
  server.reset(approved(part));
  tree = await openApp();
  await logIn(tree);
};
beforeEach(async () => {
  await storage.clear();
  jest.useFakeTimers();
  jest.spyOn(Dialog, 'alert').mockImplementation(() => {});
});
afterEach(async () => {
  await closeApp(tree);
  jest.useRealTimers();
});

test('a request appears by itself, is accepted, done and paid', async () => {
  await start({});
  expect(has(tree, 'No new requests')).toBe(true);
  server.state = { ...server.state, jobs: [job({})] };
  await wait();
  await press(tree, 'Lawn mowing AD1001');
  expect(has(tree, 'Shown after you accept')).toBe(true);
  expect(has(tree, 'Directions')).toBe(false);
  server.move({ step: 1, customer: 'Asha', mobile: '9111111111', address: '12 Sample Road, Indore - 452001' });
  await press(tree, 'Accept');
  expect(server.last().what).toBe('POST /vendor/jobs/AD1001/accept');
  const url = jest.spyOn(Linking, 'openURL').mockResolvedValue(true as never);
  await press(tree, 'Directions');
  expect(url.mock.lastCall![0]).toContain('Sample%20Road');
  server.move({ step: 2 });
  await press(tree, 'Start travel');
  expect(server.last().body).toEqual({ from: 1 });
  server.move({ step: 3, needsCode: true });
  await press(tree, 'Start work');
  server.move({ photos: ['/photos/file1.jpg'] });
  await addPhoto(tree, 'Add photo');
  expect(server.last().body).toEqual({ photos: ['/photos/file1.jpg'] });
  await type(tree, "Customer's code", '9999');
  server.next = { status: 400, message: 'Wrong code' };
  await press(tree, 'Complete job');
  expect(lastAlert()[1]).toBe('Wrong code');
  await type(tree, "Customer's code", '4321');
  server.move({ step: 4, earned: { commission: 100, net: 900 } });
  await press(tree, 'Complete job');
  expect(server.last().body).toEqual({ from: 3, code: '4321' });
  expect(has(tree, '₹900')).toBe(true);
}, 60000);

test('a request that somebody else took disappears', async () => {
  await start({ jobs: [job({})] });
  await press(tree, 'Lawn mowing AD1001');
  server.next = { status: 409, message: 'Another vendor has taken this request' };
  server.state = { ...server.state, jobs: [] };
  await press(tree, 'Accept');
  expect(lastAlert()[1]).toMatch('Another vendor');
  expect(has(tree, 'not here any more')).toBe(true);
}, 60000);

test('a quotation, visits and a rejection', async () => {
  await start({ jobs: [job({ kind: 'b2b', title: 'Hotel garden', step: 1, customer: 'Hotel', bill: [], total: 0 })] });
  await press(tree, 'Running jobs, 1');
  await press(tree, 'Hotel garden AD1001');
  await press(tree, 'Make quotation');
  await press(tree, 'Send quotation');
  expect(lastAlert()[1]).toMatch('Every line');
  await type(tree, 'Work or item 1', 'Lawn');
  await type(tree, 'Amount 1 (₹)', '30000');
  await press(tree, 'Send quotation');
  expect(lastAlert()[1]).toMatch('note');
  await type(tree, 'Note for the customer', '10 days');
  server.move({ step: 2, quote: { status: 'change', note: '10 days', message: 'Cheaper please' } });
  await press(tree, 'Send quotation');
  expect(server.last().body).toEqual({ bill: [{ label: 'Lawn', amount: 30000 }], note: '10 days' });
  expect(has(tree, 'Cheaper please')).toBe(true);

  server.state = { ...server.state, jobs: [job({ kind: 'amc', step: 2, visitsTotal: 1, payment: 'Cash', toCollect: 1000 })] };
  await wait();
  server.move({ visits: [{ at: 1, text: 'Watered' }] });
  await type(tree, 'Visit report', 'Watered');
  await press(tree, 'Save visit');
  expect(has(tree, 'Take ₹1,000 in cash')).toBe(true);
  server.move({ step: 3 });
  await press(tree, 'Finish the plan');
  expect(server.last().body).toEqual({ from: 2 });

  server.state = { ...server.state, jobs: [job({})] };
  await wait();
  await press(tree, 'Reject');
  server.move({ cancelled: true });
  await press(tree, 'Too far away');
  expect(server.last().body).toEqual({ reason: 'Too far away' });
  await press(tree, 'Cancelled');
  expect(has(tree, 'Lawn mowing')).toBe(true);
}, 60000);

test('a damaged machine comes back', async () => {
  await start({ jobs: [job({ kind: 'rental', title: 'Tiller', payment: 'Cash', step: 2, deposit: 500, total: 1500, customer: 'Asha' })] });
  await press(tree, 'Running jobs, 1');
  await press(tree, 'Tiller AD1001');
  expect(has(tree, 'You hold the deposit of ₹500')).toBe(true);
  await press(tree, 'The machine is damaged');
  await type(tree, 'Damage charge (₹)', '200');
  await type(tree, 'What is damaged?', 'Broken light');
  server.move({ step: 3, deposit: 300 });
  await press(tree, 'Machine is back');
  expect(has(tree, 'give ₹300 of the deposit back to the customer in cash')).toBe(true);
  expect(server.last().body).toEqual({ from: 2, damage: { amount: 200, text: 'Broken light' } });
}, 60000);

test("a service of the office is offered at the vendor's rate", async () => {
  await start({});
  await openTab(tree, 'Listings');
  await press(tree, 'Add service');
  await press(tree, 'Send for approval');
  expect(lastAlert()[1]).toMatch('Choose a service');
  await press(tree, 'Lawn mowing');
  await press(tree, 'Send for approval');
  expect(lastAlert()[1]).toMatch('rate');
  await type(tree, 'Your rate (₹), per visit', '900');
  server.next = s => ({ ...s, items: [item({})] });
  await press(tree, 'Send for approval');
  expect(server.last()).toEqual({ what: 'POST /vendor/items/service', body: { baseId: 'lawn', price: 900 } });
  expect(has(tree, 'Waiting for approval')).toBe(true);
  server.state = { ...server.state, items: [item({ status: 'rejected', reason: 'Too high' })] };
  await wait();
  expect(has(tree, 'Too high')).toBe(true);
  // It is on the list once only.
  await press(tree, 'Add service');
  expect(has(tree, 'Nothing more to add')).toBe(true);
}, 60000);

test('a service that the office does not have is sent, with the percent of its category', async () => {
  await start({});
  await openTab(tree, 'Listings');
  await press(tree, 'Add service');
  await press(tree, 'Add a new service');
  await type(tree, 'Service name', 'Terrace garden');
  expect(has(tree, '10% of the price')).toBe(true);
  await press(tree, 'Design');
  expect(has(tree, '20% of the price')).toBe(true);
  await type(tree, 'Price (₹)', '5000');
  await press(tree, 'per project');
  await type(tree, 'Description', 'A garden on the roof');
  await type(tree, 'What the customer gets, one on each line', 'Plants\nSoil');
  await addPhoto(tree, 'Add photo');
  const data = {
    name: 'Terrace garden', group: 'Design', price: 5000, unit: 'per project', about: 'A garden on the roof',
    includes: ['Plants', 'Soil'], photo: '/photos/file1.jpg',
  };
  server.next = s => ({ ...s, items: [item({ baseId: null, data })] });
  await press(tree, 'Send for approval');
  expect(server.last()).toEqual({ what: 'POST /vendor/items/service', body: data });
  await press(tree, 'Edit Terrace garden');
  expect(has(tree, 'Edit service')).toBe(true);
}, 60000);

test('a product is added, switched off, changed and deleted', async () => {
  await start({ profile: { ...approved().profile, kinds: ['order'] } });
  await openTab(tree, 'Listings');
  await press(tree, 'Add product');
  await press(tree, 'Send for approval');
  expect(lastAlert()[1]).toMatch('Product name');
  await type(tree, 'Product name', 'Tulsi');
  await type(tree, 'Size or weight', '6 inch');
  await type(tree, 'Selling price (₹)', '100');
  await type(tree, 'MRP (₹)', '90');
  await type(tree, 'Pieces in stock', '6');
  await type(tree, 'Description', 'Healthy plant');
  await press(tree, 'Send for approval');
  expect(lastAlert()[1]).toMatch('MRP');
  await type(tree, 'MRP (₹)', '150');
  await press(tree, 'Send for approval');
  expect(lastAlert()[1]).toMatch('photo');
  await addPhoto(tree, 'Add photo');
  const data = { name: 'Tulsi', note: '6 inch', group: 'Plants', price: 100, mrp: 150, stock: 6, about: 'Healthy plant', photo: '/photos/file1.jpg' };
  const own = item({ kind: 'order', baseId: null, data, live: data, status: 'approved', stock: 4 });
  server.next = s => ({ ...s, items: [own] });
  await press(tree, 'Send for approval');
  expect(server.last()).toEqual({ what: 'POST /vendor/items/order', body: data });
  expect(has(tree, '4 in stock') || has(tree, '"4"," in stock"')).toBe(true);
  expect(has(tree, 'Live')).toBe(true);
  server.next = s => ({ ...s, items: [{ ...own, available: false }] });
  await flip(tree, 'Tulsi available', false);
  expect(server.last().body).toEqual({ available: false });
  expect(has(tree, 'Hidden')).toBe(true);
  await press(tree, 'Edit Tulsi');
  await type(tree, 'Selling price (₹)', '120');
  await press(tree, 'Save');
  expect(server.last()).toEqual({ what: 'PUT /vendor/items/x1', body: { ...data, price: 120, stock: 4 } });
  await press(tree, 'Edit Tulsi');
  await press(tree, 'Delete product');
  server.next = s => ({ ...s, items: [] });
  await answer('Delete');
  expect(server.last().what).toBe('DELETE /vendor/items/x1');
  expect(has(tree, 'No product yet')).toBe(true);
}, 60000);
