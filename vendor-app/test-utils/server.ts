import type { Item, VendorState } from '../src/api';
import type { Job } from '../src/data/jobs';
import { upload } from '../src/upload';

/** What a vendor sees after the first login. */
const empty: VendorState = {
  mobile: '9000000000',
  status: 'registering',
  reason: null,
  profile: {
    ownerName: '', name: '', kinds: [], address: '', city: '', pin: '', radius: 10, days: [], opens: '', closes: '',
    papers: {}, holder: '', account: '', ifsc: '', gst: '',
  },
  askedKinds: [], checking: false, online: false, minWithdrawal: 500, maxOwed: 2000, specialRate: null,
  payTo: { holder: 'Test Vendor', account: '123456789012', ifsc: 'ABCD0123456', mobile: '9000000000', upi: '', qr: '' },
  categories: [
    { kind: 'service', name: 'Garden care', commission: 10 }, { kind: 'service', name: 'Design', commission: 20 },
    { kind: 'order', name: 'Plants', commission: 15 }, { kind: 'rental', name: 'Tractors', commission: 12 },
  ],
  choices: {
    service: [{ id: 'lawn', name: 'Lawn mowing', group: 'Garden care', price: 799, unit: 'per visit', about: '' }],
    drone: [{ id: 'pest', name: 'Pesticide', group: 'Drone spraying', price: 450, unit: 'per acre', about: '' }],
  },
  items: [], jobs: [],
  money: { wallet: 0, owed: 0, blocked: false, available: 0, waiting: 0, requested: 0, earned: 0, paid: 0 },
  finished: [], ledger: [], withdrawals: [], notices: [], unseen: 0,
};
export const approved = (part: Partial<VendorState> = {}): VendorState => ({
  ...empty,
  status: 'approved',
  online: true,
  ...part,
  profile: {
    ...empty.profile, ownerName: 'Test Vendor', name: 'Test Nursery', kinds: ['service'], address: '1 Test Street', city: 'Indore',
    pin: '452001', days: ['Mon'], opens: '8 am', closes: '6 pm', papers: { identity: 'a.jpg', business: 'b.jpg' },
    holder: 'Test Vendor', account: '123456789012', ifsc: 'ABCD0123456', ...part.profile,
  },
});
export const job = (part: Partial<Job>): Job => ({
  id: 'AD1001', kind: 'service', title: 'Lawn mowing', when: 'Tomorrow', customer: null, mobile: null, address: 'Indore - 452001',
  payment: 'UPI', details: [], bill: [{ label: 'Lawn mowing', amount: 1000 }], total: 1000, deposit: 0, step: 0, cancelled: false,
  createdAt: 0, toCollect: 0, needsCode: false, photos: [], visits: [], visitsTotal: null, quote: null, earned: null,
  share: null, couponByOffice: 0, ...part,
});
export const item = (part: Partial<Item>): Item => ({
  id: 'x1', kind: 'service', baseId: 'lawn', data: { price: 900 }, live: null, status: 'pending', reason: null,
  available: true, hidden: false, stock: null, ...part,
});

/**
 * Stands in for the backend, whose own tests check its rules. `state` is what it answers with,
 * `calls` what the app has sent, and `next` what happens at the next change.
 */
export const server = {
  state: empty,
  calls: [] as { what: string; body: any }[],
  next: null as null | { status: number; message: string } | ((state: VendorState) => VendorState),
  down: false,
  last: () => server.calls[server.calls.length - 1],
  reset(state: VendorState = empty) {
    Object.assign(server, { state, calls: [], next: null, down: false });
    let files = 0;
    (upload as jest.Mock).mockReset().mockImplementation(async (url: string) => {
      const name = `file${++files}.jpg`;
      server.calls.push({ what: `UPLOAD ${url.split('/v1')[1]}`, body: null });
      return { status: 201, text: JSON.stringify(url.endsWith('papers') ? { paper: name } : { photo: `/photos/${name}` }) };
    });
    globalThis.fetch = jest.fn(async (url: string, { method, body }: { method: string; body?: string }) => {
      if (server.down) {
        throw new TypeError('Network request failed');
      }
      const path = url.split('/v1')[1];
      const answer = (status: number, data?: unknown) => ({ status, text: async () => (data ? JSON.stringify(data) : '') });
      if (method === 'GET') {
        return answer(200, server.state);
      }
      const sent = body && JSON.parse(body);
      server.calls.push({ what: `${method} ${path}`, body: sent });
      const { next } = server;
      server.next = null;
      if (next && typeof next !== 'function') {
        return answer(next.status, { message: next.message });
      }
      if (next) {
        server.state = next(server.state);
      }
      if (path === '/vendor/login') {
        return answer(200, { token: 'secret', state: server.state });
      }
      return path === '/vendor/logout' ? answer(204) : answer(200, server.state);
    }) as never;
  },
  /** The next change moves the only job. */
  move: (part: Partial<Job>) => {
    server.next = s => ({ ...s, jobs: [{ ...s.jobs[0], ...part }] });
  },
};
