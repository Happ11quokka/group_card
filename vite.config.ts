import { readFileSync } from 'node:fs';
import { defineConfig } from 'vite';

// `vite preview`, and with it every browser test, answers with the same security headers as the public server.
const caddy = readFileSync(new URL('./Caddyfile', import.meta.url), 'utf8');
const policy = /Content-Security-Policy "([^"]+)"/.exec(caddy)?.[1];
if (!policy) throw new Error('no Content-Security-Policy in the Caddyfile');

export default defineConfig({
  preview: { headers: { 'Content-Security-Policy': policy, 'X-Content-Type-Options': 'nosniff', 'Referrer-Policy': 'no-referrer' } },
  optimizeDeps: { include: ['onnxruntime-web/wasm'] },        // otherwise the page reloads when the first photo is chosen
  worker: { format: 'es' },
});
