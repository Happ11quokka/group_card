import { expect, test } from './test';

test('says what is invented, where lines stay and what is made with AI, and leads to the licences', async ({ page, context }) => {
  await page.goto('/'); const open = page.getByRole('button', { name: /가상의 예시예요.*안내/ }); await open.click();
  const slip = page.getByRole('dialog', { name: '작품 안내' }); await expect(slip).toBeInViewport({ ratio: 1 });
  for (const words of [/지어낸 예시/, /이 브라우저에만 저장돼요/, /민원으로 접수되지도 않아요/, /그림.*영상.*효과음은 생성형 AI로 만들었어요/]) await expect(slip).toContainText(words);
  const [list] = await Promise.all([context.waitForEvent('page'), slip.getByRole('link', { name: /라이선스/ }).click()]);
  for (const name of ['고운바탕', '나눔손글씨 펜', '개구', 'three.js', 'es-hangul', 'korcen', 'ONNX Runtime Web', 'U-2-Net']) await expect(list.getByRole('heading', { name })).toBeVisible();
  await list.getByText('라이선스 전문').first().click(); await expect(list.getByText('SIL OPEN FONT LICENSE Version 1.1').first()).toBeVisible(); await list.close();
  await page.keyboard.press('Escape'); await expect(slip).toBeHidden(); await expect(open).toBeFocused();
});

test('the pictures can be kept still without a setting of the system, and that stays so', async ({ page }) => {
  const clips: string[] = []; page.on('request', r => { if (r.url().includes('/motion/')) clips.push(r.url()); });
  await page.goto('/'); await page.locator('#app[data-panels=ready]').waitFor();
  const choose = async (on: boolean) => {
    await page.getByRole('button', { name: /가상의 예시예요.*안내/ }).click(); const box = page.getByRole('switch', { name: '움직임 줄이기' });
    await expect(box).toBeChecked({ checked: !on }); await box.press('Space'); await page.getByRole('button', { name: '닫기' }).click();
  };
  const status = page.locator('#status'), whole = async () => { await page.getByRole('button', { name: '그림 보기' }).click(); await page.getByRole('button', { name: '병풍 전체' }).click(); };
  await choose(true); await whole(); await expect(status).toContainText('여섯 폭 병풍이 모두 보여요', { timeout: 500 }); await page.waitForTimeout(400); expect(clips).toEqual([]);
  await page.reload(); await page.locator('#app[data-panels=ready]').waitFor(); await whole(); await expect(status).toContainText('여섯 폭 병풍이 모두 보여요', { timeout: 500 }); expect(clips).toEqual([]);
  // and back again: now they come alive
  await choose(false); await expect(page.locator('#say')).toContainText('차례로 움직여요');
});
