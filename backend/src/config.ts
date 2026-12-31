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

export const config = {
  production,
  /** In development only this computer can reach the server, because the test OTP opens every account. */
  host: process.env.HOST ?? (production ? '0.0.0.0' : '127.0.0.1'),
  port: Number(process.env.PORT ?? 4000),
  databaseUrl: required('DATABASE_URL'),
  otpSecret,
  otpTestCode,
  /** Login requests allowed per minute from one internet address. */
  authPerMinute: Number(process.env.AUTH_PER_MINUTE ?? 10),
};
