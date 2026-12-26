import { expect, test } from './test';

test('says what is invented, where lines stay and what is made with AI, and leads to the licences', async ({ page, context }) => {
  await page.goto('/demo/'); const open = page.getByRole('button', { name: /가상의 예시예요.*안내/ }); await open.click();
  const slip = page.getByRole('dialog', { name: '작품 안내' }); await expect(slip).toBeInViewport({ ratio: 1 });
  // on a small phone as well all of it is there at once
  await page.setViewportSize({ width: 360, height: 640 }); await expect(slip.getByRole('button', { name: '닫기' })).toBeInViewport({ ratio: 1 }); expect(await slip.evaluate(d => d.scrollHeight - d.clientHeight)).toBeLessThanOrEqual(1);
  for (const words of [/지어낸 예시/, /이 브라우저에만 저장돼요/, /민원으로 접수되지도 않아요/, /‘떼어 내기’.*두루마리.*‘지우기’/, /그림.*영상.*압정.*두루마리.*효과음.*예시 글.*생성형 AI로 만들었어요/]) await expect(slip).toContainText(words);
  const [list] = await Promise.all([context.waitForEvent('page'), slip.getByRole('link', { name: /라이선스/ }).click()]);
  for (const name of ['고운바탕', '나눔손글씨 펜', '개구', 'three.js', 'es-hangul', 'korcen', 'ONNX Runtime Web', 'U-2-Net']) await expect(list.getByRole('heading', { name })).toBeVisible();
  await list.getByText('라이선스 전문').first().click(); await expect(list.getByText('SIL OPEN FONT LICENSE Version 1.1').first()).toBeVisible(); await list.close();
  await page.keyboard.press('Escape'); await expect(slip).toBeHidden(); await expect(open).toBeFocused();
});

test('the pictures can be kept still without a setting of the system, and that stays so', async ({ page }) => {
  const clips: string[] = []; page.on('request', r => { if (r.url().includes('/motion/')) clips.push(r.url()); });
  await page.goto('/demo/'); await page.locator('#app[data-panels=ready]').waitFor();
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

test('once an own line hangs there, nothing calls it an example', async ({ page }) => {
  await page.addInitScript(() => localStorage.setItem('saehae-hanjul:lines', JSON.stringify({ version: 1, lines: [{ id: 'own-1', form: 'memo', paper: 'white', text: '꽃길 따라 가요', topics: [], stickers: [], mind: '바람', spot: { panel: 'tiger', x: 5.7, y: 10.5, rot: 0 }, at: 1000 }] })));
  await page.goto('/demo/'); const note = page.locator('#about'), list = page.locator('#notes'); await expect(note).toHaveText(/^내 글 말고는 모두 가상의 예시예요/); await expect(list).toHaveAccessibleName(/^벽에 붙은 한 줄\. 내 글 말고는 모두 가상의 예시 글이에요\./);
  await page.getByRole('button', { name: '내 한 줄' }).click(); await page.getByRole('button', { name: '떼어 내기' }).click(); await expect(note).toHaveText(/^벽에 붙은 글은 모두 가상의 예시예요/); await expect(list).toHaveAccessibleName(/^벽에 붙은 한 줄\. 모두 가상의 예시 글이에요\./);
  await page.getByRole('button', { name: '다시 붙이기' }).click(); await expect(note).toHaveText(/^내 글 말고는 모두 가상의 예시예요/);
});
