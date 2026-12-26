// Works out the sheets and the places of the public wall and writes src/data/sheets.json and slots.json.
// Only for before the first real line: every line keeps the number of its place, so other files would move what people have written.
// usage: node tools/slots.mjs
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { PNG } from 'pngjs';
import { createServer } from 'vite';
const data = name => new URL(`../src/data/${name}`, import.meta.url);
if (existsSync(data('slots.json')) && !process.argv.includes('--again')) { console.error('The places are there already. New ones would move every line on the public wall; if there is none yet: --again'); process.exit(1); }
const vite = await createServer({ configFile: false, appType: 'custom', server: { middlewareMode: true, hmr: false, ws: false }, optimizeDeps: { noDiscovery: true } });
const { layoutPanel, paintingFromPixels } = await vite.ssrLoadModule('/src/layout.ts'), { findSlots, pack, unpack } = await vite.ssrLoadModule('/src/slots.ts'), { PANELS } = await vite.ssrLoadModule('/src/data/panels.ts');
const sheets = PANELS.map(p => { const png = PNG.sync.read(readFileSync(data(`panel-${p.key}-grid.png`))); return layoutPanel(paintingFromPixels(png.data, png.width, png.height), p.seed).map(pack); });
await vite.close();
const slots = findSlots(sheets.map(all => all.map(unpack)));
writeFileSync(data('sheets.json'), `[${sheets.map(all => `[\n${all.map(s => JSON.stringify(s)).join(',\n')}\n]`).join(',\n')}]\n`);
writeFileSync(data('slots.json'), `[\n${slots.map(s => JSON.stringify(s)).join(',\n')}\n]\n`);
console.log(`${sheets.flat().length} sheets, ${slots.length} places: ${PANELS.map((p, i) => `${p.key} ${slots.filter(s => s[0] === i).length}`).join(', ')}`);
