// The database: Postgres, or PGlite (the same Postgres inside this process) for development and tests. Both answer alike here, so
// nothing else in the server has to know which one it is.
//
// Pass lists and objects for a jsonb column as JSON.stringify(...): Postgres would take a bare list for one of its own arrays.
// PGlite has a single connection, so with it two requests never really meet. What has to hold when they do needs the tests against
// a real Postgres as well (TEST_POSTGRES, see docs/phase2.md).
import { mkdir } from 'node:fs/promises';
import pg from 'pg';
import type { Config } from './config';
import { STEPS } from './schema';

export interface Queries {
  query<T = Record<string, unknown>>(sql: string, values?: unknown[]): Promise<T[]>;
  /** several statements, no values, no answer */
  run(sql: string): Promise<void>;
}
export interface Db extends Queries {
  /** all of it or nothing: whatever is thrown inside takes everything back */
  transaction<T>(work: (q: Queries) => Promise<T>): Promise<T>;
  close(): Promise<void>;
}

/** int8, which is what count(*) gives. pg would hand it over as a string, PGlite as a number; nothing here ever counts beyond 2^53. */
const INT8 = 20;

/** The database is not there (yet): refused, unknown or silent, or it says itself that it is just starting or stopping. A wrong password or name is not that. */
const absent = (e: unknown) => /^(?:ECONN|ENOTFOUND|EAI_AGAIN|ETIMEDOUT|EHOSTUNREACH|ENETUNREACH|EPIPE|57P0[123]$|08)/.test((e as { code?: string }).code ?? '') || /connection (?:terminated|timeout)|timeout exceeded when trying to connect/i.test((e as Error).message);

function postgres(url: string): Db {
  pg.types.setTypeParser(INT8, Number);
  const pool = new pg.Pool({ connectionString: url, connectionTimeoutMillis: 10_000, statement_timeout: 10_000 });
  // a resting connection that breaks would end the whole server otherwise; the pool opens a new one by itself
  pool.on('error', e => console.error('database connection lost:', (e as { code?: string }).code ?? e.name));
  const on = (c: pg.Pool | pg.PoolClient): Queries => ({ query: async <T>(sql: string, values?: unknown[]) => (await c.query(sql, values)).rows as T[], run: async sql => { await c.query(sql); } });
  return {
    ...on(pool),
    async transaction(work) {
      const c = await pool.connect(); let broken: Error | undefined;
      // the pool listens only to resting connections; one that breaks in here would end the whole server, and not just this request
      const lost = (e: Error) => { broken = e; }; c.on('error', lost);
      try { await c.query('begin'); const done = await work(on(c)); await c.query('commit'); return done; }
      catch (e) { await c.query('rollback').catch((e: Error) => { broken ??= e; }); throw e; }
      finally { c.off('error', lost); c.release(broken); }
    },
    close: () => pool.end(),
  };
}

async function local(folder?: string): Promise<Db> {
  if (folder) await mkdir(folder, { recursive: true });
  const { PGlite } = await import('@electric-sql/pglite');                 // a development dependency, not there on the public server
  const db = await PGlite.create({ dataDir: folder, parsers: { [INT8]: Number } });
  const on = (c: Pick<typeof db, 'query' | 'exec'>): Queries => ({ query: async <T>(sql: string, values?: unknown[]) => (await c.query<T>(sql, values)).rows, run: async sql => { await c.exec(sql); } });
  return { ...on(db), transaction: work => db.transaction(t => work(on(t as unknown as typeof db))), close: () => db.close() };
}

/** Opens the database and brings its tables up to date. One that does not answer yet gets some time: both may just be starting. */
export async function openDb(where: Config['database']): Promise<Db> {
  const db = 'url' in where ? postgres(where.url) : await local(where.folder);
  const until = Date.now() + ('url' in where ? where.patience : 0);
  for (let told = false; ;) {
    try { await migrate(db); return db; }
    catch (e) {
      if (!absent(e) || Date.now() >= until) { await db.close().catch(() => {}); throw e; }
      if (!told) { told = true; console.error('the database does not answer yet, trying again:', (e as { code?: string }).code ?? (e as Error).name); }
      await new Promise(done => setTimeout(done, 1000));
    }
  }
}

async function migrate(db: Db) {
  await db.transaction(async q => {
    await q.query('select pg_advisory_xact_lock(20270101)');               // the old and the new server overlap while one takes over from the other
    await q.run('create table if not exists schema_steps (step int primary key, at timestamptz not null default now())');
    const [{ done }] = await q.query<{ done: number }>('select count(*) as done from schema_steps');
    for (let step = done; step < STEPS.length; step++) { await q.run(STEPS[step]); await q.query('insert into schema_steps (step) values ($1)', [step + 1]); }
  });
}
