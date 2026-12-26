// Makes the preview picture for shared links (public/share.jpg) from the page itself.
// usage: npm run build && NODE_ENV=test PORT=4318 npm start &   then   node tools/share-picture.mjs http://localhost:4318/demo/
import { chromium } from '@playwright/test';
const browser = await chromium.launch({ channel: 'chrome' });
const page = await browser.newPage({ viewport: { width: 1200, height: 706 }, deviceScaleFactor: 2, reducedMotion: 'reduce' });
await page.goto(process.argv[2]); await page.locator('#app[data-panels=ready]').waitFor();
await page.locator('#toggle').click(); await page.locator('#whole').click(); await page.waitForTimeout(600);
await page.addStyleTag({ content: `
  #app > :not(#stage, header.title) { display: none !important }
  header.title { position: fixed; inset: 26px 0 auto; margin: auto; width: max-content; max-width: none; scale: 1.25; transform-origin: top; text-align: left }
  header.title :is(.example, #sound) { display: none }
  .panels { display: none !important }` });
await page.waitForTimeout(500);
await page.screenshot({ path: 'public/share.jpg', type: 'jpeg', quality: 84, scale: 'css', clip: { x: 0, y: 0, width: 1200, height: 630 } });
await browser.close();
