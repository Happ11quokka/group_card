// What the six pictures stand for: said below each of them, and all together on the slip about the work.
import { expect, test, type Page } from './test';

const SIX = [['새해 해돋이', '시작', /임금님 자리/], ['까치와 호랑이', '말하기', /까치가 큰 호랑이에게/], ['붉은 양', '함께하기', /2027년은 붉은 양의 해/], ['복주머니', '모으기', /한 줄씩 모아/], ['방패연', '떠나보내기', /묵은 불편을 날려/], ['매화와 달항아리', '이어지기', /국민과 행정을 이어요/]] as const;
const means = (page: Page) => page.locator('#means'), button = (page: Page, name: string | RegExp) => page.getByRole('button', { name, exact: typeof name === 'string' });

for (const [where, ready, first] of [['/wall/', '#app[data-panels=ready][data-lines=ready]', /^새해 해돋이/], ['/demo/', '#app[aria-busy=false], #app:not([aria-busy=true])', undefined]] as const) {
  test(`${where} says what each picture stands for, in their order, and nothing more once one reads or sees them all`, async ({ page }) => {
    await page.emulateMedia({ reducedMotion: 'reduce' }); await page.goto(where); await page.locator(ready).waitFor();
    if (first) await button(page, first).press('Enter'); else { await page.locator('#toggle').click(); await button(page, /^앞 그림, 새해 해돋이/).click(); }
    for (const [i, [title, word, says]] of SIX.entries()) {
      await expect(page.locator('#here')).toHaveText(title); await expect(means(page)).toHaveText(new RegExp(`^${word} `)); await expect(means(page)).toContainText(says); await expect(means(page)).toBeInViewport({ ratio: 1 });
      // right above the name, and over no button
      const slip = (await means(page).boundingBox())!, walk = (await page.locator('#walk').boundingBox())!; expect(slip.y + slip.height).toBeLessThanOrEqual(walk.y);
      if (i < 5) await button(page, new RegExp(`^다음 그림, ${SIX[i + 1][0]}`)).click();
    }
    await button(page, /병풍 전체|모두 보기/).click(); await expect(means(page)).toBeHidden();
  });

  test(`${where} has all six on the slip about the work, with where the first comes from`, async ({ page }) => {
    await page.emulateMedia({ reducedMotion: 'reduce' }); await page.goto(where); await page.locator(ready).waitFor(); await button(page, /작품 안내|안내$/).first().click();
    const slip = page.getByRole('dialog', { name: '작품 안내' }); await expect(slip.getByRole('definition')).toHaveCount(0); await slip.getByText('여섯 그림의 뜻 보기').click(); await expect(slip).toContainText('‘일월오봉도’에서 가져왔어요');
    await expect(slip.getByRole('term')).toHaveText(SIX.map(([title, word]) => `${title} ${word}`)); await expect(slip.getByRole('definition')).toHaveText(SIX.map(s => s[2]));
    // folded up again the next time, so that the way out is in sight
    await slip.getByRole('button', { name: '닫기' }).click(); await button(page, /작품 안내|안내$/).first().click(); await expect(slip.getByRole('definition')).toHaveCount(0); await expect(slip.getByRole('button', { name: '닫기' })).toBeInViewport({ ratio: 1 });
  });
}

test('where it would cover the picture it stays away', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' }); for (const [width, height] of [[320, 568], [844, 390]]) { await page.setViewportSize({ width, height }); await page.goto('/wall/'); await page.locator('#app[data-panels=ready][data-lines=ready]').waitFor(); await button(page, /^까치와 호랑이/).press('Enter'); await expect(page.locator('#here')).toHaveText('까치와 호랑이'); await expect(means(page)).toBeHidden(); }
});
