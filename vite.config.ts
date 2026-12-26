import { existsSync, readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { brotliCompressSync, constants, gzipSync } from 'node:zlib';
import { getRequestListener } from '@hono/node-server';
import { defineConfig, type Plugin } from 'vite';

/** Every page is a folder here with an index.html, found by itself; see docs/phase2.md. Its scripts are named after it. */
const home = fileURLToPath(new URL('.', import.meta.url));
const folders = readdirSync(home).filter(d => !['dist', 'public', 'node_modules', 'playwright-report'].includes(d) && existsSync(join(home, d, 'index.html')));
const pages = { gate: join(home, 'index.html'), nothing: join(home, '404.html'), ...Object.fromEntries(folders.map(d => [d, join(home, d, 'index.html')])) };

/** `npm run dev`: the API of the real server beside the pages, with a database that stays in .data/. Changes to the server are there with the next request, new tables after a restart. */
const api: Plugin = {
  name: 'api', apply: 'serve',
  configureServer(vite) {
    const load = async () => {
      const { readConfig } = await vite.ssrLoadModule('/server/config.ts') as typeof import('./server/config'), { openDb } = await vite.ssrLoadModule('/server/db.ts') as typeof import('./server/db'), { Counts } = await vite.ssrLoadModule('/server/counts.ts') as typeof import('./server/counts');
      const config = readConfig({ DATABASE_FOLDER: join(home, '.data/db'), CONTACT: 'nobody@example.org', STORED_IN: '내 컴퓨터', ...process.env }); return { config, counts: new Counts(), db: await openDb(config.database) };
    };
    let parts: ReturnType<typeof load> | undefined;
    vite.middlewares.use((req, res, next) => {
      if (!req.url?.startsWith('/api/')) return next();
      (async () => {
        const ready = await (parts ??= load()), { api } = await vite.ssrLoadModule('/server/app.ts') as typeof import('./server/app');
        await getRequestListener(api(ready).fetch)(req, res);
      })().catch(next);
    });
  },
};

/** What the server hands out packed, it packs once and here. */
const pack: Plugin = {
  name: 'pack', apply: 'build',
  writeBundle: { order: 'post', sequential: true, handler({ dir }) {
    for (const f of readdirSync(dir!, { recursive: true, encoding: 'utf8' })) if (/\.(html|js|css|wasm|svg|json)$/.test(f)) {
      const file = join(dir!, f), bytes = readFileSync(file);
      writeFileSync(`${file}.br`, brotliCompressSync(bytes, { params: { [constants.BROTLI_PARAM_QUALITY]: bytes.length > 2e6 ? 9 : 11, [constants.BROTLI_PARAM_SIZE_HINT]: bytes.length } })); writeFileSync(`${file}.gz`, gzipSync(bytes, { level: 9 }));
    }
  } },
};

export default defineConfig(({ isSsrBuild }) => isSsrBuild ? {
  // the server in one file, so that it runs without node_modules; PGlite is for development and tests only and stays outside
  build: { outDir: 'dist-server', copyPublicDir: false, target: 'node22', rollupOptions: { output: { entryFileNames: '[name].mjs' } } },
  ssr: { noExternal: true, external: ['@electric-sql/pglite', 'pg-native'] },
} : {
  appType: 'mpa',                                               // a wrong address is a wrong address in development too
  plugins: [api, pack],
  build: { rollupOptions: { input: pages } },
  optimizeDeps: { include: ['onnxruntime-web/wasm'] },        // otherwise the page reloads when the first photo is chosen
  worker: { format: 'es' },
});
