// Runs another script on the Neon database of .env.neon instead of the one on this computer:
// npm run neon -- dev, or npm run neon -- admin:create
import { spawnSync } from 'node:child_process';
import { existsSync } from 'node:fs';

const [script, ...rest] = process.argv.slice(2);
if (!script || !existsSync('.env.neon')) {
  console.error('Use: npm run neon -- <script>. DATABASE_URL must be in backend/.env.neon.');
  process.exit(1);
}
process.loadEnvFile('.env.neon');
const url = new URL(process.env.DATABASE_URL);
// Migrations need a connection without the pooler, and one small server does not need it either.
url.hostname = url.hostname.replace('-pooler.', '.');
// What `require` means today in the driver, said clearly so that an update cannot weaken it.
url.searchParams.set('sslmode', 'verify-full');
process.env.DATABASE_URL = url.href;
const { status } = spawnSync('npm', ['run', script, ...(rest.length ? ['--', ...rest] : [])], {
  stdio: 'inherit',
  shell: true,
});
process.exit(status ?? 1);
