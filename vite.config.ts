import { existsSync, readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { defineConfig } from 'vite';

// `vite preview`, and with it every browser test, answers with the same security headers as the public server.
const caddy = readFileSync(new URL('./Caddyfile', import.meta.url), 'utf8');
const policy = /Content-Security-Policy "([^"]+)"/.exec(caddy)?.[1];
if (!policy) throw new Error('no Content-Security-Policy in the Caddyfile');

/** Every page is a folder with an index.html; see docs/phase2.md. */
const at = (path: string) => fileURLToPath(new URL(path, import.meta.url));
const pages = ['.', 'write', 'wall', 'village', 'demo', 'privacy', 'admin'].map(p => at(`./${p}/index.html`)).filter(p => existsSync(p));

export default defineConfig({
  build: { rollupOptions: { input: pages } },
  preview: { headers: { 'Content-Security-Policy': policy, 'X-Content-Type-Options': 'nosniff', 'Referrer-Policy': 'no-referrer' } },
  optimizeDeps: { include: ['onnxruntime-web/wasm'] },        // otherwise the page reloads when the first photo is chosen
  worker: { format: 'es' },
});
