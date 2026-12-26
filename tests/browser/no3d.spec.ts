import { expect, test } from '@playwright/test';

test.use({ launchOptions: { args: ['--disable-3d-apis'] } });

test('explains itself and still shows the picture and the lines when 3D is not available', async ({ page }) => {
  await page.goto('/');
  await expect(page.getByRole('heading', { name: '이 기기에서는 3D 벽을 볼 수 없어요' })).toBeInViewport();
  await expect(page.getByText('다른 기기로 열어 보세요')).toBeVisible();
  await expect(page.getByRole('img', { name: /까치.*호랑이/ })).toBeVisible();
  expect(await page.getByRole('listitem').count()).toBeGreaterThanOrEqual(150);
  await expect(page.getByText('모두 가상의 예시예요.', { exact: true })).toBeVisible();
  await expect(page.getByRole('button', { name: '다시 열기' })).toBeVisible();
});
