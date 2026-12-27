// Starts the server. `npm run build` puts it into dist-server/main.mjs, beside the pages in dist/.
import { serve } from '@hono/node-server';
import { fileURLToPath } from 'node:url';
import { server } from './app';
import { readConfig } from './config';
import { Counts } from './counts';
import { openDb } from './db';
import { openLines } from './lines';

async function start() {
  const config = readConfig(process.env);
  const db = await openDb(config.database).catch((e: Error & { code?: string }) => { throw new Error(`데이터베이스를 열지 못해 서버를 시작하지 않아요: ${e.code ?? ''} ${e.message}`); });
  if (!config.reviewFirst) {
    // and again every minute: the server before this one may take a last line while this one starts, and that one waits
    const lines = openLines(db, config.secret, false), release = async () => { const n = await lines.release(); if (n) console.log(`lines that waited and are shown now: ${n}`); };
    await release(); setInterval(() => release().catch((e: Error & { code?: string }) => console.error('release', e.code ?? e.name)), 60_000).unref();
  }
  const counts = new Counts(); setInterval(() => counts.tidy(), 60_000).unref();
  const http = serve({ fetch: server({ db, config, counts }, fileURLToPath(new URL('../dist', import.meta.url))).fetch, port: config.port, hostname: config.host }, at => console.log(`listening on port ${at.port}`));
  // a new deployment takes over: answer what has begun, then go
  let going = false;
  const stop = () => {
    if (going) return; going = true; setTimeout(() => process.exit(1), 8000).unref();
    http.close(() => void db.close().finally(() => process.exit(0)));
    // browsers open connections in advance and leave them unused; nobody has to wait for those
    setTimeout(() => { if ('closeAllConnections' in http) http.closeAllConnections(); }, 2000).unref();
  };
  process.on('SIGTERM', stop); process.on('SIGINT', stop);
}
start().catch((e: Error) => { console.error(e.message); process.exit(1); });
