import { expect, test, type Page } from '@playwright/test';

const button = (page: Page, name: string | RegExp) => page.getByRole('button', { name });
const text = (page: Page) => page.getByRole('textbox', { name: '한 줄 쓰기' });
const alert = (page: Page) => page.getByRole('alert');
const marked = (page: Page) => page.locator('#own-paper mark');

async function write(page: Page, words: string, paper = '노랑') {
  await page.goto('/'); await button(page, '한 줄 남기기').click();
  await button(page, /^불편/).click(); await expect(button(page, '불편 낙관. 바꾸기')).toBeVisible();
  await button(page, paper).click(); await text(page).fill(words);
  await button(page, '벽으로 가져가기').click();
}

test('stops a phone number and a swear word, shows both on the paper, and goes on once they are mended', async ({ page }) => {
  const sent: string[] = []; page.on('request', r => { if (r.method() !== 'GET' || /1234|5678/.test(decodeURIComponent(r.url()))) sent.push(r.url()); });
  const words = '창구가 씨1발 멀어요 010 1234 5678';
  await write(page, words, '파랑');
  await expect(marked(page)).toHaveText(['씨1발', '010 1234 5678']);
  await expect(alert(page)).toContainText('‘씨1발’ 부분이 욕으로 읽힐 수 있어요. 다른 말로 바꿔 주세요.');
  await expect(alert(page)).toContainText('‘010 1234 5678’ 부분이 전화번호처럼 보여요.');
  await expect(text(page)).toHaveValue(words); await expect(text(page)).toBeFocused();
  // the text box itself says that something is wrong and what
  await expect(text(page)).toHaveAttribute('aria-invalid', 'true'); await expect(text(page)).toHaveAccessibleDescription(/씨1발.*다른 말로 바꿔 주세요/);
  // the marks lie under the words they belong to: same box, same letters, same line breaks
  const same = (id: string) => page.locator(id).evaluate(e => { const s = getComputedStyle(e); return [s.left, s.top, s.width, s.height, s.fontSize, s.fontFamily, s.lineHeight, s.paddingTop, s.wordBreak, s.letterSpacing, e.scrollHeight]; });
  expect(await same('#line-marks')).toEqual(await same('#line-text'));

  // the first place is selected, so typing replaces it; the other one stays marked
  await page.keyboard.insertText('너무');
  await expect(text(page)).toHaveValue('창구가 너무 멀어요 010 1234 5678');
  await expect(marked(page)).toHaveText(['010 1234 5678']); await expect(alert(page)).not.toContainText('욕');
  await text(page).evaluate((t: HTMLTextAreaElement) => t.setSelectionRange(t.value.indexOf(' 010'), t.value.length)); await page.keyboard.press('Backspace');
  await expect(marked(page)).toHaveCount(0); await expect(alert(page)).toBeEmpty(); await expect(text(page)).toHaveAttribute('aria-invalid', 'false');
  await expect(page.locator('#say')).toHaveText('고쳤어요. 이제 벽으로 가져갈 수 있어요.');

  await button(page, '벽으로 가져가기').click(); await expect(page.locator('#say')).toContainText('종이가 필요한 자리예요');
  await button(page, '압정 꽂기').click();
  await expect(page.getByRole('list', { name: '내가 붙인 한 줄' }).getByRole('button')).toHaveAccessibleName('불편: 창구가 너무 멀어요');
  expect(sent).toEqual([]);
});

test('stops an e-mail address and a registration number, also after the desk was closed', async ({ page }) => {
  await write(page, '답은 abc @ naver.com 으로'); await expect(marked(page)).toHaveText(['abc @ naver.com']); await expect(alert(page)).toContainText('이메일 주소처럼');
  await text(page).fill('900101-1234567을 또 적어요'); await expect(marked(page)).toHaveText(['900101-1234567']); await expect(alert(page)).toContainText('주민등록번호처럼');
  await button(page, '접어 두기').click(); await button(page, '한 줄 남기기').click();
  await expect(text(page)).toHaveValue('900101-1234567을 또 적어요'); await expect(marked(page)).toHaveCount(0);
  await button(page, '벽으로 가져가기').click(); await expect(marked(page)).toHaveText(['900101-1234567']);
});

test('ordinary numbers and words go through, and nothing covers the marks above a phone keyboard', async ({ page, isMobile }) => {
  await write(page, '2월 7일 번호표 47번, 다시 발급은 5시 10분부터');
  await expect(page.locator('#say')).toContainText('종이가 필요한 자리예요');
  if (!isMobile) return;
  await button(page, '다시 쓰기').click(); await text(page).fill('존나 느려요 abc@naver.com 답장 주세요');
  await button(page, '벽으로 가져가기').click(); await page.setViewportSize({ width: 390, height: 480 });
  await expect(marked(page)).toHaveCount(2);
  const box = async (l: ReturnType<typeof marked>) => (await l.boundingBox())!, note = await box(alert(page));
  for (const m of await marked(page).all()) { const b = await box(m); expect(b.y).toBeGreaterThanOrEqual(0); expect(b.y + b.height).toBeLessThan(note.y); }
  expect(note.y + note.height).toBeLessThan((await box(button(page, '벽으로 가져가기'))).y + 1);
});
