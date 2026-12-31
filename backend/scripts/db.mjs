// The development database. Keep it running while the server runs; Ctrl+C stops it.
import { randomBytes } from 'node:crypto';
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { connect } from 'node:net';
import { startPostgres } from './postgres.mjs';

if (!existsSync('.env')) {
  const secret = randomBytes(32).toString('hex');
  const text = readFileSync('.env.example', 'utf8').replace('OTP_SECRET=', `OTP_SECRET=${secret}`);
  writeFileSync('.env', text);
  console.log('Created .env');
}
const taken = await new Promise(resolve => {
  const socket = connect(5440, '127.0.0.1');
  socket.on('connect', () => resolve(true)).on('error', () => resolve(false));
  socket.on('connect', () => socket.destroy());
});
if (taken) {
  console.log('Port 5440 is in use: the database is probably running already in another window.');
  process.exit(0);
}
const stop = await startPostgres({ dir: '.pgdata', port: 5440, database: 'agrodwar' });
console.log('Database is ready on port 5440. Press Ctrl+C to stop it.');
process.on('SIGINT', () => {
  try {
    stop();
  } catch {
    // Ctrl+C reaches the database too, so it may have stopped by itself.
  }
  process.exit(0);
});
// Keeps the process alive.
setInterval(() => {}, 1 << 30);
