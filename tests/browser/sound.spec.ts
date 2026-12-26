import { expect, test, type Page } from './test';

const button = (page: Page, name: string | RegExp) => page.getByRole('button', { name });

/** Listens in at the end of the page's sound: how loud it is right now, 0 = silence. */
async function listen(page: Page) {
  await page.addInitScript(() => {
    const ears: AnalyserNode[] = [], connect = AudioNode.prototype.connect as (...a: unknown[]) => unknown;
    AudioNode.prototype.connect = function (this: AudioNode, to: unknown, ...more: unknown[]) {
      if (to instanceof AudioDestinationNode) { const ear = to.context.createAnalyser(); ear.fftSize = 32768; ears.push(ear); connect.call(this, ear); }
      return connect.call(this, to, ...more);
    } as typeof AudioNode.prototype.connect;
    (window as unknown as { loud(): number }).loud = () => Math.max(0, ...ears.filter(e => e.context.state === 'running').map(e => { const d = new Float32Array(e.fftSize); e.getFloatTimeDomainData(d); return Math.sqrt(d.reduce((s, v) => s + v * v, 0) / d.length); }));
  });
}
const loud = (page: Page) => page.evaluate(() => (window as unknown as { loud(): number }).loud());

test('silent until switched on, and the choice is kept', async ({ page }) => {
  await listen(page); const files: string[] = []; page.on('request', r => { if (r.url().includes('/sound/')) files.push(r.url().split('/').pop()!); });
  await page.goto('/demo/'); await expect(button(page, '한 줄 남기기')).toBeVisible();
  // a whole paper pinned without a sound
  await button(page, '한 줄 남기기').click(); await button(page, /^제안/).click(); await page.waitForTimeout(700); expect(await loud(page)).toBe(0); expect(files).toEqual([]);
  await button(page, '접어 두기').click();

  await button(page, '소리 켜기').click(); await expect(button(page, '소리 끄기')).toBeVisible();
  await expect.poll(() => loud(page), { timeout: 10_000 }).toBeGreaterThan(0.004); expect(files).toContain('music.mp3');
  // again after a reload, but only with the first touch
  await page.reload(); await expect(button(page, '소리 끄기')).toBeVisible(); await page.waitForTimeout(600); expect(await loud(page)).toBe(0);
  await button(page, '확대').click(); await expect.poll(() => loud(page), { timeout: 10_000 }).toBeGreaterThan(0.004);
  await button(page, '소리 끄기').click(); await expect.poll(() => loud(page)).toBe(0);
  await page.reload(); await button(page, '축소').click(); await expect(button(page, '소리 켜기')).toBeVisible(); await page.waitForTimeout(600); expect(await loud(page)).toBe(0);
});

test('seal, paper and pin are heard when sound is on', async ({ page }) => {
  await listen(page); await page.route('**/sound/music.mp3', r => r.abort());                 // only the small noises
  await page.goto('/demo/'); await button(page, '소리 켜기').click(); await page.waitForTimeout(500);
  const heard = async (act: () => Promise<unknown>) => { expect(await loud(page)).toBeLessThan(1e-4); await act(); await expect.poll(() => loud(page), { timeout: 3000, intervals: [60] }).toBeGreaterThan(0.001); await page.waitForTimeout(1500); };
  await button(page, '한 줄 남기기').click(); await heard(() => button(page, /^제안/).click());
  await page.getByRole('textbox', { name: '한 줄 쓰기' }).fill('등본 한 장이면 다 되는 새해'); await button(page, '벽으로 가져가기').click(); await expect(page.locator('#say')).toContainText('자리예요'); await page.waitForTimeout(1000);
  await heard(() => button(page, '압정 꽂기').click());
});

test('the paper of a scroll is heard while it runs, and falls silent with it', async ({ page }) => {
  await listen(page); await page.route('**/sound/music.mp3', r => r.abort());
  await page.goto('/demo/'); await button(page, '소리 켜기').click(); await button(page, '그림 보기').click(); await button(page, '병풍 전체').click();
  await expect(page.getByRole('status')).toHaveText(/^여섯 폭 병풍이 모두 보여요/, { timeout: 10_000 });
  for (const again of [false, true]) {                                      // the first pull may be over before the file has come
    await button(page, /^하늘 두루마리/).focus(); await page.keyboard.press('Enter');
    if (again) await expect.poll(() => loud(page), { timeout: 3000, intervals: [60] }).toBeGreaterThan(0.001);
    await page.waitForTimeout(1500); await expect.poll(() => loud(page), { timeout: 6000 }).toBeLessThan(2e-4); await button(page, '말아 두기').click(); await page.waitForTimeout(1500);
  }
});
