// Compiles on every change and restarts the server.
import { spawn } from 'node:child_process';

const run = args => spawn(process.execPath, args, { stdio: 'inherit' });
const children = [
  run(['node_modules/typescript/bin/tsc', '--watch', '--preserveWatchOutput']),
  run(['--watch', '--enable-source-maps', 'dist/main.js']),
];
const stop = () => children.forEach(child => child.kill());
process.on('SIGINT', stop);
process.on('SIGTERM', stop);
