// Makes an admin, or gives an existing one a new password: npm run admin:create
import { createInterface } from 'node:readline/promises';
import { Writable } from 'node:stream';
import { PrismaPg } from '@prisma/adapter-pg';
import { isEmail } from 'class-validator';
import { hashPassword, MIN_PASSWORD } from './admin/password.js';
import { config } from './config.js';
import { PrismaClient } from './generated/prisma/client.js';

let hidden = false;
const output = new Writable({
  write(chunk, _, done) {
    if (!hidden) {
      process.stdout.write(chunk);
    }
    done();
  },
});
const input = createInterface({ input: process.stdin, output, terminal: true });
async function askHidden(question: string) {
  process.stdout.write(question);
  hidden = true;
  const answer = await input.question('');
  hidden = false;
  process.stdout.write('\n');
  return answer;
}

const email = (await input.question('Admin email: ')).trim().toLowerCase();
const password = await askHidden(`Password, ${MIN_PASSWORD} letters or more (it stays hidden): `);
const again = await askHidden('Same password again: ');
input.close();

const problem =
  (!isEmail(email) && 'This is not an email address.') ||
  (password.length < MIN_PASSWORD && 'The password is too short.') ||
  (password !== again && 'The two passwords are not the same.');
if (problem) {
  console.error(`${problem} Nothing was saved.`);
  process.exit(1);
}
const prisma = new PrismaClient({
  adapter: new PrismaPg({ connectionString: config.databaseUrl }),
});
const passwordHash = await hashPassword(password);
await prisma.admin.upsert({
  where: { email },
  create: { email, passwordHash },
  // A new password also ends the old logins.
  update: { passwordHash, active: true, wrongTries: 0, lockedUntil: null, sessions: { deleteMany: {} } },
});
await prisma.$disconnect();
console.log(`Saved. ${email} can log in to the admin panel.`);
