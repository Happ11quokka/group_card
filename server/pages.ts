// Hands out the built pages and their files.
import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { serveStatic } from '@hono/node-server/serve-static';
import { Hono } from 'hono';

export function pages(folder: string) {
  const names = new Set(readdirSync(folder).filter(d => existsSync(join(folder, d, 'index.html')))), nothing = readFileSync(join(folder, '404.html'), 'utf8');
  const app = new Hono();

  // /demo is the same place as /demo/, but has one address only
  app.get('/:page', (c, next) => names.has(c.req.param('page')) ? Promise.resolve(c.redirect(`${c.req.path}/${new URL(c.req.url).search}`, 308)) : next());

  // whoever comes again gets only what is new. The time has to be the same, not just earlier: after going back to an older deployment the files are older
  app.use(async (c, next) => {
    await next(); const time = c.res.headers.get('Last-Modified');
    if (c.res.status !== 200 || !time || c.req.header('If-Modified-Since') !== time) return;
    const { headers, body } = c.res; await body?.cancel(); headers.delete('Content-Length');
    c.res = undefined; c.res = new Response(null, { status: 304, headers });          // Hono would mix the old headers in again
  });
  // names in /assets/ change with what is in them; `precompressed` files are made by vite.config.ts
  app.use(serveStatic({ root: folder, precompressed: true, onFound: (path, c) => { c.header('Cache-Control', path.includes('/assets/') ? 'public, max-age=31536000, immutable' : 'no-cache'); } }));
  app.all('*', c => c.html(nothing, 404));
  return app;
}
