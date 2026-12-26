// Records the moving pictures, for looking at by eye: the whole screen for one pass, and pictures of single panels while they move. Needs ffmpeg.
// usage: node tools/shots-motion.mjs <url of the built page> <existing dir> [seconds]
import { execFileSync } from 'node:child_process';
import { mkdirSync, rmSync, writeFileSync } from 'node:fs';
import { chromium } from '@playwright/test';
const [url, dir, seconds = '25'] = process.argv.slice(2);
const browser = await chromium.launch({ channel: 'chrome' }), errors = [];
await Promise.all([['pc', 1440, 900, 2, false], ['phone', 390, 844, 2, true]].map(async ([name, width, height, deviceScaleFactor, hasTouch]) => {
  const page = await browser.newPage({ viewport: { width, height }, deviceScaleFactor, hasTouch, isMobile: hasTouch });
  await page.addInitScript(() => localStorage.setItem('saehae-hanjul:intro', '1'));                  // without the opening
  page.on('console', m => ['error', 'warning'].includes(m.type()) && errors.push(`${name}: ${m.text()}`));
  page.on('pageerror', e => errors.push(`${name}: ${e}`));
  const tap = async label => { const b = page.getByRole('button', { name: label, exact: true }); await (hasTouch ? b.tap() : b.click()); };
  await page.goto(url); await page.locator('#app[data-panels=ready]').waitFor();
  await tap('그림 보기'); await page.waitForTimeout(1500);

  const cdp = await page.context().newCDPSession(page), tmp = `${dir}/${name}-frames`, frames = []; mkdirSync(tmp);
  cdp.on('Page.screencastFrame', ({ data, metadata, sessionId }) => {
    const file = `${tmp}/${String(frames.length).padStart(5, '0')}.jpg`; writeFileSync(file, Buffer.from(data, 'base64'));
    frames.push([file, metadata.timestamp]); cdp.send('Page.screencastFrameAck', { sessionId }).catch(() => {});
  });
  await cdp.send('Page.startScreencast', { format: 'jpeg', quality: 88, maxWidth: width * (hasTouch ? 2 : 1), maxHeight: height * (hasTouch ? 2 : 1) });
  await tap('병풍 전체'); await page.waitForTimeout(Number(seconds) * 1000);
  await cdp.send('Page.stopScreencast'); await cdp.detach();
  // a frame only comes when something has changed, so each is shown until the next one
  writeFileSync(`${tmp}/list.txt`, frames.map(([f, t], i) => `file '${f}'\nduration ${Math.max(0.001, (frames[i + 1]?.[1] ?? t + 1) - t)}`).join('\n'));
  execFileSync('ffmpeg', ['-v', 'error', '-y', '-f', 'concat', '-safe', '0', '-i', `${tmp}/list.txt`, '-vf', 'fps=30,scale=trunc(iw/2)*2:trunc(ih/2)*2', '-c:v', 'libx264', '-crf', '20', '-pix_fmt', 'yuv420p', `${dir}/whole-${name}.mp4`]);
  console.log(`${name}: ${frames.length} frames in ${(frames.at(-1)[1] - frames[0][1]).toFixed(1)} s`); rmSync(tmp, { recursive: true });

  // then into every panel; its movement begins on arrival
  for (const [i, key] of ['sunrise', 'tiger', 'sheep', 'pouch', 'kite', 'maehwa'].entries()) {
    await page.locator('#panels button').nth(i).dispatchEvent('click'); await page.waitForTimeout(4700);
    await page.screenshot({ path: `${dir}/${key}-${name}.png` });
  }
}));
await browser.close();
if (errors.length) { console.log(errors.join('\n')); process.exitCode = 1; }
