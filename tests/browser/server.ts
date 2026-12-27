// The real server, started the way the public one is, for tests that write something or need other settings.
import { spawn, type ChildProcess } from 'node:child_process';
import { randomBytes } from 'node:crypto';
import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { PGlite } from '@electric-sql/pglite';
import pg from 'pg';

export const ADMIN_PASSWORD = 'only for the tests';
/**
 * Settings as in docs/phase2.md. An empty one counts as not there, so that nothing set on this machine reaches a test. Lines wait for the
 * admin here, which has more states to go wrong; what the public server does, everybody sees them at once, is tested in atonce.spec.ts.
 */
export type Settings = Record<string, string>;
export const TRYING: Settings = { NODE_ENV: 'test', HOST: '127.0.0.1', DATABASE_URL: '', DATABASE_FOLDER: '', SECRET: '', ADMIN_PASSWORD, OPEN_FROM: '', OPEN_UNTIL: '2999-01-01T00:00:00+09:00', CONTACT: 'maker@example.org', STORED_IN: '시험용 컴퓨터', ADDRESS_HEADER: 'X-Real-IP', RAILWAY_PROJECT_ID: '', REVIEW_FIRST: '1', SEARCHABLE: '', DATABASE_PATIENCE: '' };

/** Runs until it listens, or until it has ended by itself. */
export function run(settings: Settings) {
  const child = spawn(process.execPath, ['dist-server/main.mjs'], { env: { PATH: process.env.PATH, ...settings }, stdio: ['ignore', 'pipe', 'pipe'] });
  return new Promise<{ child: ChildProcess; said: string; port?: number; code?: number | null }>((done, no) => {
    let said = ''; const hear = (d: Buffer) => { said += d; const port = /listening on port (\d+)/.exec(said)?.[1]; if (port) done({ child, said, port: Number(port) }); };
    child.stdout.on('data', hear); child.stderr.on('data', hear); child.on('error', no); child.on('close', code => done({ child, said, code }));
  });
}
const end = (child: ChildProcess) => new Promise<void>(done => { if (child.exitCode !== null || child.signalCode) return done(); child.on('exit', () => done()); child.kill(); });

export interface Server {
  url: string;
  /** the address of its database, only on a real Postgres */
  database?: string;
  /** Stops it and starts it again at the same address with the same database, like a new deployment; with other settings if some are given. */
  restart(settings?: Settings): Promise<void>;
  /** All rows of all tables as JSON, to see what is really kept. The server is stopped meanwhile. */
  everything(): Promise<string>;
}

/** An empty database of its own: PGlite in a new folder, or a new database on the Postgres named by TEST_POSTGRES. */
async function emptyDatabase(): Promise<{ settings: Settings; read: () => Promise<string>; remove: () => Promise<unknown> }> {
  type Ask = (sql: string) => Promise<{ rows: unknown[] }>;
  const dump = async (ask: Ask) => {
    const tables = (await ask("select table_name from information_schema.tables where table_schema = 'public' order by 1")).rows as { table_name: string }[], all: Record<string, unknown[]> = {};
    for (const { table_name: t } of tables) all[t] = (await ask(`select * from "${t}"`)).rows; return JSON.stringify(all);
  };
  const real = process.env.TEST_POSTGRES;
  if (!real) { const folder = await mkdtemp(join(tmpdir(), 'saehae-db-')); return { settings: { DATABASE_FOLDER: folder }, read: async () => { const db = await PGlite.create({ dataDir: folder }); try { return await dump(sql => db.query(sql)); } finally { await db.close(); } }, remove: () => rm(folder, { recursive: true, force: true }) }; }
  const name = `saehae_test_${randomBytes(6).toString('hex')}`, url = new URL(real); url.pathname = `/${name}`;
  const ask = async (sql: string) => { const c = new pg.Client({ connectionString: real }); await c.connect(); try { await c.query(sql); } finally { await c.end(); } };
  const read = async () => { const c = new pg.Client({ connectionString: String(url) }); await c.connect(); try { return await dump(sql => c.query(sql)); } finally { await c.end(); } };
  await ask(`create database ${name}`); return { settings: { DATABASE_URL: String(url) }, read, remove: () => ask(`drop database ${name} with (force)`) };
}

export async function ownServer(settings: Settings, use: (server: Server) => Promise<void>) {
  const data = await emptyDatabase(); let now = settings, child: ChildProcess | undefined;
  const start = async (port: string) => {
    const up = await run({ ...TRYING, ...now, ...data.settings, PORT: port }); if (!up.port) throw new Error(`the server did not start: ${up.said}`);
    child = up.child; return up.port;
  };
  try {
    const port = String(await start('0'));
    await use({ url: `http://127.0.0.1:${port}`, database: data.settings.DATABASE_URL, async restart(more = {}) { await end(child!); now = { ...now, ...more }; await start(port); },
      async everything() { await end(child!); try { return await data.read(); } finally { await start(port); } } });
  } finally { if (child) await end(child); await data.remove(); }
}
