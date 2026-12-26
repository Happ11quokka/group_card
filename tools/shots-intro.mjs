// Records the opening on a computer and a phone, for looking at by eye: <dir>/pc.mp4, phone.mp4 and a contact sheet of each. Needs ffmpeg.
// usage: node tools/shots-intro.mjs <url of the built page> <existing dir>
import { execFileSync } from 'node:child_process';
import { mkdirSync, rmSync, writeFileSync } from 'node:fs';
import { chromium } from '@playwright/test';
const [url, dir] = process.argv.slice(2);
const browser = await chromium.launch({ channel: 'chrome' });
const errors = [];
for (const [name, width, height, deviceScaleFactor, touch] of [['pc', 1440, 900, 1, false], ['phone', 390, 844, 2, true]]) {
  const page = await browser.newPage({ viewport: { width, height }, deviceScaleFactor, hasTouch: touch, isMobile: touch });
  page.on('console', m => ['error', 'warning'].includes(m.type()) && errors.push(`${name}: ${m.text()}`));
  page.on('pageerror', e => errors.push(`${name}: ${e}`));
  const cdp = await page.context().newCDPSession(page), tmp = `${dir}/${name}-frames`, frames = []; mkdirSync(tmp);
  cdp.on('Page.screencastFrame', ({ data, metadata, sessionId }) => {
    const file = `${tmp}/${String(frames.length).padStart(5, '0')}.jpg`; writeFileSync(file, Buffer.from(data, 'base64'));
    frames.push([file, metadata.timestamp]); cdp.send('Page.screencastFrameAck', { sessionId }).catch(() => {});
  });
  await cdp.send('Page.startScreencast', { format: 'jpeg', quality: 88, maxWidth: width * deviceScaleFactor, maxHeight: height * deviceScaleFactor });
  await page.goto(url); const shown = await page.locator('.intro').waitFor({ timeout: 8000 }).then(() => Date.now(), () => 0);
  await page.locator('.intro').waitFor({ state: 'detached', timeout: 30_000 }); const over = Date.now(); await page.waitForTimeout(1500);
  await cdp.send('Page.stopScreencast'); await cdp.detach();
  writeFileSync(`${tmp}/list.txt`, frames.map(([f, t], i) => `file '${f}'\nduration ${Math.max(0.001, (frames[i + 1]?.[1] ?? t + 1) - t)}`).join('\n'));
  execFileSync('ffmpeg', ['-v', 'error', '-y', '-f', 'concat', '-safe', '0', '-i', `${tmp}/list.txt`, '-vf', 'fps=30,scale=trunc(iw/2)*2:trunc(ih/2)*2', '-c:v', 'libx264', '-crf', '20', '-pix_fmt', 'yuv420p', `${dir}/${name}.mp4`]);
  execFileSync('ffmpeg', ['-v', 'error', '-y', '-i', `${dir}/${name}.mp4`, '-vf', `fps=3,scale=${touch ? 260 : 480}:-2,tile=${touch ? '7x3' : '4x5'}:padding=6`, '-frames:v', '1', '-update', '1', `${dir}/${name}-sheet.jpg`]);
  console.log(`${name}: opening ${shown ? `${((over - shown) / 1000).toFixed(1)} s` : 'NOT SHOWN'}, ${frames.length} frames`); rmSync(tmp, { recursive: true }); await page.close();
}
await browser.close();
if (errors.length) { console.log(errors.join('\n')); process.exitCode = 1; }
