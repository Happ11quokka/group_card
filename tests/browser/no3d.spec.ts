import { expect, test } from './test';

test.use({ launchOptions: { args: ['--disable-3d-apis'] } });

test('explains itself and still shows the picture and the lines when 3D is not available', async ({ page }) => {
  await page.goto('/demo/');
  await expect(page.getByRole('heading', { name: '이 기기에서는 3D 벽을 볼 수 없어요' })).toBeInViewport();
  await expect(page.getByText('다른 기기로 열어 보세요')).toBeVisible();
  await expect(page.getByRole('img', { name: /까치.*호랑이/ })).toBeVisible();
  expect(await page.getByRole('listitem').count()).toBeGreaterThanOrEqual(150);
  await expect(page.getByText('모두 가상의 예시예요.', { exact: true })).toBeVisible();
  await expect(page.getByRole('heading', { name: '땅 두루마리, 창구 방문' })).toBeVisible();
  await expect(page.getByText('그림과 예시 글은 생성형 AI로 만들었어요')).toBeVisible(); await expect(page.getByRole('link', { name: /라이선스/ })).toHaveAttribute('href', '/licenses.html');
  await expect(page.getByRole('button', { name: '다시 열기' })).toBeVisible();
});

test('the demo still says that it is one and leads to the real thing', async ({ page }) => {
  await page.goto('/demo/'); const heading = page.getByRole('heading', { name: '이 기기에서는 3D 벽을 볼 수 없어요' }), real = page.getByRole('link', { name: '실제로 참여하기' });
  const [a, b] = [(await heading.boundingBox())!, (await real.boundingBox())!]; expect(b.y + b.height).toBeLessThanOrEqual(a.y); await real.click(); await expect(page).toHaveURL('/write/');
});

test('one is led to where one can write all the same', async ({ page }) => {
  await page.goto('/demo/'); const write = page.getByRole('link', { name: '3D 없이 한 줄 쓰기' }); await expect(write).toBeInViewport({ ratio: 1 }); await write.click(); await expect(page).toHaveURL('/write/');
});

test('the public wall leads to the easy page, where everything can be done without 3D', async ({ page }) => {
  await page.goto('/wall/'); await expect(page.getByRole('heading', { level: 1, name: '이 기기에서는 3D 그림을 볼 수 없어요' })).toBeInViewport(); await expect(page.getByRole('img', { name: /까치.*호랑이/ })).toBeVisible();
  const way = page.getByRole('link', { name: '쉬운 화면에서 쓰고 읽기' }); await expect(way).toBeInViewport({ ratio: 1 }); expect((await way.boundingBox())!.height).toBeGreaterThanOrEqual(44); await way.click(); await expect(page).toHaveURL('/write/');
});

test('the village leads to the pages without 3D', async ({ page }) => {
  await page.goto('/village/'); await expect(page.getByRole('heading', { level: 2, name: '이 기기에서는 마을을 걸을 수 없어요' })).toBeInViewport(); await expect(page.locator('canvas')).toBeHidden(); await expect(page.getByRole('navigation')).toBeHidden();
  for (const width of [280, 1440]) for (const letters of ['100%', '200%']) { await page.setViewportSize({ width, height: 640 }); await page.evaluate(size => { document.documentElement.style.fontSize = size; }, letters); expect(await page.evaluate(() => document.querySelector('main')!.scrollWidth - innerWidth)).toBeLessThanOrEqual(0); }
  await page.getByRole('link', { name: '쉬운 화면으로 가기' }).click(); await expect(page).toHaveURL('/write/');
});
