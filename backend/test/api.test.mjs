import assert from 'node:assert/strict';
import { execFile, execFileSync } from 'node:child_process';
import { createHmac } from 'node:crypto';
import { promisify } from 'node:util';
import { readFileSync, rmSync } from 'node:fs';
import { createServer } from 'node:http';
import { after, before, test } from 'node:test';
import { createApp } from '../dist/app.js';
import { hashPassword } from '../dist/admin/password.js';
import { PrismaService } from '../dist/prisma.service.js';

/** Answers like Razorpay: `gateway.pay(order, change)` is a customer who pays. */
const gateway = {
  orders: new Map(),
  refunds: [],
  /** How the next refunds go: processed, pending, refused or lost (done, but no answer). */
  refundAs: 'processed',
  made: 0,
  down: false,
  pay(id, change) {
    const order = gateway.orders.get(id);
    order.payments.push({ id: `pay_${id}_${order.payments.length}`, status: 'captured', amount: order.amount, currency: 'INR', method: 'upi', ...change });
  },
};
const fake = createServer(async (request, response) => {
  let text = '';
  for await (const part of request) text += part;
  const right = request.headers.authorization === `Basic ${Buffer.from('rzp_test_only:only-for-tests').toString('base64')}`;
  const [, what, id, action] = request.url.split('?')[0].split('/');
  let answer;
  if (right && !gateway.down) {
    if (what === 'orders' && !id) {
      answer = { id: `order_${++gateway.made}`, ...JSON.parse(text), payments: [] };
      gateway.orders.set(answer.id, answer);
    } else if (what === 'orders') {
      answer = { items: gateway.orders.get(id)?.payments ?? [] };
    } else if (action === 'capture') {
      answer = [...gateway.orders.values()].flatMap(o => o.payments).find(p => p.id === id);
      answer.status = 'captured';
    } else if (action === 'refund') {
      const body = JSON.parse(text);
      if (gateway.refundAs === 'refused') {
        response.writeHead(400, { 'content-type': 'application/json' }).end(JSON.stringify({ error: { description: 'Not enough balance' } }));
        return;
      }
      const made = { id: `rfnd_${++gateway.made}`, payment: id, ...body, status: gateway.refundAs === 'pending' ? 'pending' : 'processed' };
      gateway.refunds.push(made);
      answer = gateway.refundAs === 'lost' ? undefined : made;
    } else if (action === 'refunds') {
      answer = { items: gateway.refunds.filter(x => x.payment === id) };
    }
  }
  response.writeHead(answer ? 200 : 500, { 'content-type': 'application/json' }).end(JSON.stringify(answer ?? {}));
});

/** Answers like Google Maps. */
const google = { asked: [], down: false, results: [] };
const fakeGoogle = createServer(async (request, response) => {
  let text = '';
  for await (const part of request) text += part;
  google.asked.push({ url: request.url, body: text && JSON.parse(text) });
  const inUrl = request.url.startsWith('/maps/');
  const right = inUrl ? request.url.includes('key=maps-only-for-tests') : request.headers['x-goog-api-key'] === 'maps-only-for-tests';
  let status = 200;
  let answer;
  if (!right || google.down) {
    status = inUrl ? 200 : 403;
    answer = { status: 'REQUEST_DENIED', error_message: 'secret reason' };
  } else if (inUrl) {
    answer = { status: google.results.length ? 'OK' : 'ZERO_RESULTS', results: google.results };
  } else if (request.url === '/v1/places:autocomplete') {
    answer = { suggestions: [
      { placePrediction: { placeId: 'place-1', structuredFormat: { mainText: { text: 'Rajwada' }, secondaryText: { text: 'Indore' } } } },
      { queryPrediction: {} },
    ] };
  } else {
    answer = request.url.includes('/gone-1') ? {} : { location: { latitude: 22.718, longitude: 75.855 } };
  }
  response.writeHead(status, { 'content-type': 'application/json' }).end(JSON.stringify(answer));
});

let app, db, base;
before(async () => {
  await new Promise(done => fake.listen(5443, '127.0.0.1', done));
  await new Promise(done => fakeGoogle.listen(5444, '127.0.0.1', done));
  app = await createApp(['error']);
  await app.listen(0, '127.0.0.1');
  base = `${await app.getUrl()}/v1`;
  db = app.get(PrismaService);
});
after(async () => {
  await app.close();
  fake.closeAllConnections();
  fake.close();
  fakeGoogle.closeAllConnections();
  fakeGoogle.close();
});

async function call(method, path, body, token) {
  const response = await fetch(base + path, {
    method,
    headers: {
      ...(body && { 'content-type': 'application/json' }),
      ...(token && { authorization: `Bearer ${token}` }),
    },
    body: body && JSON.stringify(body),
  });
  const text = await response.text();
  return { status: response.status, body: text ? JSON.parse(text) : null };
}
const sendOtp = mobile => call('POST', '/auth/otp', { mobile });
const verify = (mobile, code = '1234') => call('POST', '/auth/verify', { mobile, code });
/** Makes the codes of a number look older than they are. */
const age = (mobile, seconds) =>
  db.$executeRaw`UPDATE "OtpCode" SET "createdAt" = "createdAt" - make_interval(secs => ${seconds}::float8),
    "expiresAt" = "expiresAt" - make_interval(secs => ${seconds}::float8) WHERE mobile = ${mobile}`;
async function logIn(mobile) {
  assert.equal((await sendOtp(mobile)).status, 200);
  const result = await verify(mobile);
  assert.equal(result.status, 200);
  return result.body;
}
const home = { kind: 'Home', line: ' 12 Test Road ', city: 'Indore', pin: '452001' };

test('health', async () => {
  assert.deepEqual(await call('GET', '/health'), { status: 200, body: { ok: true } });
});

test('a new customer logs in, fills the profile and logs in again', async () => {
  const mobile = '9000000001';
  const first = await logIn(mobile);
  assert.equal(first.me.name, null);
  const saved = await call('PUT', '/me/profile', { name: ' Asha ', kind: 'Business' }, first.token);
  assert.equal(saved.body.name, 'Asha');
  await age(mobile, 31);
  const second = await logIn(mobile);
  assert.equal(second.me.name, 'Asha');
  const { body } = await call('GET', '/me', undefined, second.token);
  assert.deepEqual(body, {
    mobile, name: 'Asha', kind: 'Business', defaultAddressId: null, addresses: [],
  });
});

test('logging out ends that login only', async () => {
  const mobile = '9000000002';
  const phone = await logIn(mobile);
  await age(mobile, 31);
  const tablet = await logIn(mobile);
  assert.equal((await call('POST', '/auth/logout', undefined, phone.token)).status, 204);
  assert.equal((await call('GET', '/me', undefined, phone.token)).status, 401);
  assert.equal((await call('GET', '/me', undefined, tablet.token)).status, 200);
});

test('no login, a made up token and an old login are refused', async () => {
  assert.equal((await call('GET', '/me')).status, 401);
  assert.equal((await call('GET', '/me', undefined, 'made-up')).status, 401);
  const { token } = await logIn('9000000003');
  await db.session.updateMany({
    where: { user: { mobile: '9000000003' } },
    data: { expiresAt: new Date(Date.now() - 1000) },
  });
  assert.equal((await call('GET', '/me', undefined, token)).status, 401);
});

test('an OTP works once, for five minutes', async () => {
  const mobile = '9000000004';
  assert.equal((await verify(mobile)).status, 401);
  await logIn(mobile);
  assert.equal((await verify(mobile)).status, 401);
  await age(mobile, 31);
  await sendOtp(mobile);
  await age(mobile, 301);
  assert.match((await verify(mobile)).body.message, /expired/);
});

test('the same OTP sent twice at once logs in once', async () => {
  const mobile = '9000000005';
  await sendOtp(mobile);
  const results = await Promise.all([verify(mobile), verify(mobile), verify(mobile)]);
  assert.deepEqual(results.map(r => r.status).sort(), [200, 401, 401]);
});

test('five wrong tries block the code, also when sent together', async () => {
  const mobile = '9000000006';
  await sendOtp(mobile);
  const wrong = await Promise.all(Array.from({ length: 8 }, () => verify(mobile, '9999')));
  assert.equal(wrong.filter(r => /Wrong OTP/.test(r.body.message)).length, 5);
  assert.equal((await verify(mobile)).status, 401);
});

test('OTPs are limited: 30 seconds apart, five in an hour', async () => {
  const mobile = '9000000007';
  const together = await Promise.all([sendOtp(mobile), sendOtp(mobile), sendOtp(mobile)]);
  assert.deepEqual(together.map(r => r.status).sort(), [200, 429, 429]);
  for (let i = 0; i < 4; i++) {
    await age(mobile, 31);
    assert.equal((await sendOtp(mobile)).status, 200);
  }
  await age(mobile, 31);
  assert.match((await sendOtp(mobile)).body.message, /after an hour/);
  await age(mobile, 3600);
  assert.equal((await sendOtp(mobile)).status, 200);
});

test('codes and tokens are never stored as they are', async () => {
  const { token } = await logIn('9000000008');
  const rows = JSON.stringify([await db.session.findMany(), await db.otpCode.findMany()]);
  assert.ok(!rows.includes(token));
  assert.ok(!rows.includes('"1234"'));
});

test('on the live server only testers get an OTP until SMS works', () => {
  const send = mobile => {
    const script = `const { SmsService } = await import('./dist/auth/sms.service.js');
      await new SmsService().sendOtp('${mobile}', '4821').catch(error => console.log(error.message));`;
    return execFileSync(process.execPath, ['--input-type=module', '-e', script], {
      encoding: 'utf8',
      env: {
        ...process.env, NODE_ENV: 'production', OTP_TEST_CODE: '', RAZORPAY_KEY_ID: '', RAZORPAY_KEY_SECRET: '',
        OTP_TESTERS: '9000000081, 9000000082',
      },
    });
  };
  assert.match(send('9000000082'), /0082: 4821/);
  assert.match(send('9000000083'), /not open yet/);
  assert.doesNotMatch(send('9000000083'), /4821/);
});

test('on the live server testers get the fixed OTP, others never do', async () => {
  const script = `const { AuthService } = await import("./dist/auth/auth.service.js");
    const codes = async mobile => {
      const seen = new Set();
      const auth = new AuthService({ $transaction: async () => ({ id: 1 }) }, { sendOtp: async (_, code) => seen.add(code) });
      for (let i = 0; i < 20; i++) await auth.sendOtp(mobile);
      return [...seen];
    };
    console.log(JSON.stringify([await codes("9000000081"), (await codes("9000000083")).length > 5]));`;
  // Not the Sync one: while that waits, the server closes the idle connections of this test.
  const { stdout } = await promisify(execFile)(process.execPath, ['--input-type=module', '-e', script], {
    encoding: 'utf8',
    env: {
      ...process.env, NODE_ENV: 'production', OTP_TEST_CODE: '', RAZORPAY_KEY_ID: '', RAZORPAY_KEY_SECRET: '',
      OTP_TESTERS: '9000000081',
    },
  });
  assert.deepEqual(JSON.parse(stdout), [['1234'], true]);
});

test('wrong details get one clear sentence', async () => {
  const { token } = await logIn('9000000009');
  const cases = [
    ['POST', '/auth/otp', { mobile: '12345' }, /10 digit/],
    ['POST', '/auth/otp', { mobile: { a: 1 } }, /10 digit/],
    ['POST', '/auth/verify', { mobile: '9000000009', code: '12' }, /4 digit/],
    ['PUT', '/me/profile', { name: '   ', kind: 'Individual' }, /name/],
    ['PUT', '/me/profile', { name: 'A', kind: 'Admin' }, /Individual or Business/],
    ['POST', '/me/addresses', { ...home, pin: '012345' }, /PIN/],
    ['POST', '/me/addresses', { ...home, lat: 200 }, /location/],
  ];
  for (const [method, path, body, message] of cases) {
    const result = await call(method, path, body, token);
    assert.equal(result.status, 400, path);
    assert.match(result.body.message, message);
  }
});

test('addresses: the newest is in use, another can be chosen, and removed', async () => {
  const { token } = await logIn('9000000010');
  const one = (await call('POST', '/me/addresses', home, token)).body;
  assert.equal(one.addresses[0].line, '12 Test Road');
  const two = (await call('POST', '/me/addresses', { ...home, kind: 'Farm', lat: 22.7, lng: 75.8 }, token)).body;
  const [first, second] = two.addresses.map(a => a.id);
  assert.equal(two.defaultAddressId, second);
  const chosen = await call('PUT', `/me/addresses/${first}/default`, undefined, token);
  assert.equal(chosen.body.defaultAddressId, first);
  const left = await call('DELETE', `/me/addresses/${first}`, undefined, token);
  assert.equal(left.body.defaultAddressId, second);
  const none = await call('DELETE', `/me/addresses/${second}`, undefined, token);
  assert.deepEqual([none.body.defaultAddressId, none.body.addresses], [null, []]);
  assert.equal((await call('DELETE', '/me/addresses/abc', undefined, token)).status, 400);
});

test("one customer cannot touch another's address", async () => {
  const owner = await logIn('9000000011');
  const other = await logIn('9000000012');
  const { addresses: [{ id }] } = (await call('POST', '/me/addresses', home, owner.token)).body;
  assert.equal((await call('PUT', `/me/addresses/${id}/default`, undefined, other.token)).status, 404);
  assert.equal((await call('DELETE', `/me/addresses/${id}`, undefined, other.token)).status, 404);
  assert.equal((await call('GET', '/me', undefined, owner.token)).body.addresses.length, 1);
});

test('at most 20 addresses, also when sent together', async () => {
  const { token } = await logIn('9000000013');
  const all = await Promise.all(Array.from({ length: 23 }, () => call('POST', '/me/addresses', home, token)));
  assert.equal(all.filter(r => r.status === 201).length, 20);
});

test('the catalog is open to all and starts the same as in the app', async () => {
  const { status, body } = await call('GET', '/catalog');
  assert.equal(status, 200);
  const first = JSON.parse(readFileSync('prisma/catalog.json', 'utf8'));
  assert.deepEqual(body, { ...first, settings: { ...first.settings, payOnline: true } });
});

test('catalog changes show up, and seeding again keeps them', async () => {
  await db.product.update({ where: { id: 'snake' }, data: { price: 399, soldOut: true } });
  await db.service.update({ where: { id: 'lawn' }, data: { active: false } });
  await db.machine.update({ where: { id: 'pump' }, data: { position: 1 } });
  execFileSync(process.execPath, ['dist/seed.js']);
  const { body } = await call('GET', '/catalog');
  const snake = body.products.find(p => p.id === 'snake');
  assert.deepEqual([snake.price, snake.soldOut], [399, true]);
  assert.ok(!body.services.some(s => s.id === 'lawn'));
  assert.equal(body.machines[0].id, 'pump');
  await db.product.update({ where: { id: 'snake' }, data: { price: 449, soldOut: false } });
});

test('the database refuses impossible prices', async () => {
  const change = (table, id, data) => db[table].update({ where: { id }, data });
  await assert.rejects(change('product', 'areca', { price: 0 }));
  await assert.rejects(change('product', 'areca', { price: 5000 }));
  await assert.rejects(change('service', 'rooftop', { price: -1 }));
  await assert.rejects(change('machine', 'tractor', { deposit: -1 }));
});

/* ---------- Admin ---------- */

const PASSWORD = 'only for these tests';
const newAdmin = async email =>
  db.admin.create({ data: { email, passwordHash: await hashPassword(PASSWORD) } });
/** Like a browser: keeps the cookie. */
async function admin(method, path, body, cookie, headers = {}) {
  const raw = Buffer.isBuffer(body);
  const response = await fetch(`${base}/admin${path}`, {
    method,
    headers: {
      ...(body && { 'content-type': raw ? 'image/png' : 'application/json' }),
      ...(cookie && { cookie }),
      ...headers,
    },
    body: raw ? body : body && JSON.stringify(body),
  });
  const text = await response.text();
  return {
    status: response.status,
    body: text ? JSON.parse(text) : null,
    setCookie: response.headers.get('set-cookie'),
  };
}
async function adminLogin(email) {
  const result = await admin('POST', '/login', { email, password: PASSWORD });
  assert.equal(result.status, 200);
  return result.setCookie.split(';')[0];
}
const fern = {
  name: 'Boston Fern', note: 'Hanging', group: 'Plants', price: 299, mrp: 399, rating: 4.5,
  about: 'Soft fern.', photo: null, soldOut: false, position: 500, home: null, active: true,
};

test('admin login: cookie is locked down, wrong details and logout are refused', async () => {
  await newAdmin('a@example.com');
  const wrong = await admin('POST', '/login', { email: 'a@example.com', password: 'wrong' });
  const unknown = await admin('POST', '/login', { email: 'b@example.com', password: 'wrong' });
  assert.deepEqual([wrong.status, wrong.body.message], [unknown.status, unknown.body.message]);
  assert.equal(wrong.status, 401);
  const right = await admin('POST', '/login', { email: ' A@Example.com ', password: PASSWORD });
  assert.match(right.setCookie, /HttpOnly/);
  assert.match(right.setCookie, /SameSite=Strict/);
  const cookie = right.setCookie.split(';')[0];
  assert.deepEqual((await admin('GET', '/me', null, cookie)).body.role, 'super');
  assert.equal((await admin('POST', '/logout', null, cookie)).status, 204);
  assert.equal((await admin('GET', '/me', null, cookie)).status, 401);
});

test('ten wrong passwords lock an admin for a while', async () => {
  await newAdmin('lock@example.com');
  for (let i = 0; i < 10; i++) {
    await admin('POST', '/login', { email: 'lock@example.com', password: 'wrong' });
  }
  const login = () => admin('POST', '/login', { email: 'lock@example.com', password: PASSWORD });
  assert.equal((await login()).status, 429);
  await db.admin.update({
    where: { email: 'lock@example.com' },
    data: { lockedUntil: new Date(Date.now() - 1000) },
  });
  assert.equal((await login()).status, 200);
});

test('customers, strangers and other websites cannot use the admin calls', async () => {
  const { token } = await logIn('9000000020');
  for (const [method, path] of [
    ['GET', '/dashboard'], ['GET', '/customers'], ['GET', '/lists/products'], ['POST', '/lists/products'],
    ['PUT', '/lists/products/areca'], ['DELETE', '/lists/products/areca'], ['GET', '/trends'], ['GET', '/lists/vendors'], ['POST', '/photos'], ['GET', '/bookings?kinds=order'],
    ['GET', '/bookings/1001'], ['POST', '/bookings/1001/step'], ['POST', '/bookings/1001/vendor'], ['POST', '/bookings/1001/charge'], ['GET', '/machine-use'],
    ['POST', '/bookings/1001/visit'], ['POST', '/bookings/1001/quote'], ['POST', '/bookings/1001/cancel'],
    ['POST', '/bookings/1001/payment'], ['GET', '/payments'], ['POST', '/payouts'], ['GET', '/subscriptions'],
    ['POST', '/vendors/x/subscription'], ['POST', '/subscriptions/1/payment'], ['POST', '/subscriptions/1/cancel'], ['GET', '/reviews'],
    ['GET', '/report?from=2027-01-01&to=2027-01-02'], ['GET', '/requests'], ['POST', '/requests/1/reply'],
    ['GET', '/settings'], ['PUT', '/settings'], ['GET', '/vendors'], ['GET', '/vendors/x'], ['POST', '/vendors/x/decision'],
    ['PUT', '/vendors/x/commission'], ['POST', '/vendors/x/payin'], ['GET', `/papers/${'a'.repeat(24)}.png`],
    ['GET', '/vendor-items'], ['POST', '/vendor-items/x/decision'], ['GET', '/withdrawals'], ['POST', '/withdrawals/1/decision'],
    ['POST', '/withdrawals/1/approve'], ['GET', '/categories'], ['POST', '/categories'], ['PUT', '/categories/1'], ['GET', '/ledger'],
    ['GET', '/finance-report?from=2027-01-01&to=2027-01-02'], ['POST', '/vendors/x/offset'], ['POST', '/bookings/1001/refund'],
    ['GET', '/team'], ['POST', '/team'], ['PUT', '/team/x'], ['GET', '/audit'],
  ]) {
    const body = method === 'GET' ? null : fern;
    assert.equal((await admin(method, path, body)).status, 401, path);
    const customer = await admin(method, path, body, null, { authorization: `Bearer ${token}` });
    assert.equal(customer.status, 401, path);
  }
  await newAdmin('c@example.com');
  const cookie = await adminLogin('c@example.com');
  const other = await admin('POST', '/lists/products', fern, cookie, { 'sec-fetch-site': 'cross-site' });
  assert.equal(other.status, 403);
});

test('an admin adds and changes items; the app sees it', async () => {
  await newAdmin('d@example.com');
  const cookie = await adminLogin('d@example.com');
  const inApp = async (kind, id) => (await call('GET', '/catalog')).body[kind].find(x => x.id === id);

  const added = await admin('POST', '/lists/products', fern, cookie);
  assert.equal(added.status, 201);
  const { id } = added.body;
  assert.match(id, /^boston-fern-/);
  assert.equal((await inApp('products', id)).price, 299);

  const cheaper = await admin('PUT', `/lists/products/${id}`, { ...added.body, price: 199, soldOut: true }, cookie);
  assert.equal(cheaper.status, 200);
  assert.deepEqual([(await inApp('products', id)).price, (await inApp('products', id)).soldOut], [199, true]);
  // The first version is old now.
  const old = await admin('PUT', `/lists/products/${id}`, { ...added.body, price: 1 }, cookie);
  assert.equal(old.status, 409);
  await admin('PUT', `/lists/products/${id}`, { ...cheaper.body, active: false }, cookie);
  assert.equal(await inApp('products', id), undefined);

  // Every row of the starting catalog can be saved as it is.
  for (const kind of ['services', 'products', 'machines', 'plans', 'sprays', 'coupons', 'banners', 'faqs']) {
    const { body } = await admin('GET', `/lists/${kind}`, null, cookie);
    assert.ok(body.length > 0, kind);
    for (const row of body) {
      const saved = await admin('PUT', `/lists/${kind}/${row.id}`, row, cookie);
      assert.equal(saved.status, 200, `${row.id}: ${saved.body.message}`);
      assert.deepEqual({ ...saved.body, updatedAt: '' }, { ...row, updatedAt: '' });
    }
  }
  assert.equal((await admin('PUT', '/lists/products/none', { ...cheaper.body }, cookie)).status, 404);
});

test('a deleted product is gone, stays gone and keeps its name in reports', async () => {
  const c = await customer('9000000033');
  const a = await boss('del@example.com');
  const { body: item } = await a.post('/lists/products', { ...fern, name: 'Short Lived' });
  assert.equal((await c.book('order', { items: { [item.id]: 2, snake: 1 }, total: item.price * 2 + 449 })).status, 201);
  assert.equal((await a.del(`/lists/products/${item.id}`)).status, 204);
  assert.equal((await a.del(`/lists/products/${item.id}`)).status, 404);
  assert.equal((await a.del('/lists/services/lawn')).status, 400);
  assert.ok(!(await call('GET', '/catalog')).body.products.some(p => p.id === item.id));
  assert.equal((await c.first()).title, 'Short Lived and 1 more');
  assert.equal((await c.book('order', { items: { [item.id]: 1 }, total: item.price })).status, 409);

  const trends = await a.get('/trends?days=7');
  assert.equal(trends.days.length, 7);
  assert.equal(trends.days.at(-1).day, new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Kolkata' }).format(new Date()));
  assert.equal(trends.days.reduce((n, d) => n + d.bookings, 0), await db.booking.count());
  assert.equal(Object.values(trends.states).reduce((n, x) => n + x, 0), await db.booking.count());
  assert.equal(trends.top.find(x => x.name === 'Short Lived').count, 2);
  assert.equal((await a.get('/trends?days=5000')).statusCode, 400);

  // Starting the server fills empty tables only.
  const areca = await db.product.delete({ where: { id: 'areca' } });
  execFileSync(process.execPath, ['dist/seed.js']);
  assert.equal(await db.product.findUnique({ where: { id: 'areca' } }), null);
  await db.product.create({ data: areca });
});

test('wrong item details are refused with a clear sentence', async () => {
  await newAdmin('e@example.com');
  const cookie = await adminLogin('e@example.com');
  for (const [change, message] of [
    [{ price: 0 }, /Price/], [{ price: 10.5 }, /whole rupees/], [{ price: null }, /Price/],
    [{ price: '100' }, /Price/], [{ mrp: 100 }, /MRP cannot be lower/], [{ name: '  ' }, /Name/],
    [{ rating: 6 }, /Rating/], [{ home: 0 }, /Home/], [{ photo: 'javascript:alert(1)' }, /photo/],
    [{ photo: '/photos/../.env' }, /photo/], [{ soldOut: undefined }, /stock/],
  ]) {
    const result = await admin('POST', '/lists/products', { ...fern, ...change }, cookie);
    assert.equal(result.status, 400, JSON.stringify(change));
    assert.match(result.body.message, message);
  }
});

test('photos: real pictures only, and they can be opened', async () => {
  await newAdmin('f@example.com');
  const cookie = await adminLogin('f@example.com');
  const png = Buffer.concat([Buffer.from('89504e470d0a1a0a', 'hex'), Buffer.alloc(20)]);
  const saved = await admin('POST', '/photos', png, cookie);
  assert.equal(saved.status, 201);
  const opened = await fetch(base.replace('/v1', saved.body.photo));
  assert.equal(opened.headers.get('content-type'), 'image/png');
  assert.ok(Buffer.from(await opened.arrayBuffer()).equals(png));
  rmSync(`uploads${saved.body.photo.replace('/photos', '')}`);
  assert.equal((await admin('POST', '/photos', Buffer.from('<script>'), cookie)).status, 400);
  assert.equal((await admin('POST', '/photos', Buffer.alloc(4_000_000), cookie)).status, 413);
});

test('dashboard counts and customer search', async () => {
  await newAdmin('g@example.com');
  const cookie = await adminLogin('g@example.com');
  const before = (await admin('GET', '/dashboard', null, cookie)).body;
  const { token } = await logIn('9000000031');
  await logIn('9000000032');
  await call('PUT', '/me/profile', { name: 'Search Me', kind: 'Business' }, token);
  await db.product.update({ where: { id: 'areca' }, data: { soldOut: true } });
  const after = (await admin('GET', '/dashboard', null, cookie)).body;
  assert.equal(after.customers, before.customers + 2);
  assert.equal(after.newCustomers, before.newCustomers + 2);
  assert.ok(after.soldOut.some(x => x.id === 'areca'));
  await db.product.update({ where: { id: 'areca' }, data: { soldOut: false } });

  const find = async q => (await admin('GET', `/customers?q=${encodeURIComponent(q)}`, null, cookie)).body;
  const byName = await find('search me');
  assert.deepEqual([byName.total, byName.rows[0].mobile, byName.rows[0].kind], [1, '9000000031', 'Business']);
  assert.equal((await find('9000000032')).rows[0].name, null);
  assert.equal((await find('nobody here')).total, 0);
  const all = (await admin('GET', '/customers', null, cookie)).body;
  assert.equal(all.rows[0].mobile, '9000000032');
  const far = (await admin('GET', '/customers?page=1000', null, cookie)).body;
  assert.deepEqual([far.total, far.rows], [all.total, []]);
  assert.equal((await admin('GET', '/customers?page=-1', null, cookie)).status, 400);
});

/* ---------- Bookings ---------- */

let made = 0;
/** A customer with a name and an address who can book. */
async function customer(mobile) {
  const { token } = await logIn(mobile);
  await call('PUT', '/me/profile', { name: `Customer ${mobile.slice(-2)}`, kind: 'Individual' }, token);
  const { body } = await call('POST', '/me/addresses', home, token);
  const addressId = body.defaultAddressId;
  return {
    token,
    book: (kind, input) =>
      call('POST', `/bookings/${kind}`, { key: `test-key-${++made}`, addressId, payment: 'UPI', ...input }, token),
    post: (path, input) => call('POST', path, input ?? {}, token),
    first: async () => (await call('GET', '/bookings', undefined, token)).body.bookings[0],
  };
}
async function boss(email) {
  await newAdmin(email);
  const cookie = await adminLogin(email);
  return {
    get: async path => (await admin('GET', path, null, cookie)).body,
    post: (path, body = {}) => admin('POST', path, body, cookie),
    put: (path, body) => admin('PUT', path, body, cookie),
    del: path => admin('DELETE', path, null, cookie),
  };
}
const num = id => Number(id.slice(2));

test('an order: the server works out the price and refuses a wrong one', async () => {
  const c = await customer('9000000041');
  const order = { items: { snake: 1 }, total: 498 };
  const placed = await c.book('order', { ...order, key: 'same-key-1' });
  assert.equal(placed.status, 201);
  const { id, bookings } = placed.body;
  assert.ok(num(id) >= 1001);
  const b = bookings[0];
  assert.deepEqual(
    [b.title, b.address, b.step, b.paid, b.details],
    ['Snake Plant', '12 Test Road, Indore - 452001', 0, 0, [['Snake Plant x 1', '₹449']]],
  );
  // Sent again after a lost answer: still one booking.
  const again = await c.book('order', { ...order, key: 'same-key-1' });
  assert.equal(again.body.id, id);
  assert.equal(again.body.bookings.length, 1);

  for (const [input, status, message] of [
    [{ total: 1 }, 409, /changed to ₹498/], [{ items: {} }, 400, /cart/], [{ items: { snake: -1 } }, 400, /cart/],
    [{ items: { snake: 1.5 } }, 400, /cart/], [{ items: { nothing: 1 } }, 409, /not available/],
    [{ items: { marigold: 1 } }, 409, /Marigold/], [{ payment: 'Gold' }, 400, /Payment/],
    [{ addressId: '018f0000-0000-7000-8000-000000000000' }, 404, /address/], [{ coupon: 'NOPE' }, 400, /coupon/i],
    [{ coupon: 'GARDEN15' }, 400, /coupon/i],
  ]) {
    const result = await c.book('order', { ...order, ...input });
    assert.equal(result.status, status, JSON.stringify([input, result.body]));
    assert.match(result.body.message, message);
  }
  assert.equal((await c.book('spaceship', order)).status, 404);
});

test('coupons: limits, one time use and the last day', async () => {
  const c = await customer('9000000042');
  const input = { items: { snake: 2 }, coupon: 'welcome50', total: 848 };
  const [one, two] = await Promise.all([c.book('order', input), c.book('order', input)]);
  assert.deepEqual([one.status, two.status].sort(), [201, 400]);
  const { id } = await c.first();
  // A cancelled booking gives the coupon back.
  assert.equal((await c.post(`/bookings/${id}/cancel`)).status, 200);
  assert.equal((await c.book('order', input)).status, 201);
  assert.equal((await c.book('order', { items: { snake: 2 }, coupon: 'GREEN10', total: 808 })).status, 201);
  await db.coupon.update({ where: { name: 'GREEN10' }, data: { endsOn: '2020-01-01' } });
  assert.equal((await c.book('order', { items: { snake: 2 }, coupon: 'GREEN10', total: 808 })).status, 400);
  assert.ok(!(await call('GET', '/catalog')).body.coupons.some(x => x.name === 'GREEN10'));
  await db.coupon.update({ where: { name: 'GREEN10' }, data: { endsOn: null } });
});

test('service, plan, rental and drone prices are the same as in the app', async () => {
  const c = await customer('9000000043');
  const when = 'Fri, 1 Jan, 8 - 10 am';
  for (const [kind, input, title] of [
    ['service', { serviceId: 'rooftop', when, note: 'Gate 2', total: 4699, coupon: 'GARDEN15' }, 'Rooftop Farming'],
    ['amc', { planId: 'standard', period: 'Yearly', when: 'Starts Fri, 1 Jan', total: 15290 }, 'Standard Care AMC'],
    ['rental', { machineId: 'tractor', unit: 'Day', count: 1, driver: true, delivery: true, when, total: 10900 }, 'Tractor 45 HP'],
    ['drone', { sprayId: 'orchard', crop: 'Wheat', unit: 'Hectare', area: 2.5, when, total: 4942 }, 'Drone Orchard Spray'],
  ]) {
    const { status, body } = await c.book(kind, input);
    assert.equal(status, 201, JSON.stringify([kind, body.message]));
    assert.equal(body.bookings[0].title, title);
  }
  const { bookings } = (await call('GET', '/bookings', undefined, c.token)).body;
  assert.equal(bookings[2].visitsTotal, 48);
});

test('an admin moves an order to the end; the customer sees it, pays and rates', async () => {
  const c = await customer('9000000044');
  const a = await boss('h@example.com');
  const { id } = (await c.book('order', { items: { snake: 1 }, total: 498 })).body;
  const path = `/bookings/${num(id)}`;
  assert.equal((await a.get(`/bookings?kinds=order&state=new&q=${id}`)).rows[0].customer.mobile, '9000000044');
  assert.equal((await a.get('/bookings?kinds=drone&q=9000000044')).total, 0);

  assert.equal((await a.post(`${path}/step`, { from: 0 })).body.status, 'Packed');
  // Pressed twice, or by two admins: one step only.
  assert.equal((await a.post(`${path}/step`, { from: 0 })).status, 409);
  assert.equal((await c.post(`/bookings/${id}/review`, { rating: 5, review: '' })).status, 409);
  await a.post(`${path}/step`, { from: 1 });
  assert.equal((await c.post(`/bookings/${id}/cancel`)).status, 409);

  assert.equal((await a.post(`${path}/payment`, { kind: 'refund', amount: 1, method: 'UPI', note: '' })).status, 400);
  assert.equal((await a.post(`${path}/payment`, { kind: 'received', amount: 499, method: 'UPI', note: '' })).status, 400);
  assert.equal((await a.post(`${path}/payment`, { kind: 'received', amount: 498, method: 'Cash', note: '' })).body.received, 498);
  await a.post(`${path}/step`, { from: 2 });
  assert.equal((await a.post(`${path}/step`, { from: 3 })).body.next, null);
  assert.equal((await a.post(`${path}/cancel`, { reason: 'x' })).status, 409);

  const b = await c.first();
  assert.deepEqual(b.history.map(h => h.text), ['Packed', 'Shipped', 'Payment of ₹498 received', 'Out for delivery', 'Delivered']);
  assert.equal(b.paid, 498);
  const rated = await c.post(`/bookings/${id}/review`, { rating: 4, review: ' Good ' });
  assert.equal(rated.body.bookings[0].review, 'Good');
  assert.equal((await c.post(`/bookings/${id}/review`, { rating: 1, review: '' })).status, 409);
  assert.equal((await a.get('/reviews')).rows[0].review, 'Good');
});

test('a project: quotation, change, new quotation, approval', async () => {
  const c = await customer('9000000045');
  const a = await boss('i@example.com');
  const { id } = (await c.book('b2b', { need: 'Garden project', place: 'Hotel', detail: 'Big lawn', visit: true })).body;
  const path = `/bookings/${num(id)}`;
  const quote = amount => ({ bill: [{ label: 'Work', amount }], note: '6 days' });
  await a.post(`${path}/step`, { from: 0 });
  assert.equal((await a.post(`${path}/step`, { from: 1 })).status, 409);
  assert.equal((await a.post(`${path}/quote`, { bill: [], note: 'x' })).status, 400);
  assert.match((await a.post(`${path}/quote`, { bill: [{ label: 'Work', amount: 0 }], note: 'x' })).body.message, /Amount/);
  assert.equal((await a.post(`${path}/quote`, quote(9000))).body.status, 'Quotation shared');
  const answer = input => c.post(`/bookings/${id}/quote`, input);
  assert.equal((await answer({ answer: 'change', version: 1, message: 'cheaper' })).status, 200);
  assert.equal((await answer({ answer: 'approve', version: 1, payment: 'UPI' })).status, 409);
  await a.post(`${path}/quote`, quote(8000));
  // The old quotation was still on the screen.
  assert.equal((await answer({ answer: 'approve', version: 1, payment: 'UPI' })).status, 409);
  const approved = (await answer({ answer: 'approve', version: 2, payment: 'UPI' })).body.bookings[0];
  assert.deepEqual([approved.step, approved.quote.status, approved.bill[0].amount], [3, 'approved', 8000]);
  assert.equal((await a.post(`${path}/quote`, quote(1))).status, 409);
  assert.equal((await a.post(`${path}/step`, { from: 3 })).body.status, 'Project completed');
});

test('vendors: approval, assignment, commission and payout', async () => {
  const c = await customer('9000000046');
  const a = await boss('j@example.com');
  const vendor = {
    name: 'Test Vendor', mobile: '9100000001', city: 'Indore', kinds: ['service'], commission: 10,
    checked: false, note: '', position: 10, active: false,
  };
  assert.match((await a.post('/lists/vendors', { ...vendor, active: true })).body.message, /papers/);
  const added = (await a.post('/lists/vendors', vendor)).body;
  assert.equal((await a.post('/lists/vendors', vendor)).status, 409);
  const { id } = (await c.book('amc', { planId: 'basic', period: 'Monthly', when: 'Starts now', total: 799 })).body;
  const path = `/bookings/${num(id)}`;
  assert.equal((await a.post(`${path}/vendor`, { vendorId: added.id })).status, 400);
  await a.put(`/lists/vendors/${added.id}`, { ...added, checked: true, active: true });
  const open = (await call('GET', '/catalog')).body.vendors.find(v => v.id === added.id);
  assert.deepEqual(open, { id: added.id, name: 'Test Vendor', city: 'Indore', kinds: ['service'] });
  assert.equal((await a.post(`${path}/vendor`, { vendorId: added.id })).body.vendorName, 'Test Vendor');

  assert.equal((await a.post(`${path}/visit`, { text: 'Watered' })).status, 409);
  await a.post(`${path}/step`, { from: 0 });
  await a.post(`${path}/step`, { from: 1 });
  await a.post(`${path}/visit`, { text: 'Watered' });
  await a.post(`${path}/visit`, { text: 'Pruned' });
  assert.equal((await a.post(`${path}/visit`, { text: 'Third' })).status, 409);
  assert.equal((await c.first()).visits.length, 2);
  await a.post(`${path}/step`, { from: 2 });

  const money = async () => (await a.get('/payments')).vendors.find(v => v.id === added.id);
  const due = async () => (await money()).wallet;
  // Nothing in the wallet before the customer has paid.
  assert.deepEqual([(await money()).waiting, await due()], [719, 0]);
  assert.equal((await a.post('/payouts', { vendorId: added.id, amount: 1, method: 'UPI', note: '' })).status, 400);
  await a.post(`${path}/payment`, { kind: 'received', amount: 799, method: 'UPI', note: '' });
  assert.equal(await due(), 719);
  const pay = amount => a.post('/payouts', { vendorId: added.id, amount, method: 'UPI', note: '' });
  assert.equal((await pay(720)).status, 400);
  const both = await Promise.all([pay(700), pay(700)]);
  assert.deepEqual(both.map(r => r.status).sort(), [201, 400]);
  assert.equal(await due(), 19);
});

test('days of a subscription: month ends, leap years and the state of a vendor', async () => {
  const { addDays, lastDay, standing } = await import('../dist/admin/admin-subscriptions.service.js');
  assert.deepEqual(
    [['2027-01-15', 1], ['2027-01-01', 1], ['2027-01-31', 1], ['2028-01-31', 1], ['2027-12-10', 1], ['2027-03-01', 12], ['2028-02-29', 12]]
      .map(([day, months]) => lastDay(day, months)),
    ['2027-02-14', '2027-01-31', '2027-02-28', '2028-02-29', '2028-01-09', '2028-02-29', '2029-02-28'],
  );
  assert.equal(addDays('2027-12-31', 1), '2028-01-01');
  const term = (startsOn, endsOn, cancelledOn = null) => ({ startsOn, endsOn, cancelledOn });
  const state = (...terms) => standing(terms, '2027-06-10').state;
  assert.equal(state(), 'none');
  assert.equal(state(term('2027-06-01', '2027-06-30', '2027-06-02')), 'none');
  assert.equal(state(term('2027-06-10', '2027-07-09')), 'active');
  assert.equal(state(term('2027-05-18', '2027-06-17')), 'ending');
  assert.equal(state(term('2027-05-19', '2027-06-18')), 'active');
  assert.equal(state(term('2027-05-11', '2027-06-10')), 'ending');
  assert.equal(state(term('2027-05-10', '2027-06-09')), 'ended');
  assert.equal(state(term('2027-06-11', '2027-07-10')), 'upcoming');
  assert.equal(state(term('2027-05-11', '2027-06-10'), term('2027-06-11', '2027-07-10')), 'active');
});

test('vendor subscriptions: start, pay, renew and stop, never twice', async () => {
  const a = await boss('sub@example.com');
  const { addDays, lastDay } = await import('../dist/admin/admin-subscriptions.service.js');
  const owner = (await a.post('/lists/vendors', {
    name: 'Green Hands', mobile: '9100000071', city: 'Indore', kinds: ['service'], commission: 10,
    checked: false, note: '', position: 10, active: false,
  })).body;
  const plan = { name: 'Gold', monthly: 499, yearly: 4999, points: ['More bookings'], position: 10, active: true };
  assert.equal((await a.post('/lists/vendorplans', { ...plan, monthly: 0 })).status, 400);
  const gold = (await a.post('/lists/vendorplans', plan)).body;
  const mine = data => data.vendors.find(v => v.id === owner.id);
  const first = await a.get('/subscriptions');
  const day = first.today;
  assert.equal(mine(first).state, 'none');
  assert.equal(mine(first).next, day);

  const body = { planId: gold.id, period: 'Monthly', price: 499, startsOn: day, paid: null };
  const start = (change = {}, id = owner.id) => a.post(`/vendors/${id}/subscription`, { ...body, ...change });
  assert.equal((await start({}, 'nobody')).status, 404);
  assert.match((await start({ price: 1 })).body.message, /price has changed/);
  for (const wrong of [{ period: 'Weekly' }, { startsOn: '2027-02-30' }, { startsOn: '2020-01-01' }, { paid: { method: 'Gold' } }, { paid: undefined }]) {
    assert.equal((await start(wrong)).status, 400, JSON.stringify(wrong));
  }
  const both = await Promise.all([start(), start()]);
  assert.deepEqual(both.map(r => r.status).sort(), [201, 409]);
  let now = mine(await a.get('/subscriptions'));
  assert.equal(now.due, 499);
  assert.equal(now.until, lastDay(day, 1));
  assert.equal(now.state, 'active');

  const pay = (amount, id = now.terms[0].id) => a.post(`/subscriptions/${id}/payment`, { amount, method: 'UPI', note: 'ref 1' });
  assert.equal((await pay(500)).status, 409);
  assert.deepEqual((await Promise.all([pay(300), pay(300)])).map(r => r.status).sort(), [201, 409]);
  assert.equal(mine((await pay(199)).body).due, 0);
  assert.equal((await pay(1)).status, 409);
  assert.equal((await pay(1, 999999)).status, 404);

  // A new price counts for the renewal only.
  await a.put(`/lists/vendorplans/${gold.id}`, { ...gold, yearly: 5999 });
  const next = addDays(now.until, 1);
  const renewed = mine((await start({ period: 'Yearly', price: 5999, startsOn: next, paid: { method: 'Cash', note: '' } })).body);
  assert.equal(renewed.terms.length, 2);
  assert.equal(renewed.until, lastDay(next, 12));
  assert.equal(renewed.due, 0);
  assert.equal(renewed.terms[1].price, 499);

  const money = await a.get('/payments');
  assert.equal(money.subscriptions, 499 + 5999);
  assert.ok(!money.vendors.some(v => v.id === owner.id));
  assert.equal(money.rows[0].kind, 'subscription');
  assert.equal(money.rows[0].vendor.name, 'Green Hands');
  const report = await a.get(`/report?from=${day}&to=${day}`);
  assert.equal(report.subscriptions, 499 + 5999);
  assert.equal(report.received, money.received);
  assert.deepEqual((await a.get('/dashboard')).subscriptions, { active: 1, ending: 0 });

  const stop = id => a.post(`/subscriptions/${id}/cancel`, { reason: 'Left' });
  assert.equal((await a.post(`/subscriptions/${renewed.terms[0].id}/cancel`, { reason: '' })).status, 400);
  assert.equal(mine((await stop(renewed.terms[0].id)).body).until, now.until);
  assert.equal((await stop(renewed.terms[0].id)).status, 409);
  assert.equal(mine((await stop(renewed.terms[1].id)).body).state, 'none');
  assert.equal((await a.get('/payments')).subscriptions, 499 + 5999);
  assert.equal((await start()).status, 201);

  await a.put(`/lists/vendorplans/${gold.id}`, { ...(await a.get('/lists/vendorplans'))[0], active: false });
  assert.match((await start({ startsOn: next })).body.message, /not offered/);
  const catalog = (await call('GET', '/catalog')).body;
  assert.ok(!JSON.stringify(catalog).includes('Gold'));
});

test('machines: papers, owner, one rental at a time, charges and deposit', async () => {
  const c = await customer('9000000061');
  const a = await boss('machines@example.com');
  const owner = (await a.post('/lists/vendors', {
    name: 'Tractor Owner', mobile: '9000000062', city: 'Indore', kinds: ['rental'], commission: 10, note: '',
    position: 10, checked: true, active: true,
  })).body;
  const machine = {
    name: 'Mini Tractor', group: 'Tractors', owner: '', vendorId: owner.id, checked: false, km: 2, rateHour: 500, rateDay: 3000,
    rateWeek: 18000, rateMonth: 60000, minHours: 4, driver: 0, delivery: 400, deposit: 2000, specs: ['22 HP'], available: true,
    photo: null, position: 100, active: true,
  };
  assert.match((await a.post('/lists/machines', machine)).body.message, /papers/);
  assert.match((await a.post('/lists/machines', { ...machine, checked: true, vendorId: null })).body.message, /Owner/);
  assert.match((await a.post('/lists/machines', { ...machine, checked: true, vendorId: 'nobody' })).body.message, /vendor/);
  assert.match((await a.post('/lists/machines', { ...machine, checked: true, minHours: 0 })).body.message, /Shortest/);
  const hidden = (await a.post('/lists/machines', { ...machine, active: false })).body;
  assert.match((await a.put(`/lists/machines/${hidden.id}`, { ...hidden, active: true })).body.message, /papers/);
  const { body: saved } = await a.put(`/lists/machines/${hidden.id}`, { ...hidden, active: true, checked: true });
  assert.equal(saved.owner, 'Tractor Owner');
  // The owner's new name reaches the machine.
  assert.equal((await a.put(`/lists/vendors/${owner.id}`, { ...owner, name: 'Best Tractors' })).status, 200);
  const inApp = async () => (await call('GET', '/catalog')).body.machines.find(m => m.id === saved.id);
  const shown = await inApp();
  assert.deepEqual([shown.owner, shown.group, shown.minHours], ['Best Tractors', 'Tractors', 4]);
  assert.ok(!('vendorId' in shown) && !('checked' in shown));

  const rent = extra => c.book('rental', {
    machineId: saved.id, unit: 'Day', count: 1, driver: false, delivery: true, when: 'Fri, 1 Jan, 8 - 10 am', total: 5400, ...extra,
  });
  assert.match((await rent({ unit: 'Hour', count: 3, total: 3900 })).body.message, /4 hours or more/);
  const first = `/bookings/${num((await rent()).body.id)}`;
  const second = `/bookings/${num((await rent({ when: 'Sat, 2 Jan, 8 - 10 am' })).body.id)}`;
  assert.deepEqual([(await a.get(first)).vendorName, (await a.get(first)).commission], ['Best Tractors', 10]);

  const charge = (path, reason, amount, from, note = '') => a.post(`${path}/charge`, { reason, amount, from, note });
  assert.equal((await charge(first, 'Damage', 100, 'deposit')).status, 409);
  await a.post(`${first}/step`, { from: 0 });
  assert.equal((await inApp()).available, false);
  const refused = await a.post(`${second}/step`, { from: 0 });
  assert.equal(refused.status, 400);
  assert.match(refused.body.message, /on rent/);
  assert.equal((await a.get(second)).step, 0);
  assert.equal((await a.get('/machine-use'))[saved.id].waiting, 1);
  assert.equal(`/bookings/${(await a.get('/machine-use'))[saved.id].now.number}`, first);
  assert.equal((await a.del(`/lists/machines/${saved.id}`)).status, 409);

  await a.post(`${first}/payment`, { kind: 'received', amount: 5400, method: 'Cash', note: '' });
  await a.post(`${first}/step`, { from: 1 });
  assert.equal((await charge(first, 'Extra time', 3000, 'bill', '1 more day')).body.total, 8400);
  await a.post(`${first}/payment`, { kind: 'received', amount: 3000, method: 'Cash', note: '' });
  await a.post(`${first}/step`, { from: 2 });
  assert.equal((await inApp()).available, true);
  assert.equal((await charge(first, 'Damage', 2001, 'deposit')).status, 400);
  const { body: damaged } = await charge(first, 'Damage', 700, 'deposit', 'Broken lamp');
  assert.deepEqual([damaged.total, damaged.deposit], [8400, 1300]);
  assert.deepEqual(damaged.bill.at(-1), { label: 'Refundable deposit', amount: 1300 });
  assert.equal((await c.first()).bill.reduce((n, l) => n + l.amount, 0) > 0, true);

  // The rental ends only after the rest of the deposit went back.
  assert.match((await a.post(`${first}/step`, { from: 3 })).body.message, /1,300/);
  await a.post(`${first}/payment`, { kind: 'refund', amount: 1300, method: 'UPI', note: '' });
  assert.equal((await charge(first, 'Fuel', 100, 'deposit')).status, 400);
  assert.equal((await a.post(`${first}/step`, { from: 3 })).body.open, false);
  assert.equal((await a.get('/machine-use'))[saved.id].earned, 7100);
  // 10% of the rent and the extra day; nothing of delivery and damage.
  assert.equal((await a.get('/payments')).vendors.find(v => v.id === owner.id).wallet, 6500);

  // Cancelled after it was accepted: free again. One that only waits changes nothing.
  await a.post(`${second}/step`, { from: 0 });
  const third = (await rent({ when: 'Sun, 3 Jan, 8 - 10 am' })).body.id;
  await c.post(`/bookings/${third}/cancel`);
  assert.equal((await inApp()).available, false);
  assert.equal((await a.post(`${second}/cancel`, { reason: 'Broken' })).status, 201);
  assert.equal((await inApp()).available, true);
  assert.equal((await a.del(`/lists/machines/${saved.id}`)).status, 204);
  assert.equal(await inApp(), undefined);
  assert.equal((await a.get(first)).title, 'Mini Tractor');
});

test('requests get one reply; other customers see nothing', async () => {
  const c = await customer('9000000047');
  const other = await customer('9000000048');
  const a = await boss('k@example.com');
  const { id } = (await c.book('order', { items: { snake: 1 }, total: 498 })).body;
  const asked = (await c.post('/requests', { topic: 'problem', text: ' Leaf is torn ', bookingId: id })).body.requests[0];
  assert.deepEqual([asked.text, asked.bookingId, asked.reply], ['Leaf is torn', id, undefined]);
  assert.equal((await a.get('/requests?state=waiting')).rows[0].bookingId, id);
  assert.equal((await a.post(`/requests/${asked.id}/reply`, { text: 'We send a new one' })).status, 201);
  assert.equal((await a.post(`/requests/${asked.id}/reply`, { text: 'Again' })).status, 409);
  const { body } = await call('GET', '/bookings', undefined, c.token);
  assert.equal(body.requests[0].reply, 'We send a new one');

  assert.equal((await other.post(`/bookings/${id}/cancel`)).status, 404);
  assert.equal((await other.post('/requests', { topic: 'problem', text: 'x', bookingId: id })).status, 404);
  assert.equal(await other.first(), undefined);
  assert.equal((await call('GET', '/bookings')).status, 401);
});

test('lists, settings and the report', async () => {
  const c = await customer('9000000049');
  const a = await boss('l@example.com');
  assert.equal((await a.get('/lists/admins')).statusCode, 404);
  assert.equal((await a.get('/lists/constructor')).statusCode, 404);
  const coupon = {
    name: 'NEW20', text: '20% off', kinds: ['order'], min: 0, percent: 20, flat: null, max: null,
    once: false, endsOn: null, position: 1, active: true,
  };
  for (const change of [{ flat: 10 }, { percent: null }, { name: 'new 20' }, { kinds: [] }, { kinds: ['b2b'] }, { endsOn: 'soon' }]) {
    assert.equal((await a.post('/lists/coupons', { ...coupon, ...change })).status, 400, JSON.stringify(change));
  }
  assert.equal((await a.post('/lists/coupons', coupon)).status, 201);
  assert.equal((await a.post('/lists/coupons', coupon)).status, 409);

  const before = await a.get('/settings');
  assert.equal((await a.put('/settings', { ...before, deliveryFee: 0 })).status, 200);
  assert.equal((await c.book('order', { items: { snake: 1 }, total: 449 })).status, 201);
  assert.equal((await a.put('/settings', { ...before, crops: [] })).status, 400);
  await a.put('/settings', before);

  const day = new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Kolkata' }).format(new Date());
  const report = await a.get(`/report?from=${day}&to=${day}`);
  assert.equal(report.rows.length, await db.booking.count());
  assert.equal(report.rows.at(-1).mobile, '9000000049');
  assert.ok(report.top.some(x => x.name === 'Snake Plant'));
  assert.equal((await a.get(`/report?from=${day}&to=2020-01-01`)).statusCode, 400);
});

test('the app and the server name the same steps', async () => {
  const app = readFileSync('../app/src/data/bookings.ts', 'utf8');
  const text = /export const STEPS[^=]*= (\{[\s\S]*?\n\});/.exec(app)[1];
  const { STEPS } = await import('../dist/bookings/rules.js');
  assert.deepEqual(new Function(`return ${text}`)(), STEPS);
});

test('the last plan stays in the app', async () => {
  const a = await boss('m@example.com');
  const plans = await a.get('/lists/plans');
  const results = [];
  for (const plan of plans) {
    results.push((await a.put(`/lists/plans/${plan.id}`, { ...plan, active: false })).status);
  }
  assert.deepEqual(results, [...plans.slice(1).map(() => 200), 400]);
  await db.plan.updateMany({ data: { active: true } });
});

test('online payment: only what Razorpay confirms counts, and only once', async () => {
  const c = await customer('9000000050');
  const other = await customer('9000000051');
  const a = await boss('n@example.com');
  const { id } = (await c.book('order', { items: { snake: 1 }, total: 498 })).body;
  const start = () => c.post(`/bookings/${id}/pay`);
  const check = () => c.post(`/bookings/${id}/pay/check`);

  const { status, body } = await start();
  assert.equal(status, 200);
  assert.deepEqual(body.order, {
    id: body.order.id, key: 'rzp_test_only', amount: 49800, name: 'Customer 50', mobile: '9000000050',
  });
  assert.ok(!JSON.stringify(body).includes('only-for-tests'));
  assert.equal(gateway.orders.get(body.order.id).receipt, id);
  // The payment page was closed: nothing is paid, and the next try uses the same order.
  assert.equal((await check()).body.bookings[0].paid, 0);
  assert.equal((await start()).body.order.id, body.order.id);
  gateway.pay(body.order.id, { status: 'failed' });
  assert.equal((await check()).body.bookings[0].paid, 0);

  assert.equal((await other.post(`/bookings/${id}/pay`)).status, 404);
  assert.equal((await other.post(`/bookings/${id}/pay/check`)).status, 404);
  assert.equal((await call('POST', `/bookings/${id}/pay`)).status, 401);

  gateway.pay(body.order.id, { status: 'authorized', method: 'card' });
  gateway.down = true;
  assert.equal((await check()).status, 503);
  gateway.down = false;
  const checks = await Promise.all([check(), check(), check()]);
  assert.ok(checks.every(r => r.status === 200));
  const paid = (await check()).body.bookings[0];
  assert.equal(paid.paid, 498);
  assert.equal(paid.payment, 'Card');
  assert.deepEqual(paid.history.map(h => h.text), ['Payment of ₹498 received']);
  assert.equal((await start()).body.order, undefined);
  const seen = await a.get(`/bookings/${num(id)}`);
  assert.deepEqual(seen.payments.map(p => [p.by, p.method, p.amount]), [['Razorpay', 'Card', 498]]);
});

test('online payment: orders of other keys do not block a new one', async () => {
  const c = await customer('9000000053');
  const { id } = (await c.book('order', { items: { snake: 1 }, total: 498 })).body;
  const old = (await c.post(`/bookings/${id}/pay`)).body.order.id;
  await db.paymentOrder.update({ where: { id: old }, data: { keyId: 'rzp_test_before' } });
  assert.equal((await c.post(`/bookings/${id}/pay/check`)).status, 200);
  assert.notEqual((await c.post(`/bookings/${id}/pay`)).body.order.id, old);
});

test('online payment: part of a bill, cancelled bookings and quotations', async () => {
  const c = await customer('9000000052');
  const a = await boss('o@example.com');
  const { id } = (await c.book('order', { items: { snake: 1 }, total: 498 })).body;
  await a.post(`/bookings/${num(id)}/payment`, { kind: 'received', amount: 98, method: 'Cash', note: '' });
  assert.equal((await c.post(`/bookings/${id}/pay`)).body.order.amount, 40000);
  await c.post(`/bookings/${id}/cancel`);
  assert.equal((await c.post(`/bookings/${id}/pay`)).body.order, undefined);

  const project = (await c.book('b2b', { need: 'Garden project', place: 'Hotel', detail: 'Lawn', visit: true })).body.id;
  const path = `/bookings/${num(project)}`;
  await a.post(`${path}/step`, { from: 0 });
  await a.post(`${path}/quote`, { bill: [{ label: 'Work', amount: 9000 }], note: 'x' });
  assert.equal((await c.post(`/bookings/${project}/pay`)).body.order, undefined);
  await c.post(`/bookings/${project}/quote`, { answer: 'approve', version: 1, payment: 'UPI' });
  assert.equal((await c.post(`/bookings/${project}/pay`)).body.order.amount, 900000);
});

test('map: address, search and place, only for customers, and not without end', async () => {
  const point = { lat: 22.72, lng: 75.86 };
  const session = 'abcdefgh-1234';
  assert.equal((await call('POST', '/maps/address', point)).status, 401);
  const { token } = await logIn('9000000071');
  const ask = (path, body) => call('POST', `/maps/${path}`, body, token);

  // What is not valid never reaches Google.
  for (const [path, body] of [
    ['address', { lat: 99, lng: 0 }], ['address', {}], ['search', { ...point, input: ' ', session }],
    ['search', { ...point, input: 'x', session: 'a b' }], ['place', { id: '../../secret', session }],
    ['place', { id: 'place-1', session: 'x&key=1' }],
  ]) {
    assert.equal((await ask(path, body)).status, 400, JSON.stringify(body));
  }
  assert.equal(google.asked.length, 0);

  const part = (long_name, ...types) => ({ long_name, types });
  google.results = [
    { address_components: [part('99', 'street_number'), part('Unnamed Road', 'route'), part('Test Nagar', 'sublocality_level_1', 'sublocality'), part('Indore', 'locality')] },
    { address_components: [part('452 001', 'postal_code')] },
  ];
  assert.deepEqual((await ask('address', point)).body, { line: 'Test Nagar', city: 'Indore', pin: '452001', ...point });
  google.results = [];
  assert.deepEqual((await ask('address', point)).body, { line: '', city: '', pin: '', ...point });
  assert.deepEqual((await ask('search', { ...point, input: 'Rajw', session })).body, [{ id: 'place-1', title: 'Rajwada', text: 'Indore' }]);
  assert.deepEqual(google.asked.at(-1).body.includedRegionCodes, ['in']);
  assert.deepEqual((await ask('place', { id: 'place-1', session })).body, { lat: 22.718, lng: 75.855 });
  assert.equal((await ask('place', { id: 'gone-1', session })).status, 404);

  google.down = true;
  const down = await ask('address', point);
  google.down = false;
  assert.equal(down.status, 503);
  assert.match(down.body.message, /type the address/);

  // The sixth question was the last one of the day for this customer, not for others.
  const before = google.asked.length;
  assert.equal((await ask('address', point)).status, 429);
  assert.equal(google.asked.length, before);
  const other = await logIn('9000000072');
  assert.equal((await call('POST', '/maps/address', point, other.token)).status, 200);

});

/* ---------- Vendor app ---------- */

const PNG = Buffer.concat([Buffer.from('89504e470d0a1a0a', 'hex'), Buffer.alloc(20)]);
async function partner(mobile) {
  await sendOtp(mobile);
  const login = await call('POST', '/vendor/login', { mobile, code: '1234' });
  assert.equal(login.status, 200);
  const { token } = login.body;
  const upload = async folder => {
    const response = await fetch(`${base}/vendor/${folder}`, {
      method: 'POST', headers: { 'content-type': 'image/png', authorization: `Bearer ${token}` }, body: PNG,
    });
    assert.equal(response.status, 201);
    const saved = await response.json();
    after(() => rmSync(saved.paper ? `private/${saved.paper}` : `uploads${saved.photo.replace('/photos', '')}`));
    return saved;
  };
  const v = {
    token,
    first: login.body.state,
    upload,
    state: async () => (await call('GET', '/vendor', undefined, token)).body,
    post: (path, body = {}) => call('POST', `/vendor${path}`, body, token),
    put: (path, body = {}) => call('PUT', `/vendor${path}`, body, token),
    del: path => call('DELETE', `/vendor${path}`, undefined, token),
    step: (id, from, more) => v.post(`/jobs/${id}/step`, { from, ...more }),
    id: async () => (await db.vendor.findUnique({ where: { mobile } })).id,
  };
  return v;
}
async function profileOf(v, change) {
  const { paper } = await v.upload('papers');
  const papers = { identity: paper, business: paper, ownership: paper, drone: paper, pilot: paper };
  return {
    ownerName: 'Ravi', name: 'Ravi Garden Care', kinds: ['service'], address: '4 Market Road', city: 'Indore', pin: '452001',
    radius: 20, days: ['Mon', 'Tue'], opens: '9 AM', closes: '6 PM', papers, holder: 'Ravi', account: '123456789012',
    ifsc: 'ABCD0123456', gst: '', ...change,
  };
}
async function decideVendor(a, v, body) {
  const id = await v.id();
  const { updatedAt } = await a.get(`/vendors/${id}`);
  return a.post(`/vendors/${id}/decision`, { updatedAt, ...body });
}
async function decideItem(a, id, body = { approve: true }) {
  const { updatedAt } = await db.vendorItem.findUnique({ where: { id } });
  return a.post(`/vendor-items/${id}/decision`, { updatedAt, ...body });
}
/** A vendor who is approved and online. */
async function approved(a, mobile, change) {
  const v = await partner(mobile);
  const saved = await v.put('/profile', await profileOf(v, change));
  assert.equal(saved.status, 200, saved.body.message);
  assert.equal((await decideVendor(a, v, { decision: 'approve' })).status, 200);
  assert.equal((await v.put('/online', { online: true })).body.online, true);
  return v;
}
async function offer(a, v, kind, body) {
  const added = await v.post(`/items/${kind}`, body);
  assert.equal(added.status, 201, added.body.message);
  const { id } = added.body.items[0];
  assert.equal((await decideItem(a, id, { approve: true, ...(kind === 'rental' && { km: 4 }) })).status, 200);
  return id;
}
const codeFor = async id => (await db.booking.findUnique({ where: { number: num(id) } })).code;
const job = (state, id) => state.jobs.find(x => x.id === id);

test('vendor app: register, papers stay private, refuse, approve, suspend', async () => {
  const a = await boss('v1@example.com');
  const v = await partner('9200000001');
  assert.equal(v.first.status, 'registering');
  assert.equal(v.first.commission, 10);
  assert.equal((await call('GET', '/vendor')).status, 401);
  assert.equal((await call('GET', '/me', undefined, v.token)).status, 401);
  const shopper = await logIn('9200000099');
  assert.equal((await call('GET', '/vendor', undefined, shopper.token)).status, 401);

  const profile = await profileOf(v, { kinds: ['service', 'drone'] });
  const { pilot, ...some } = profile.papers;
  assert.match((await v.put('/profile', { ...profile, papers: some })).body.message, /Drone pilot certificate/);
  assert.match((await v.put('/profile', { ...profile, papers: { ...some, pilot: '../../etc/passwd' } })).body.message, /again/);
  assert.match((await v.put('/profile', { ...profile, ifsc: 'ABCDE1234F' })).body.message, /IFSC/);
  assert.equal((await v.put('/profile', profile)).body.status, 'review');
  assert.equal((await v.post('/items/service', { baseId: 'x', price: 1 })).status, 403);
  assert.equal((await v.put('/online', { online: true })).status, 403);

  const other = await partner('9200000002');
  const open = (path, headers) => fetch(base + path, { headers }).then(r => r.status);
  assert.equal(await open(`/vendor/papers/${pilot}`, { authorization: `Bearer ${v.token}` }), 200);
  assert.equal(await open(`/vendor/papers/${pilot}`, { authorization: `Bearer ${other.token}` }), 404);
  assert.equal(await open(`/vendor/papers/${pilot}`), 401);
  assert.equal(await open(`/admin/papers/${pilot}`, { cookie: await adminLogin('v1@example.com') }), 200);
  assert.equal((await fetch(base.replace('/v1', `/photos/${pilot}`))).status, 404);

  const id = await v.id();
  assert.ok((await a.get('/vendors?state=review')).rows.some(x => x.id === id));
  assert.equal((await decideVendor(a, v, { decision: 'reject' })).status, 400);
  await decideVendor(a, v, { decision: 'reject', reason: 'Photo is not clear' });
  const refused = await v.state();
  assert.deepEqual([refused.status, refused.reason], ['rejected', 'Photo is not clear']);
  const { updatedAt } = await a.get(`/vendors/${id}`);
  await v.put('/profile', profile);
  assert.equal((await a.post(`/vendors/${id}/decision`, { decision: 'approve', updatedAt })).status, 409);
  await decideVendor(a, v, { decision: 'approve', specialRate: 15 });
  const ok = await v.state();
  assert.deepEqual([ok.status, ok.commission, ok.unseen], ['approved', 15, 2]);
  assert.equal((await v.post('/notices/read')).body.unseen, 0);

  // More kinds of work are checked; the old ones go on.
  const more = (await v.put('/profile', { ...profile, kinds: ['service', 'drone', 'rental'] })).body;
  assert.deepEqual([more.status, more.checking, more.profile.kinds, more.askedKinds.length], ['approved', true, ['service', 'drone'], 3]);
  await decideVendor(a, v, { decision: 'approve' });
  assert.equal((await v.state()).profile.kinds.length, 3);
  await decideVendor(a, v, { decision: 'suspend', reason: 'Complaints' });
  assert.equal((await v.state()).status, 'suspended');
  assert.equal((await call('POST', '/vendor/logout', undefined, v.token)).status, 204);
  assert.equal((await call('GET', '/vendor', undefined, v.token)).status, 401);
});

test("vendor app: a service at the vendor's own rate, from approval to payout", async () => {
  const a = await boss('v2@example.com');
  const c = await customer('9200000010');
  const v = await approved(a, '9200000011');
  const [base] = (await v.state()).choices.service;
  assert.equal((await v.post('/items/order', {})).status, 400);
  assert.equal((await v.post('/items/service', { baseId: 'nothing', price: 900 })).status, 409);
  const id = (await v.post('/items/service', { baseId: base.id, price: 900 })).body.items[0].id;
  assert.equal((await v.post('/items/service', { baseId: base.id, price: 800 })).status, 409);
  const shown = async () => (await call('GET', '/catalog')).body.services.find(x => x.id === id);
  assert.equal(await shown(), undefined);
  assert.equal((await a.get('/vendor-items?state=pending')).rows.find(x => x.id === id).base.price, base.price);
  await decideItem(a, id, { approve: false, reason: 'Too high' });
  assert.equal((await v.state()).items[0].reason, 'Too high');
  await v.put(`/items/${id}`, { price: 700 });
  await decideItem(a, id);
  const sample = (await call('GET', '/catalog')).body.services[0];
  const { seller, ...rest } = await shown();
  assert.deepEqual(Object.keys(rest).sort(), Object.keys(sample).sort());
  assert.deepEqual(seller, { id: await v.id(), name: 'Ravi Garden Care' });
  assert.deepEqual([(await shown()).name, (await shown()).price], [`${base.name} by Ravi Garden Care`, 700]);
  // A new rate waits; the old one stays.
  await v.put(`/items/${id}`, { price: 1000 });
  assert.equal((await shown()).price, 700);
  await decideItem(a, id);
  await v.put(`/items/${id}/available`, { available: false });
  assert.equal(await shown(), undefined);
  await v.put(`/items/${id}/available`, { available: true });

  const input = { serviceId: id, vendorId: null, when: 'Tomorrow', note: '', total: 1000 };
  const made = await c.book('service', input);
  assert.equal(made.status, 201, made.body.message);
  const b = made.body.id;
  // To be paid online: the vendor does not see it before.
  assert.equal(made.body.bookings[0].awaitingPayment, true);
  assert.equal(job(await v.state(), b), undefined);
  assert.equal((await v.post(`/jobs/${b}/accept`)).status, 409);
  await db.booking.update({ where: { number: num(b) }, data: { awaitingPayment: false } });
  const request = job(await v.state(), b);
  assert.deepEqual([request.customer, request.mobile, request.address, request.step], [null, null, 'Indore - 452001', 0]);
  const taken = job((await v.post(`/jobs/${b}/accept`)).body, b);
  assert.equal(taken.mobile, '9200000010');
  assert.equal((await v.post(`/jobs/${b}/accept`)).status, 409);
  const last = (await import('../dist/bookings/rules.js')).STEPS.service.length - 1;
  for (let step = 1; step < last - 1; step++) {
    assert.equal((await v.step(b, step)).status, 201);
  }
  assert.ok(!JSON.stringify(await v.state()).includes('completion code is'));
  const code = await codeFor(b);
  assert.ok((await c.first()).history.some(e => e.text.includes(code)));
  const wrong = code === '0000' ? '1111' : '0000';
  assert.match((await v.step(b, last - 1, { code: wrong })).body.message, /Wrong code/);
  assert.equal((await v.step(b, last - 1)).status, 400);
  assert.equal((await v.step(b, last - 1, { code })).status, 201);

  // Nothing to take out until the customer has paid.
  let money = (await v.state()).money;
  assert.deepEqual([money.earned, money.waiting, money.available], [0, 900, 0]);
  await a.post(`/bookings/${num(b)}/payment`, { kind: 'received', amount: 1000, method: 'UPI', note: '' });
  assert.equal((await v.post('/withdrawals', { amount: 499 })).status, 400);
  assert.equal((await v.post('/withdrawals', { amount: 901 })).status, 400);
  const both = await Promise.all([v.post('/withdrawals', { amount: 600 }), v.post('/withdrawals', { amount: 600 })]);
  assert.deepEqual(both.map(r => r.status).sort(), [201, 400]);
  money = (await v.state()).money;
  assert.deepEqual([money.available, money.requested, money.balance], [300, 600, 900]);
  const vendorId = await v.id();
  const waiting = async () => (await a.get('/withdrawals?state=pending')).rows.find(w => w.vendorId === vendorId);
  const first = await waiting();
  assert.equal(first.account, '123456789012');
  await a.post(`/withdrawals/${first.id}/decision`, { pay: false, reason: 'Wrong IFSC' });
  assert.equal((await v.state()).money.available, 900);
  await v.post('/withdrawals', { amount: 900 });
  const next = await waiting();
  const pay = { pay: true, method: 'UPI', reference: 'UTR123' };
  assert.equal((await a.post(`/withdrawals/${next.id}/decision`, { pay: true, method: 'UPI' })).status, 400);
  const twice = await Promise.all([1, 2].map(() => a.post(`/withdrawals/${next.id}/decision`, pay)));
  assert.deepEqual(twice.map(r => r.status).sort(), [200, 409]);
  const end = await v.state();
  assert.deepEqual([end.money.balance, end.money.paid, end.withdrawals[0].status, end.withdrawals[0].account], [0, 900, 'paid', '9012']);
});

test('vendor app: open requests go to the first vendor of the city who accepts', async () => {
  const a = await boss('v3@example.com');
  const c = await customer('9200000020');
  const one = await approved(a, '9200000021', { name: 'One' });
  const two = await approved(a, '9200000022', { name: 'Two', city: 'indore' });
  const far = await approved(a, '9200000023', { name: 'Far', city: 'Bhopal' });
  const base = (await one.state()).choices.service[0];
  for (const v of [one, two, far]) {
    await offer(a, v, 'service', { baseId: base.id, price: 500 });
  }
  const book = async () =>
    (await c.book('service', { serviceId: base.id, vendorId: null, when: 'Tomorrow', note: '', total: base.price, payment: 'Cash' })).body.id;
  const b = await book();
  assert.ok(job(await one.state(), b) && job(await two.state(), b));
  assert.equal(job(await far.state(), b), undefined);
  assert.equal((await far.post(`/jobs/${b}/accept`)).status, 409);
  const both = await Promise.all([one, two].map(v => v.post(`/jobs/${b}/accept`)));
  assert.deepEqual(both.map(r => r.status).sort(), [201, 409]);
  const loser = both[0].status === 201 ? two : one;
  assert.equal(job(await loser.state(), b), undefined);
  assert.equal((await loser.step(b, 1)).status, 404);

  const second = await book();
  await one.post(`/jobs/${second}/reject`, { reason: 'Too far away' });
  assert.equal(job(await one.state(), second), undefined);
  assert.equal((await one.post(`/jobs/${second}/accept`)).status, 409);
  assert.ok(job(await two.state(), second));
  await two.put('/online', { online: false });
  assert.equal(job(await two.state(), second), undefined);
});

test('vendor app: own products, stock, cash and what the vendor owes', async () => {
  const a = await boss('v4@example.com');
  const c = await customer('9200000030');
  const v = await approved(a, '9200000031', { name: 'Seed Shop', kinds: ['order'] });
  const { photo } = await v.upload('photos');
  const product = { name: 'Neem Cake', group: 'Fertilizer', photo, note: '5 kg', price: 1000, mrp: 1200, stock: 3, about: 'For roots.' };
  assert.match((await v.post('/items/order', { ...product, mrp: 10 })).body.message, /MRP/);
  const id = await offer(a, v, 'order', product);
  const shown = async () => (await call('GET', '/catalog')).body.products.find(x => x.id === id);
  const sample = (await call('GET', '/catalog')).body.products.find(x => x.id === 'snake');
  assert.equal(sample.seller, undefined);
  const { seller, ...rest } = await shown();
  assert.deepEqual(Object.keys(rest).sort(), Object.keys(sample).sort());
  assert.deepEqual(seller, { id: await v.id(), name: 'Seed Shop' });
  assert.match(rest.about, /^For roots\. Sold by Seed Shop\.$/);
  const order = n => ({ items: { [id]: n }, payment: 'Cash', total: n * 1000 });
  assert.match((await c.book('order', { ...order(1), items: { [id]: 1, snake: 1 } })).body.message, /one seller/);
  assert.match((await c.book('order', order(4))).body.message, /Only 3/);
  const first = await c.book('order', order(2));
  assert.equal(first.status, 201, first.body.message);
  const c2 = await customer('9200000032');
  const race = await Promise.all([c.book('order', order(1)), c2.book('order', order(1))]);
  assert.deepEqual(race.map(r => r.status).sort(), [201, 409]);
  assert.equal((await shown()).soldOut, true);
  // A rejected order puts its piece back.
  const second = race.find(r => r.status === 201).body.id;
  const buyer = race[0].status === 201 ? c : c2;
  const seen = async () => (await call('GET', '/bookings', undefined, buyer.token)).body.bookings.find(x => x.id === second);
  assert.equal((await seen()).cancelReason, undefined);
  await v.post(`/jobs/${second}/reject`, { reason: 'Not available' });
  assert.equal((await seen()).cancelReason, 'Seed Shop cannot do it: Not available');
  assert.equal((await v.state()).items[0].stock, 1);
  assert.equal((await shown()).soldOut, false);
  await v.put(`/items/${id}`, { ...product, stock: 8 });
  const now = (await v.state()).items[0];
  assert.deepEqual([now.stock, now.status], [8, 'approved']);

  const b = first.body.id;
  assert.equal(job(await v.state(), b).toCollect, 2000);
  await v.post(`/jobs/${b}/accept`);
  let from = 1;
  while (!(await codeFor(b))) {
    assert.equal((await v.step(b, from++)).status, 201);
  }
  for (let i = 0; i < 5; i++) {
    await v.step(b, from, { code: (await codeFor(b)) === '0000' ? '1111' : '0000' });
  }
  assert.equal((await v.step(b, from, { code: await codeFor(b) })).status, 429);
  await db.booking.update({ where: { number: num(b) }, data: { codeTries: 0 } });
  assert.equal((await v.step(b, from, { code: await codeFor(b) })).status, 201);
  // The vendor has the cash, so the commission is owed.
  assert.equal((await v.state()).money.balance, -200);
  const path = `/vendors/${await v.id()}/payin`;
  assert.equal((await a.post(path, { amount: 201, method: 'UPI', note: '' })).status, 400);
  assert.equal((await a.post(path, { amount: 200, method: 'UPI', note: '' })).status, 201);
  assert.equal((await v.state()).money.balance, 0);
  await decideVendor(a, v, { decision: 'suspend', reason: 'Test' });
  assert.equal(await shown(), undefined);
  assert.equal((await c.book('order', order(1))).status, 409);
});

test('vendor app: own machine with damage, and drone spraying with a photo', async () => {
  const a = await boss('v5@example.com');
  const c = await customer('9200000040');
  const v = await approved(a, '9200000041', { name: 'Farm Tools', kinds: ['rental', 'drone'] });
  const { photo } = await v.upload('photos');
  const machine = {
    name: 'Red Tiller', group: 'Tillers', photo, rateHour: 100, rateDay: 800, rateWeek: 5000, rateMonth: 18000, minHours: 2,
    driver: 0, delivery: 0, deposit: 1000, specs: ['7 HP'],
  };
  const id = await offer(a, v, 'rental', machine);
  const catalog = (await call('GET', '/catalog')).body;
  const shown = catalog.machines.find(x => x.id === id);
  assert.deepEqual([shown.owner, shown.km, shown.rates.Day], ['Farm Tools', 4, 800]);
  const made = await c.book('rental', { machineId: id, unit: 'Day', count: 1, driver: false, delivery: false, when: 'Tomorrow', total: 1800 });
  assert.equal(made.status, 201, made.body.message);
  const b = made.body.id;
  await a.post(`/bookings/${num(b)}/payment`, { kind: 'received', amount: 1800, method: 'UPI', note: '' });
  await v.post(`/jobs/${b}/accept`);
  assert.equal((await v.del(`/items/${id}`)).status, 409);
  await v.step(b, 1);
  const damage = { amount: 300, text: 'Broken blade' };
  assert.match((await v.step(b, 2, { damage })).body.message, /photo/);
  await v.put(`/jobs/${b}/photos`, { photos: [photo] });
  const back = await v.step(b, 2, { damage });
  assert.equal(back.status, 201, back.body.message);
  assert.deepEqual([job(back.body, b).deposit, job(back.body, b).total], [700, 1800]);
  assert.match((await v.step(b, 3)).body.message, /return the deposit of ₹700/);
  await a.post(`/bookings/${num(b)}/payment`, { kind: 'refund', amount: 700, method: 'UPI', note: '' });
  assert.equal((await v.step(b, 3)).status, 201);
  // 10% of the rent only: the damage charge makes good what broke.
  assert.equal((await v.state()).money.available, 1020);
  assert.equal((await v.del(`/items/${id}`)).status, 200);
  assert.ok(!(await call('GET', '/catalog')).body.machines.some(x => x.id === id));

  const spray = (await v.state()).choices.drone[0];
  const own = await offer(a, v, 'drone', { baseId: spray.id, price: 400 });
  const flight = await c.book('drone', {
    sprayId: own, crop: catalog.settings.crops[0], area: 2, unit: 'Acre', when: 'Tomorrow', total: 800, payment: 'Cash',
  });
  assert.equal(flight.status, 201, flight.body.message);
  const d = flight.body.id;
  await v.post(`/jobs/${d}/accept`);
  let from = 1;
  while (!(await codeFor(d))) {
    assert.equal((await v.step(d, from++)).status, 201);
  }
  const code = await codeFor(d);
  assert.match((await v.step(d, from, { code })).body.message, /photo/);
  await v.put(`/jobs/${d}/photos`, { photos: [photo] });
  assert.equal((await v.step(d, from, { code })).status, 201);
});

test('broadcasts reach only those they are for', async () => {
  const a = await boss('bc@example.com');
  const v = await approved(a, '9200000061');
  await v.post('/notices/read');
  const waiting = await partner('9200000062');
  const news = { audience: 'customers', name: 'Holiday', text: 'Closed on Monday' };
  for (const change of [{ audience: 'admins' }, { name: ' ' }, { text: '' }, { text: 'x'.repeat(501) }]) {
    assert.equal((await a.post('/broadcasts', { ...news, ...change })).status, 400, JSON.stringify(change));
  }
  assert.equal((await call('POST', '/admin/broadcasts', news)).status, 401);
  assert.equal((await a.post('/broadcasts', news)).status, 201);
  // Pressed twice, or sent again after a lost answer.
  assert.equal((await a.post('/broadcasts', news)).status, 409);
  await a.post('/broadcasts', { ...news, audience: 'vendors', name: 'Payouts' });
  await a.post('/broadcasts', { ...news, audience: 'everyone', name: 'Diwali' });

  const inApp = async () => (await call('GET', '/catalog')).body.notices.map(n => n.name);
  const forVendor = s => s.notices.filter(n => n.title).map(n => n.title);
  assert.deepEqual(await inApp(), ['Diwali', 'Holiday']);
  let state = await v.state();
  assert.deepEqual([forVendor(state), state.unseen], [['Diwali', 'Payouts'], 2]);
  assert.equal((await v.post('/notices/read')).body.unseen, 0);
  state = await waiting.state();
  assert.deepEqual([forVendor(state), state.unseen], [[], 0]);

  const { rows, total, reach } = await a.get('/broadcasts');
  assert.deepEqual([total, rows[0].name, rows[0].sentBy], [3, 'Diwali', 'bc@example.com']);
  assert.ok(reach.vendors >= 1);
  assert.equal((await a.put(`/broadcasts/${rows[0].id}/active`, { active: false })).status, 200);
  assert.deepEqual([await inApp(), forVendor(await v.state())], [['Holiday'], ['Payouts']]);
  await a.put(`/broadcasts/${rows[0].id}/active`, { active: true });
  assert.deepEqual(await inApp(), ['Diwali', 'Holiday']);
  assert.equal((await call('DELETE', `/admin/broadcasts/${rows[0].id}`)).status, 401);
  assert.equal((await a.del(`/broadcasts/${rows[0].id}`)).status, 204);
  assert.equal((await a.del(`/broadcasts/${rows[0].id}`)).status, 404);
  assert.deepEqual(await inApp(), ['Holiday']);
});

/* ---------- Marketplace: categories, ledger, refunds, roles ---------- */

/** What the ledger has for a vendor: wallet and owed. */
const walletOf = async v => {
  const { money } = await v.state();
  return [money.wallet, money.owed];
};
/** From accepted to done, with the code of the customer. */
async function finish(v, id) {
  assert.equal((await v.post(`/jobs/${id}/accept`)).status, 201);
  let from = 1;
  while (!(await codeFor(id))) {
    assert.equal((await v.step(id, from++)).status, 201);
  }
  const done = await v.step(id, from, { code: await codeFor(id) });
  assert.equal(done.status, 201, done.body.message);
}
async function payOnline(c, id) {
  const { order } = (await c.post(`/bookings/${id}/pay`)).body;
  gateway.pay(order.id);
  assert.equal((await c.post(`/bookings/${id}/pay/check`)).status, 200);
  return order;
}
const balanced = async a => {
  const { balance: b, matches } = await a.get('/ledger');
  assert.ok(matches, 'ledger and payments differ');
  assert.equal(b.bank + b.owed, b.held + b.wallet + b.income);
};

test('split: each category at its percent, delivery whole, the office pays coupons', async () => {
  const { splitOf } = await import('../dist/finance/split.js');
  const base = { total: 1000, deposit: 0, discount: 0, commission: 0, specialRate: null };
  const of = (change, lines) => {
    const { vendor, platform } = splitOf({ ...base, ...change }, lines);
    return [vendor, platform];
  };
  assert.deepEqual(of({}, [{ amount: 1000, rate: 10 }]), [900, 100]);
  assert.deepEqual(of({}, [{ amount: 400, rate: 10 }, { amount: 600, rate: 15 }]), [870, 130]);
  assert.deepEqual(of({ total: 1049 }, [{ amount: 1000, rate: 10 }]), [949, 100]);
  assert.deepEqual(of({ total: 950, discount: 50 }, [{ amount: 1000, rate: 10 }]), [900, 50]);
  assert.deepEqual(of({ total: 800, discount: 200 }, [{ amount: 1000, rate: 10 }]), [900, -100]);
  assert.deepEqual(of({ total: 3000, deposit: 2000 }, [{ amount: 1000, rate: 0 }]), [1000, 0]);
  assert.deepEqual(of({ specialRate: 5 }, [{ amount: 400, rate: 10 }, { amount: 600, rate: 15 }]), [950, 50]);
  // Before there were categories: one percent of everything.
  assert.deepEqual(of({ total: 799, commission: 10 }, []), [719, 80]);
});

test('marketplace: two categories in one order, paid online, refunded in part and in full', async () => {
  const a = await boss('m1@example.com');
  const c = await customer('9300000010');
  const v = await approved(a, '9300000011', { name: 'Mixed Shop', kinds: ['order'] });
  const { photo } = await v.upload('photos');
  const product = { photo, note: '1 piece', stock: 50, about: 'Good.' };
  const plant = await offer(a, v, 'order', { ...product, name: 'Rose', group: 'Plants', price: 400, mrp: 400 });
  const tool = await offer(a, v, 'order', { ...product, name: 'Spade', group: 'New Tools', price: 600, mrp: 600 });
  const category = async name => (await a.get('/categories')).find(x => x.kind === 'order' && x.name === name);
  // The new category was made on approval, with the percent of the settings.
  const made = await category('New Tools');
  assert.equal(made.commission, 10);
  const change = (body) => a.put(`/categories/${made.id}`, { commission: 15, active: true, before: 10, ...body });
  assert.equal((await change({ commission: 101 })).status, 400);
  assert.equal((await change({ before: 12 })).status, 409);
  assert.equal((await change()).status, 200);
  assert.deepEqual((await category('New Tools')).changes.map(x => [x.from, x.to, x.by]), [[10, 15, 'm1@example.com']]);
  assert.equal((await a.post('/categories', { kind: 'order', name: 'new tools', commission: 5 })).status, 409);
  assert.equal((await v.state()).categories.find(x => x.name === 'New Tools').commission, 15);

  const order = { items: { [plant]: 1, [tool]: 1 }, total: 1000 };
  const made1 = await c.book('order', order);
  assert.equal(made1.status, 201, made1.body.message);
  const id = made1.body.id;
  assert.equal(job(await v.state(), id), undefined);
  assert.equal((await a.get(`/bookings/${num(id)}`)).status, 'Waiting for payment');
  await payOnline(c, id);
  const seen = job(await v.state(), id);
  assert.deepEqual([seen.step, seen.share], [0, 870]);
  assert.ok((await v.state()).notices[0].text.startsWith('New request'));
  // A percent that is changed now does not touch this booking.
  await a.put(`/categories/${made.id}`, { commission: 50, active: true, before: 15 });
  await finish(v, id);
  assert.deepEqual(await walletOf(v), [870, 0]);
  await balanced(a);
  const detail = await a.get(`/bookings/${num(id)}`);
  assert.deepEqual(detail.lines.map(l => [l.category, l.rate, l.commission]), [['Plants', 10, 40], ['New Tools', 15, 90]]);
  assert.deepEqual([detail.split, detail.refundable], [{ price: 1000, vendor: 870, platform: 130 }, 1000]);

  // A tenth goes back: both give their part.
  const refund = (amount, reason = 'Torn leaf') => a.post(`/bookings/${num(id)}/refund`, { amount, reason });
  assert.equal((await refund(1001)).status, 400);
  const part = await refund(100);
  assert.equal(part.status, 201, part.body.message);
  assert.deepEqual([part.body.refunds[0].status, part.body.split], ['done', { price: 900, vendor: 783, platform: 117 }]);
  assert.deepEqual(await walletOf(v), [783, 0]);
  assert.equal((await c.first()).refunded, 100);
  await balanced(a);
  // Twice at once: only what is left goes back.
  const both = await Promise.all([refund(900), refund(900)]);
  assert.deepEqual(both.map(r => r.status).sort(), [201, 400]);
  assert.deepEqual(await walletOf(v), [0, 0]);
  assert.deepEqual((await a.get(`/bookings/${num(id)}`)).split, { price: 0, vendor: 0, platform: 0 });
  await balanced(a);
});

test('marketplace: cash leaves the commission owed, apart from the wallet, and blocks payouts', async () => {
  const a = await boss('m2@example.com');
  const c = await customer('9300000020');
  const v = await approved(a, '9300000021', { name: 'Own Work', kinds: ['service'] });
  const { photo } = await v.upload('photos');
  const own = { name: 'Terrace design', group: 'Design', price: 2000, unit: 'per visit', about: 'A plan for the terrace', includes: ['Plan'], photo };
  assert.match((await v.post('/items/service', { ...own, includes: [] })).body.message, /at least one/);
  const id = await offer(a, v, 'service', own);
  const shown = async () => (await call('GET', '/catalog')).body.services.find(x => x.id === id);
  assert.deepEqual([(await shown()).name, (await shown()).group], ['Terrace design by Own Work', 'Design']);
  const sample = (await call('GET', '/catalog')).body.services[0];
  const { seller, ...rest } = await shown();
  assert.deepEqual(Object.keys(rest).sort(), Object.keys(sample).sort());
  assert.deepEqual(seller, { id: await v.id(), name: 'Own Work' });
  assert.ok(!(await v.state()).choices.service.some(x => x.id === id));
  await v.put(`/items/${id}/available`, { available: false });
  assert.equal(await shown(), undefined);
  await v.put(`/items/${id}/available`, { available: true });

  const book = payment => c.book('service', { serviceId: id, vendorId: null, when: 'Tomorrow', note: '', total: 2000, payment });
  const first = (await book('Cash')).body.id;
  await finish(v, first);
  assert.deepEqual(await walletOf(v), [0, 200]);
  await balanced(a);

  // Online, then cash after all.
  const second = (await book('UPI')).body.id;
  assert.equal((await c.post(`/bookings/${first}/cash`)).status, 409);
  assert.equal((await c.post(`/bookings/${second}/cash`)).body.bookings[0].payment, 'Cash');
  assert.equal(job(await v.state(), second).toCollect, 2000);
  await finish(v, second);
  const third = (await book('UPI')).body.id;
  await payOnline(c, third);
  await finish(v, third);
  // Kept apart: 1800 to get, 400 to pay.
  assert.deepEqual(await walletOf(v), [1800, 400]);
  const { ledger } = await v.state();
  assert.deepEqual(ledger.map(e => [e.type, e.walletAfter, e.owedAfter]), [['sale', 1800, 400], ['sale', 0, 400], ['sale', 0, 200]]);

  const settings = await a.get('/settings');
  await a.put('/settings', { ...settings, maxOwed: 399 });
  assert.match((await v.post('/withdrawals', { amount: 500 })).body.message, /commission of ₹400/);
  await a.put('/settings', settings);
  const details = { holder: 'Ravi', account: '', ifsc: '', mobile: '9300000021', upi: 'ravi@okbank', qr: '' };
  assert.match((await v.post('/withdrawals', { amount: 500, details: { ...details, upi: 'ravi' } })).body.message, /UPI/);
  assert.match((await v.post('/withdrawals', { amount: 500, details: { ...details, upi: '' } })).body.message, /bank account or a UPI/);
  const { paper } = await v.upload('papers');
  const asked = await v.post('/withdrawals', { amount: 500, details: { ...details, qr: paper } });
  assert.equal(asked.status, 201, asked.body.message);
  const row = async () => (await a.get('/withdrawals?state=open')).rows.find(w => w.vendor.mobile === '9300000021');
  const w = await row();
  assert.deepEqual([w.upi, w.mobile, w.qr, w.changed, w.status], ['ravi@okbank', '9300000021', paper, false, 'pending']);
  assert.equal((await a.post(`/withdrawals/${w.id}/approve`)).status, 200);
  assert.equal((await a.post(`/withdrawals/${w.id}/approve`)).status, 409);
  assert.deepEqual([(await row()).status, (await v.state()).money.requested], ['approved', 500]);
  await a.post(`/withdrawals/${w.id}/decision`, { pay: true, method: 'UPI', reference: 'UTR9' });
  assert.deepEqual(await walletOf(v), [1300, 400]);
  await v.post('/withdrawals', { amount: 500, details: { ...details, upi: 'other@okbank' } });
  assert.equal((await row()).changed, true);

  // Commission out of the wallet, but not of what is already asked for.
  const vendorId = await v.id();
  assert.equal((await a.post(`/vendors/${vendorId}/offset`, { amount: 401 })).status, 400);
  const twice = await Promise.all([300, 300].map(amount => a.post(`/vendors/${vendorId}/offset`, { amount })));
  assert.deepEqual(twice.map(r => r.status).sort(), [201, 400]);
  assert.deepEqual(await walletOf(v), [1000, 100]);

  // Cash went to the vendor, so a refund by the office is got back from the wallet.
  await a.post(`/bookings/${num(first)}/payment`, { kind: 'refund', amount: 2000, method: 'UPI', note: '' });
  assert.deepEqual(await walletOf(v), [0, 900]);
  await balanced(a);

  const day = new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Kolkata' }).format(new Date());
  const report = await a.get(`/finance-report?from=${day}&to=${day}`);
  const design = report.categories.find(x => x.name === 'Design');
  assert.deepEqual([design.bookings, design.sales, design.commission], [3, 4000, 400]);
  assert.equal(report.sales, report.share + report.commission - report.coupons);
  assert.equal(report.now.owing.find(x => x.id === vendorId).owed, 900);
  const statement = await a.get(`/ledger?vendorId=${vendorId}&all=1`);
  assert.deepEqual([statement.total, statement.shown.wallet, statement.shown.owed], [6, 0, 900]);
});

test('marketplace: a coupon is paid by the office, and a special percent wins', async () => {
  const a = await boss('m3@example.com');
  const c = await customer('9300000030');
  const v = await approved(a, '9300000031', { name: 'Coupon Shop', kinds: ['order'] });
  const { photo } = await v.upload('photos');
  const id = await offer(a, v, 'order', { photo, note: 'x', stock: 9, about: 'Good.', name: 'Pot', group: 'Pots', price: 1000, mrp: 1000 });
  await a.post('/lists/coupons', {
    name: 'SHARE200', text: 'x', kinds: ['order'], min: 0, percent: null, flat: 200, max: null, once: false, endsOn: null, position: 1, active: true,
  });
  const vendorId = await v.id();
  assert.equal((await a.put(`/vendors/${vendorId}/commission`, { specialRate: 5 })).body.specialRate, 5);
  const b = (await c.book('order', { items: { [id]: 1 }, total: 800, coupon: 'SHARE200', payment: 'Cash' })).body.id;
  await a.put(`/vendors/${vendorId}/commission`, { specialRate: null });
  await finish(v, b);
  // 950 for the vendor, who took 800: the office adds 150.
  assert.deepEqual(await walletOf(v), [150, 0]);
  assert.deepEqual((await a.get(`/bookings/${num(b)}`)).split, { price: 800, vendor: 950, platform: -150 });
  await balanced(a);
});

test('refunds: refused, without an answer, and told by the webhook', async () => {
  const a = await boss('m4@example.com');
  const c = await customer('9300000040');
  const { id } = (await c.book('order', { items: { snake: 1 }, total: 498 })).body;
  await payOnline(c, id);
  await c.post(`/bookings/${id}/cancel`);
  const path = `/bookings/${num(id)}`;
  const refund = amount => a.post(`${path}/refund`, { amount, reason: 'Cancelled' });
  gateway.refundAs = 'refused';
  assert.match((await refund(498)).body.message, /Not enough balance/);
  assert.deepEqual([(await a.get(path)).refundable, (await a.get(path)).refunds[0].status], [498, 'failed']);
  gateway.refundAs = 'lost';
  const lost = await refund(300);
  assert.deepEqual([lost.status, lost.body.refunds[1].status, lost.body.refundable], [201, 'started', 198]);
  // Kept aside: it cannot be written down by hand as well.
  assert.equal((await a.post(`${path}/payment`, { kind: 'refund', amount: 498, method: 'UPI', note: '' })).status, 400);
  gateway.refundAs = 'processed';

  const hook = (body, { event = `evt_${Math.random()}`, secret = 'hook-only-for-tests' } = {}) => {
    const text = JSON.stringify(body);
    return fetch(`${base}/payments/razorpay`, {
      method: 'POST', body: text,
      headers: {
        'content-type': 'application/json', 'x-razorpay-event-id': event,
        'x-razorpay-signature': createHmac('sha256', secret).update(text).digest('hex'),
      },
    }).then(r => r.status);
  };
  const payment = (await db.payment.findFirst({ where: { bookingNumber: num(id) } })).gatewayId;
  const told = { event: 'refund.processed', payload: { refund: { entity: { id: 'x', payment_id: payment } } } };
  assert.equal(await hook(told, { secret: 'wrong' }), 403);
  assert.equal((await a.get(path)).refunded, 0);
  assert.equal(await hook(told), 204);
  assert.equal((await a.get(path)).refunded, 300);
  assert.equal(await hook(told), 204);
  assert.equal((await a.get(path)).refunded, 300);

  // A payment that only the webhook tells. What it says is asked from Razorpay, never believed.
  const next = (await c.book('order', { items: { snake: 1 }, total: 498 })).body.id;
  const { order } = (await c.post(`/bookings/${next}/pay`)).body;
  const captured = { event: 'payment.captured', payload: { payment: { entity: { order_id: order.id, amount: 1, status: 'captured' } } } };
  assert.equal(await hook(captured), 204);
  assert.equal((await a.get(`/bookings/${num(next)}`)).received, 0);
  gateway.pay(order.id);
  assert.equal(await hook(captured, { event: 'evt_same' }), 204);
  assert.equal(await hook(captured, { event: 'evt_same' }), 204);
  const paid = await a.get(`/bookings/${num(next)}`);
  assert.deepEqual([paid.received, paid.status], [498, 'Order placed']);
  await balanced(a);
});

test('a booking that is never paid ends after a day, and gives back what it held', async () => {
  const a = await boss('m7@example.com');
  const c = await customer('9300000070');
  const stock = async () => (await db.product.findUnique({ where: { id: 'snake' } })).stock;
  const before = await stock();
  const book = async () => (await c.book('order', { items: { snake: 1 }, total: 498 })).body.id;
  const late = await book();
  const fresh = await book();
  await db.booking.update({ where: { number: num(late) }, data: { createdAt: new Date(Date.now() - 25 * 3600_000) } });
  const { PaymentsService } = await import('../dist/payments/payments.service.js');
  await app.get(PaymentsService).expire();
  const ended = await a.get(`/bookings/${num(late)}`);
  assert.deepEqual([ended.cancelled, (await a.get(`/bookings/${num(fresh)}`)).status], [true, 'Waiting for payment']);
  if (before !== null) {
    assert.equal(await stock(), before - 1);
  }
  // Not paid online after all: cash, and the office sees it as a new order.
  assert.equal((await c.post(`/bookings/${fresh}/cash`)).status, 200);
  assert.equal((await c.post(`/bookings/${fresh}/cash`)).status, 409);
  assert.equal((await a.get(`/bookings/${num(fresh)}`)).status, 'Order placed');
});

test('roles: each admin only does own work, and every change is written down', async () => {
  const a = await boss('m5@example.com');
  const password = 'a-long-password';
  const login = async email => {
    const response = await fetch(`${base}/admin/login`, {
      method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ email, password }),
    });
    return { status: response.status, cookie: response.headers.get('set-cookie')?.split(';')[0], body: await response.json() };
  };
  assert.equal((await a.post('/team', { email: 'x@example.com', password: 'short', role: 'support' })).status, 400);
  const who = {};
  for (const role of ['finance', 'catalog', 'support']) {
    assert.equal((await a.post('/team', { email: `${role}@example.com`, password, role })).status, 201);
    who[role] = (await login(`${role}@example.com`)).cookie;
  }
  assert.equal((await a.post('/team', { email: 'FINANCE@example.com', password, role: 'support' })).status, 409);
  const day = '2027-01-01';
  const may = {
    '/dashboard': ['finance', 'catalog', 'support'], '/bookings?kinds=order': ['finance', 'support'], '/customers': ['support'],
    '/lists/products': ['catalog'], '/lists/vendors': ['finance', 'catalog', 'support'], '/lists/vendorplans': ['finance'],
    '/vendors': ['finance', 'catalog', 'support'], '/vendor-items': ['catalog'], '/withdrawals': ['finance'], '/payments': ['finance'],
    '/ledger': ['finance'], [`/finance-report?from=${day}&to=${day}`]: ['finance'], '/categories': ['finance', 'catalog'],
    '/requests': ['support'], '/broadcasts': ['support'], '/settings': [], '/team': [], '/audit': [],
  };
  for (const [path, roles] of Object.entries(may)) {
    for (const role of Object.keys(who)) {
      assert.equal((await admin('GET', path, null, who[role])).status, roles.includes(role) ? 200 : 403, `${role} ${path}`);
    }
  }
  const { id: category, commission } = (await a.get('/categories'))[0];
  const change = { commission, active: true, before: commission };
  assert.equal((await admin('PUT', `/categories/${category}`, change, who.catalog)).status, 403);
  assert.equal((await admin('POST', '/lists/vendors', {}, who.support)).status, 403);
  assert.equal((await admin('GET', '/dashboard', null, who.catalog)).body.received, null);
  const some = (await a.get('/vendors')).rows[0].id;
  assert.ok(!('account' in (await admin('GET', `/vendors/${some}`, null, who.support)).body));
  assert.ok('account' in (await admin('GET', `/vendors/${some}`, null, who.finance)).body);

  const { admins } = await a.get('/team');
  const me = admins.find(x => x.email === 'm5@example.com');
  assert.equal((await a.put(`/team/${me.id}`, { role: 'support', active: true })).status, 400);
  const finance = admins.find(x => x.email === 'finance@example.com');
  assert.equal((await a.put(`/team/${finance.id}`, { role: 'finance', active: false })).status, 200);
  assert.equal((await admin('GET', '/payments', null, who.finance)).status, 401);
  assert.equal((await login('finance@example.com')).status, 401);

  const { rows } = await a.get('/audit?q=m5@example.com');
  assert.ok(rows.some(x => x.action === 'PUT team/:id' && x.target === finance.id));
  assert.ok(!JSON.stringify(rows).includes(password));
});

test('the ledger cannot be changed, and old money gets its entries once', async () => {
  const a = await boss('m6@example.com');
  const entry = await db.ledgerEntry.findFirst();
  await assert.rejects(db.ledgerEntry.update({ where: { id: entry.id }, data: { text: 'x' } }), /never changed/);
  await assert.rejects(db.ledgerEntry.delete({ where: { id: entry.id } }), /never changed/);
  await assert.rejects(
    db.ledgerEntry.create({ data: { key: 'wrong', type: 'sale', text: 'x', bank: 5, by: 'x' } }), /balanced/,
  );

  // A vendor of before: paid online, cash, a payout, and a payment that is still missing.
  const c = await customer('9300000060');
  const user = await db.user.findUnique({ where: { mobile: '9300000060' } });
  const v = await partner('9300000061');
  const vendorId = await v.id();
  await db.vendor.update({ where: { id: vendorId }, data: { name: 'Old', active: true, kinds: ['service'] } });
  const at = day => new Date(`2026-12-${day}T10:00:00Z`);
  const old = async (day, total, payments, step = 4) => {
    const { number } = await db.booking.create({
      data: {
        userId: user.id, key: `old-${day}`, kind: 'service', title: 'Old work', when: 'x', address: 'x, Indore - 452001', details: [],
        bill: [{ label: 'x', amount: total }], total, step, vendorId, vendorName: 'Old', commission: 20, createdAt: at('01'), doneAt: at(day),
      },
    });
    for (const p of payments) {
      await db.payment.create({ data: { method: 'UPI', note: '', by: 'x', bookingNumber: number, ...p } });
    }
    return number;
  };
  await old('10', 1000, [{ kind: 'received', amount: 1000, at: at('09') }, { kind: 'refund', amount: 100, at: at('12') }]);
  await old('11', 500, [{ kind: 'received', amount: 500, vendorId, method: 'Cash', at: at('11') }]);
  const unpaid = await old('13', 700, []);
  await db.payment.create({ data: { kind: 'payout', amount: 600, method: 'UPI', note: '', by: 'x', vendorId, at: at('14') } });
  const { AdminFinanceService } = await import('../dist/admin/admin-finance.service.js');
  const finance = app.get(AdminFinanceService);
  await finance.onApplicationBootstrap();
  // 800 less 80 of the refund, less 600 paid out; 100 of the cash job is owed.
  assert.deepEqual(await walletOf(v), [120, 100]);
  const count = await db.ledgerEntry.count();
  await finance.onApplicationBootstrap();
  assert.equal(await db.ledgerEntry.count(), count);
  await balanced(a);
  await a.post(`/bookings/${unpaid}/payment`, { kind: 'received', amount: 700, method: 'UPI', note: '' });
  assert.deepEqual(await walletOf(v), [680, 100]);
});
