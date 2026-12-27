// Records the scene after pinning, for looking at by eye: <dir>/pc.mp4, phone.mp4 and a picture for every 0.75 s. Needs ffmpeg.
// usage: node tools/shots-reveal.mjs <url of the built page> <existing dir> [paper] [panel title]
import { execFileSync } from 'node:child_process';
import { mkdirSync, rmSync, writeFileSync } from 'node:fs';
import { chromium } from '@playwright/test';
const [url, dir, paper = '노랑', panel] = process.argv.slice(2);
const browser = await chromium.launch({ channel: 'chrome' });
const errors = [];
await Promise.all([['pc', 1440, 900, 1, false], ['phone', 390, 844, 2, true]].map(async ([name, width, height, deviceScaleFactor, hasTouch]) => {
  const page = await browser.newPage({ viewport: { width, height }, deviceScaleFactor, hasTouch, isMobile: hasTouch });
  await page.addInitScript(() => localStorage.setItem('saehae-hanjul:intro', '1'));                  // without the opening
  page.on('console', m => ['error', 'warning'].includes(m.type()) && errors.push(`${name}: ${m.text()}`));
  page.on('pageerror', e => errors.push(`${name}: ${e}`));
  const tap = async name => { const b = page.getByRole('button', { name }); await (hasTouch ? b.tap() : b.click()); };
  await page.goto(url); await page.locator('#app[data-panels=ready]').waitFor();
  await tap('한 줄 남기기'); await tap(/^제안/); await page.waitForTimeout(900); await tap(paper);
  await page.getByRole('textbox').fill('등본 한 장이면 다 되는 새해가 오면 좋겠어요');
  await tap('벽으로 가져가기'); await page.waitForTimeout(1400);
  if (panel) { await tap(panel); await page.waitForTimeout(2000); }

  const cdp = await page.context().newCDPSession(page), tmp = `${dir}/${name}-frames`, frames = []; mkdirSync(tmp);
  cdp.on('Page.screencastFrame', ({ data, metadata, sessionId }) => {
    const file = `${tmp}/${String(frames.length).padStart(5, '0')}.jpg`; writeFileSync(file, Buffer.from(data, 'base64'));
    frames.push([file, metadata.timestamp]); cdp.send('Page.screencastFrameAck', { sessionId }).catch(() => {});
  });
  await cdp.send('Page.startScreencast', { format: 'jpeg', quality: 88, maxWidth: width * deviceScaleFactor, maxHeight: height * deviceScaleFactor });
  await tap('압정 꽂기');
  await page.getByRole('button', { name: '병풍 전체 보기' }).waitFor({ timeout: 60_000 }); await page.waitForTimeout(6000);
  await tap('병풍 전체 보기'); await page.waitForTimeout(3000);
  await cdp.send('Page.stopScreencast'); await cdp.detach();
  // a frame only comes when something has changed, so each is shown until the next one
  writeFileSync(`${tmp}/list.txt`, frames.map(([f, t], i) => `file '${f}'\nduration ${Math.max(0.001, (frames[i + 1]?.[1] ?? t + 1) - t)}`).join('\n'));
  execFileSync('ffmpeg', ['-v', 'error', '-y', '-f', 'concat', '-safe', '0', '-i', `${tmp}/list.txt`, '-vf', 'fps=30,scale=trunc(iw/2)*2:trunc(ih/2)*2', '-c:v', 'libx264', '-crf', '20', '-pix_fmt', 'yuv420p', `${dir}/${name}.mp4`]);
  execFileSync('ffmpeg', ['-v', 'error', '-y', '-i', `${dir}/${name}.mp4`, '-vf', 'fps=4/3', `${dir}/${name}-%02d.png`]);
  console.log(`${name}: ${frames.length} frames in ${(frames.at(-1)[1] - frames[0][1]).toFixed(1)} s`); rmSync(tmp, { recursive: true });
}));
await browser.close();
if (errors.length) { console.log(errors.join('\n')); process.exitCode = 1; }
