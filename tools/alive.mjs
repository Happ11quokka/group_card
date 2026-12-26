// Is the public site there, for anybody and complete? Asks like a stranger without a login for every page, the server's own word that it
// reaches its database, and everything that films, sounds and photo stickers need. Prints one line; exit code 1 = something is missing.
// usage: node tools/alive.mjs [address]        no packages needed, runs on any Node from 20 on
import { existsSync, readdirSync } from 'node:fs';
const home = new URL(process.argv[2] ?? 'https://saehae-hanjul.up.railway.app/'), wrong = [];
/** `whole` = false: only whether it is there, for the 19 MB of the background remover */
const ask = async (path, type, whole = true) => {
  const t = Date.now();
  try {
    const r = await fetch(new URL(path, home), { method: whole ? 'GET' : 'HEAD', redirect: 'manual', signal: AbortSignal.timeout(30_000) }), body = await r.arrayBuffer(), kind = r.headers.get('content-type') ?? '';
    // a login page or an error page of the host would answer as well, but not with this kind of file
    if (r.status !== 200) wrong.push(`${path}: ${r.status}`); else if (!kind.includes(type) || !type && kind.includes('html')) wrong.push(`${path}: ${kind || 'no type'}`); else if (whole && !body.byteLength) wrong.push(`${path}: empty`);
    return { text: () => new TextDecoder().decode(body), headers: r.headers, ms: Date.now() - t };
  } catch (e) { wrong.push(`${path}: ${e.cause?.code ?? e.name}`); return { text: () => '', headers: new Headers(), ms: Date.now() - t }; }
};
const page = await ask('/', 'text/html');
if (!page.text().includes('<title>한 줄로 그리는 새해</title>')) wrong.push('/: another page');
if (!page.headers.get('content-security-policy')?.includes("connect-src 'self'")) wrong.push('/: no Content-Security-Policy');
if (!(await ask('/api/health', 'json')).text().includes('"ok":true')) wrong.push('/api/health: not well');
// every page is a folder with an index.html, as for vite.config.ts; each names its scripts and styles, and those name the rest
const root = new URL('../', import.meta.url), others = readdirSync(root).filter(d => !['dist', 'public', 'node_modules', 'playwright-report'].includes(d) && existsSync(new URL(`${d}/index.html`, root))).map(d => `/${d}/`);
const named = text => [...text.matchAll(/\/?assets\/[\w.-]+\.(?:woff2|png|js|css|onnx|wasm)/g)].map(m => `/${m[0].replace(/^\//, '')}`), more = new Set(named(page.text()));
for (const p of others) for (const q of named((await ask(p, 'text/html')).text())) more.add(q);
if (![...more].some(p => p.endsWith('.js')) || ![...more].some(p => p.endsWith('.css'))) wrong.push('no script or style');
// also those that are only named by another one, as the model and its engine are in the script that runs beside the page
for (const p of more) if (/\.(js|css)$/.test(p)) for (const q of named((await ask(p, p.endsWith('.js') ? 'javascript' : 'css')).text())) more.add(q);
for (const kind of ['onnx', 'wasm']) if (![...more].some(p => p.endsWith(kind))) wrong.push(`no .${kind} named`);
const type = { woff2: 'font', png: 'image/png', js: 'javascript', onnx: '', wasm: 'wasm', webp: 'image/webp', mp4: 'video/mp4', mp3: 'audio', html: 'text/html' };
// and every picture, film, sound and page in the public folder beside this script
for (const f of readdirSync(new URL('../public/', import.meta.url), { recursive: true })) if (/\w\.\w+$/.test(f)) more.add(`/${f}`);
await Promise.all([...more].filter(p => !/\.(js|css)$/.test(p)).map(p => ask(p, type[p.split('.').pop()] ?? '', !/\.(onnx|wasm)$/.test(p))));
console.log(`${new Date().toISOString()} ${home.host} ${wrong.length ? `NOT OK: ${wrong.join(', ')}` : `ok, page in ${page.ms} ms, ${more.size + others.length + 1} files`}`);
process.exitCode = wrong.length ? 1 : 0;
