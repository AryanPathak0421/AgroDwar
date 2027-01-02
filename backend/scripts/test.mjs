// Runs the tests on a database of their own, which is thrown away afterwards.
import { spawnSync } from 'node:child_process';
import { rmSync } from 'node:fs';
import { startPostgres } from './postgres.mjs';

const PORT = 5441;
const DIR = '.pgtest';
rmSync(DIR, { recursive: true, force: true });
const stop = await startPostgres({ dir: DIR, port: PORT, database: 'test' });
const env = {
  ...process.env,
  NODE_ENV: 'test',
  DATABASE_URL: `postgresql://postgres:postgres@127.0.0.1:${PORT}/test`,
  OTP_SECRET: 'only-for-tests-only-for-tests-only-for-tests',
  OTP_TEST_CODE: '1234',
  AUTH_PER_MINUTE: '1000',
  // A stand-in for Razorpay, see test/api.test.mjs.
  RAZORPAY_KEY_ID: 'rzp_test_only',
  RAZORPAY_KEY_SECRET: 'only-for-tests',
  RAZORPAY_WEBHOOK_SECRET: 'hook-only-for-tests',
  RAZORPAY_URL: 'http://127.0.0.1:5443',
  // And one for Google Maps.
  MAPS_API_KEY: 'maps-only-for-tests',
  MAPS_URL: 'http://127.0.0.1:5444',
  MAPS_PER_USER_DAY: '6',
};
const run = args => spawnSync(process.execPath, args, { stdio: 'inherit', env }).status ?? 1;
const prisma = 'node_modules/prisma/build/index.js';
const status =
  run([prisma, 'generate']) ||
  run(['node_modules/typescript/bin/tsc']) ||
  run([prisma, 'migrate', 'deploy']) ||
  run(['dist/seed.js']) ||
  run(['--test', 'test/*.test.mjs']);
stop();
rmSync(DIR, { recursive: true, force: true, maxRetries: 10, retryDelay: 200 });
process.exit(status);
