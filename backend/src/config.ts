import { existsSync } from 'node:fs';

// Values that are already set win over the file.
if (existsSync('.env')) {
  process.loadEnvFile('.env');
}

function required(name: string) {
  const value = process.env[name];
  if (!value) {
    throw new Error(`${name} is not set. See .env.example.`);
  }
  return value;
}

const production = process.env.NODE_ENV === 'production';
const otpTestCode = process.env.OTP_TEST_CODE || null;
if (production && otpTestCode) {
  throw new Error('OTP_TEST_CODE lets anyone log in. Remove it in production.');
}
if (otpTestCode && !/^\d{4}$/.test(otpTestCode)) {
  throw new Error('OTP_TEST_CODE must have 4 digits.');
}
const otpSecret = required('OTP_SECRET');
if (otpSecret.length < 32) {
  throw new Error('OTP_SECRET must have at least 32 characters.');
}

const razorpayId = process.env.RAZORPAY_KEY_ID || null;
const razorpaySecret = process.env.RAZORPAY_KEY_SECRET || null;
if (!razorpayId !== !razorpaySecret) {
  throw new Error('Set both RAZORPAY_KEY_ID and RAZORPAY_KEY_SECRET, or none.');
}
if (production && razorpayId?.startsWith('rzp_test_')) {
  throw new Error('With Razorpay test keys bookings look paid without money. Use live keys in production.');
}

/** Until SMS works: who may log in on the live server, always with TESTER_CODE. Empty this list after that. */
export const TESTER_CODE = '1234';
const otpTesters = (process.env.OTP_TESTERS ?? '').split(',').map(x => x.trim()).filter(Boolean);
if (otpTesters.some(mobile => !/^[6-9]\d{9}$/.test(mobile))) {
  throw new Error('OTP_TESTERS must be mobile numbers of 10 digits with commas between them.');
}

const mapsKey = process.env.MAPS_API_KEY || null;

export const config = {
  production,
  /** In development only this computer can reach the server, because the test OTP opens every account. */
  host: process.env.HOST ?? (production ? '0.0.0.0' : '127.0.0.1'),
  port: Number(process.env.PORT ?? 4000),
  databaseUrl: required('DATABASE_URL'),
  otpSecret,
  otpTestCode,
  otpTesters,
  /** Null: the app does not offer online payment. The secret never leaves the server. */
  razorpay:
    razorpayId && razorpaySecret
      ? {
          id: razorpayId,
          secret: razorpaySecret,
          /** Null: Razorpay cannot tell by itself, so open payments are only looked up every minute. */
          webhookSecret: process.env.RAZORPAY_WEBHOOK_SECRET || null,
          url: process.env.RAZORPAY_URL ?? 'https://api.razorpay.com/v1',
        }
      : null,
  /** Null: in the app the address is typed. Most questions to Google per day, as it sends a bill. */
  maps: mapsKey
    ? {
        key: mapsKey,
        perDay: Number(process.env.MAPS_PER_DAY ?? 3000),
        perUserDay: Number(process.env.MAPS_PER_USER_DAY ?? 200),
        /** Only for the tests. */
        url: process.env.MAPS_URL,
      }
    : null,
  /** Login requests allowed per minute from one internet address. */
  authPerMinute: Number(process.env.AUTH_PER_MINUTE ?? 10),
};
