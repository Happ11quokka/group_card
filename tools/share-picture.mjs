// Makes the preview pictures for shared links from the pages themselves: public/share-gate.jpg for the first page, public/share.jpg for the demo.
// usage: npm run build && NODE_ENV=test PORT=4318 npm start &   then   node tools/share-picture.mjs http://localhost:4318/ [gate] [demo]     (without a name: both)
import { chromium } from '@playwright/test';
const [url, ...names] = process.argv.slice(2), wanted = name => !names.length || names.includes(name);
const browser = await chromium.launch({ channel: 'chrome' }), clip = { x: 0, y: 0, width: 1200, height: 630 };
const open = (height, path) => browser.newPage({ viewport: { width: 1200, height }, deviceScaleFactor: 2, reducedMotion: 'reduce' }).then(async page => { await page.goto(new URL(path, url).href, { waitUntil: 'networkidle' }); return page; });

if (wanted('gate')) {
  // only the gate under its title: a messenger shows it small, and prints the sentence beside it
  const page = await open(630, '/');
  await page.addStyleTag({ content: 'nav, footer, header p { display: none !important } .scene { padding-top: 34px !important; min-height: 100vh !important } h1 { font-size: 124px !important }' });
  await page.waitForTimeout(500);
  await page.screenshot({ path: 'public/share-gate.jpg', type: 'jpeg', quality: 86, scale: 'css', clip });
}
if (wanted('demo')) {
  const page = await open(706, '/demo/'); await page.locator('#app[data-panels=ready]').waitFor();
  await page.locator('#toggle').click(); await page.locator('#whole').click(); await page.waitForTimeout(600);
  await page.addStyleTag({ content: `
    #app > :not(#stage, header.title) { display: none !important }
    header.title { position: fixed; inset: 26px 0 auto; margin: auto; width: max-content; max-width: none; scale: 1.25; transform-origin: top; text-align: left }
    header.title :is(.example, #sound) { display: none }
    .panels { display: none !important }` });
  await page.waitForTimeout(500);
  await page.screenshot({ path: 'public/share.jpg', type: 'jpeg', quality: 84, scale: 'css', clip });
}
await browser.close();
