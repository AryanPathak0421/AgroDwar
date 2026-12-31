import { spawnSync } from 'node:child_process';
import { existsSync } from 'node:fs';
import { createRequire } from 'node:module';
import path from 'node:path';
import EmbeddedPostgres from 'embedded-postgres';

/**
 * Starts a PostgreSQL of our own, apart from any other one on this computer.
 * Returns a function that stops it.
 */
export async function startPostgres({ dir, port, database }) {
  const pg = new EmbeddedPostgres({
    databaseDir: dir,
    port,
    user: 'postgres',
    password: 'postgres',
    persistent: true,
    initdbFlags: ['--encoding=UTF8', '--locale=C'],
    // Without separate I/O processes: on Windows one can outlive a killed server and block the next.
    postgresFlags: ['-c', 'io_method=sync'],
    onLog: () => {},
    onError: error => console.error(error),
  });
  const isNew = !existsSync(path.join(dir, 'PG_VERSION'));
  if (isNew) {
    await pg.initialise();
  }
  await pg.start();
  if (isNew) {
    await pg.createDatabase(database);
  }
  // pg.stop() kills the server on Windows; pg_ctl lets it finish its work first.
  return () => {
    const result = spawnSync(pgCtl(), ['stop', '-D', dir, '-m', 'fast', '-w', '-t', '20']);
    if (result.status !== 0) {
      throw new Error(`Could not stop the database: ${result.stderr}`);
    }
  };
}

function pgCtl() {
  const os = process.platform === 'win32' ? 'windows' : process.platform;
  const main = createRequire(import.meta.resolve('embedded-postgres')).resolve(
    `@embedded-postgres/${os}-${process.arch}`,
  );
  const root = main.slice(0, main.lastIndexOf(`${os}-${process.arch}`) + `${os}-${process.arch}`.length);
  return path.join(root, 'native', 'bin', process.platform === 'win32' ? 'pg_ctl.exe' : 'pg_ctl');
}
