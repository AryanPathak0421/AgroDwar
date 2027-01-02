import type { Activity, CatalogData, Me } from '../src/api';
import { Booking, STEPS } from '../src/data/bookings';
import firstCatalog from '../src/data/catalog.json';

/** Stands in for backend/ in the tests: same calls, same answers, kept in memory. */
export function fakeServer() {
  const users = new Map<string, Me>();
  const logins = new Map<string, string>();
  let next = 1;
  const activities = new Map<string, Activity>();
  const activityOf = (mobile: string) => {
    if (!activities.has(mobile)) {
      activities.set(mobile, { bookings: [], requests: [] });
    }
    return activities.get(mobile)!;
  };
  const keys = new Map<string, string>();
  const server = {
    catalog: JSON.parse(JSON.stringify(firstCatalog)) as CatalogData,
    offline: false,
    /** Google does not answer the server. */
    mapDown: false,
    /** Answers get lost after the server has done the work. */
    loseAnswers: false,
    activityOf,
    /** What an admin does: the next step. */
    move(b: Booking) {
      b.step++;
      b.history.push({ at: Date.now(), text: STEPS[b.kind][b.step] });
    },
    /** Money that reached Razorpay, by booking. */
    paidOnline: new Set<string>(),
    users,
    logins,
    calls: [] as string[],
    /** Bookings as the app sent them. */
    sent: [] as any[],
    /** When set, the next answer about the person waits for it. */
    hold: null as Promise<void> | null,
    fetch: async (url: string, init: RequestInit) => {
      const path = url.replace(/^.*\/v1/, '');
      const headers = init.headers as Record<string, string>;
      const token = headers.Authorization?.replace('Bearer ', '');
      server.calls.push(`${init.method} ${path}`);
      if (server.offline) {
        throw new TypeError('Network request failed');
      }
      if (path === '/catalog') {
        return { status: 200, text: async () => JSON.stringify(server.catalog) };
      }
      const [status, data] = answer(`${init.method} ${path}`, token, init.body);
      const text = data === undefined ? '' : JSON.stringify(data);
      const wait = server.hold;
      server.hold = null;
      await wait;
      if (server.loseAnswers) {
        throw new TypeError('Network request failed');
      }
      return { status, text: async () => text };
    },
  };
  function answer(call: string, token: string | undefined, raw: unknown): [number, unknown?] {
    const body = raw ? JSON.parse(raw as string) : {};
    if (call === 'POST /auth/otp') {
      return [200, { resendInSeconds: 30 }];
    }
    if (call === 'POST /auth/verify') {
      if (body.code !== '1234') {
        return [401, { message: 'Wrong OTP. Please check and try again' }];
      }
      if (!users.has(body.mobile)) {
        users.set(body.mobile, {
          mobile: body.mobile, name: null, kind: 'Individual', defaultAddressId: null, addresses: [],
        });
      }
      const login = `token-${next++}`;
      logins.set(login, body.mobile);
      return [200, { token: login, me: users.get(body.mobile) }];
    }
    const me = users.get(logins.get(token ?? '') ?? '');
    if (!me) {
      return [401, { message: 'Please log in again' }];
    }
    if (call === 'POST /auth/logout') {
      logins.delete(token!);
      return [204];
    }
    if (call.startsWith('POST /maps/')) {
      if (server.mapDown) {
        return [503, { message: 'The map is not answering now. You can type the address.' }];
      }
      return [200, call.endsWith('/address')
        ? { line: 'Test Road, Test Nagar', city: 'Indore', pin: '452001', lat: body.lat, lng: body.lng }
        : call.endsWith('/search') ? [{ id: 'p1', title: 'Rajwada', text: 'Indore' }] : { lat: 22.718, lng: 75.855 }];
    }
    const activity = activityOf(me.mobile);
    const [, payId, checking] = /^POST \/bookings\/(\w+)\/pay(\/check)?$/.exec(call) ?? [];
    if (payId) {
      const b = activity.bookings.find(x => x.id === payId)!;
      const total = b.bill.reduce((sum, l) => sum + l.amount, 0);
      if (server.paidOnline.has(payId)) {
        b.paid = total;
        b.awaitingPayment = undefined;
      }
      const order = { id: `order_${payId}`, key: 'rzp_test_x', amount: total * 100, name: 'Test', mobile: me.mobile };
      return [200, checking || b.paid ? activity : { ...activity, order }];
    }
    const [, what, action] = /^(?:GET|POST) \/bookings(?:\/(\w+))?(?:\/(\w+))?$/.exec(call) ?? [];
    if (call === 'GET /bookings') {
      return [200, activity];
    }
    if (call === 'POST /requests') {
      activity.requests.unshift({ ...body, id: next++, createdAt: Date.now() });
      return [201, activity];
    }
    if (what && action) {
      const b = activity.bookings.find(x => x.id === what)!;
      if (action === 'cancel') {
        b.cancelled = true;
      } else if (action === 'cash') {
        Object.assign(b, { payment: 'Cash', awaitingPayment: undefined });
      } else if (action === 'review') {
        Object.assign(b, body);
      } else if (body.version !== b.quote?.version) {
        return [409, { message: 'This quotation has changed. Please look at it again' }];
      } else if (body.answer === 'approve') {
        b.quote!.status = 'approved';
        b.payment = body.payment;
        b.step++;
      } else {
        Object.assign(b.quote!, { status: 'change', message: body.message });
      }
      return [200, activity];
    }
    if (what) {
      const known = keys.get(body.key);
      if (known) {
        return [201, { ...activity, id: known }];
      }
      const product = server.catalog.products.find(p => p.id === Object.keys(body.items ?? {})[0]);
      const delivery = server.catalog.settings.deliveryFee;
      if (product && Object.keys(body.items).length === 1 && !body.coupon) {
        const sum = product.price * body.items[product.id];
        const total = sum + (sum >= server.catalog.settings.freeFrom ? 0 : delivery);
        if (total !== body.total) {
          return [409, { message: `The price has changed to ₹${total}. Please check and try again` }];
        }
      }
      const address = me.addresses.find(a => a.id === body.addressId)!;
      const booking: Booking = {
        id: `AD${1001 + keys.size}`, kind: what as Booking['kind'], title: product?.name ?? `A ${what}`,
        when: body.when ?? 'Delivery in 2 to 4 days', payment: body.payment, items: body.items,
        address: `${address.line}, ${address.city} - ${address.pin}`, step: 0,
        details: product ? [[`${product.name} x ${body.items[product.id]}`, '₹']] : [],
        bill: body.total ? [{ label: 'Items', amount: body.total }] : [], createdAt: Date.now(),
        history: [], visits: [], visitsTotal: what === 'amc' ? 2 : undefined, paid: 0, refunded: 0,
        awaitingPayment: (server.catalog.settings.payOnline && body.payment && body.payment !== 'Cash') || undefined,
        again: what === 'order' ? { route: 'Cart' } : undefined,
      };
      keys.set(body.key, booking.id);
      server.sent.push({ kind: what, ...body });
      activity.bookings.unshift(booking);
      return [201, { ...activity, id: booking.id }];
    }
    const id = /addresses\/([^/]+)/.exec(call)?.[1];
    if (call === 'PUT /me/profile') {
      Object.assign(me, body);
    } else if (call === 'POST /me/addresses') {
      me.defaultAddressId = `address-${next++}`;
      me.addresses = [...me.addresses, { ...body, id: me.defaultAddressId }];
    } else if (id && call.endsWith('/default')) {
      me.defaultAddressId = id;
    } else if (id && call.startsWith('DELETE')) {
      me.addresses = me.addresses.filter(a => a.id !== id);
      if (me.defaultAddressId === id) {
        me.defaultAddressId = me.addresses[0]?.id ?? null;
      }
    } else if (call !== 'GET /me') {
      return [404, { message: 'Not found' }];
    }
    return [200, me];
  }
  return server;
}
