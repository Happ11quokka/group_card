import { expect, test, type Page } from './test';
import { colorGap, readPng, relief, shrink, type Box } from './pixels';

const TEXT = '등본 한 장이면 다 되는 새해가 오면 좋겠어요';

const button = (page: Page, name: string | RegExp) => page.getByRole('button', { name });
const text = (page: Page) => page.getByRole('textbox', { name: '한 줄 쓰기' });
/** the visitor's own lines, as listed for screen readers */
const mine = (page: Page) => page.getByRole('list', { name: '내가 붙인 한 줄' }).getByRole('button');
const live = (page: Page) => page.locator('#say');

async function open(page: Page) {
  await page.goto('/demo/');
  await expect(button(page, '한 줄 남기기')).toBeVisible();
}
async function write(page: Page, paper = '노랑', words = TEXT) {
  await button(page, '한 줄 남기기').click();
  await button(page, /^제안/).click();
  await expect(button(page, '제안 도장. 바꾸기')).toBeVisible();
  await button(page, paper).click();
  await text(page).fill(words);
}
/** Pins the paper and stays in front of it: any movement ends the scene that follows (reveal.spec.ts). */
async function pin(page: Page) {
  await button(page, '여기에 붙이기').click();
  await expect(page.getByText(/^붙였어요\./).first()).toBeVisible();
  await page.getByRole('group', { name: /종이 벽/ }).dispatchEvent('wheel', { deltaY: 0, bubbles: true, cancelable: true });
  await expect(button(page, '한 줄 남기기')).toBeVisible();
}
/** Centre of the first own line in panel units, from its place in the text layer. */
async function spot(page: Page) {
  const p = (await page.getByRole('img', { name: /까치.*호랑이/ }).boundingBox())!, b = (await mine(page).first().boundingBox())!;
  return { x: (b.x + b.width / 2 - p.x) / p.width * 9, y: 16 - (b.y + b.height / 2 - p.y) / p.height * 16 };
}
async function rest(page: Page) {
  let last = await page.screenshot({ scale: 'css' });
  for (let i = 0; i < 40; i++) { const next = await page.screenshot({ scale: 'css' }); if (next.equals(last)) return readPng(next); last = next; }
  throw new Error('The wall never came to rest');
}
async function drag(page: Page, isMobile: boolean, from: { x: number; y: number }, to: { x: number; y: number }, during = async () => {}) {
  const at = (t: number) => ({ x: from.x + (to.x - from.x) * t, y: from.y + (to.y - from.y) * t });
  if (isMobile) {
    const cdp = await page.context().newCDPSession(page);
    await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [from] });
    for (let i = 1; i <= 12; i++) await cdp.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: [at(i / 12)] });
    await page.waitForTimeout(300); await during();
    await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
  } else {
    await page.mouse.move(from.x, from.y); await page.mouse.down(); await page.mouse.move(to.x, to.y, { steps: 12 });
    await page.waitForTimeout(300); await during(); await page.mouse.up();
  }
}
/** Where the paper floats while it is in the hand: the camera keeps the recommended place near the middle. */
async function paperInHand(page: Page) {
  await expect(live(page)).toContainText('종이가 필요한 자리예요');
  await rest(page);
  return page.evaluate(() => { const bar = document.querySelector('.carry')!.getBoundingClientRect(); return { x: innerWidth / 2, y: bar.top / 2 + 10 }; });
}

test('one line goes up without a name or a login and is still there after a reload', async ({ page }) => {
  await open(page);
  await button(page, '한 줄 남기기').click();
  // the only thing to fill in is the line itself
  await expect(page.locator(':is(input, select, textarea):visible')).toHaveCount(1);
  await expect(page.getByText('40자 남았어요').first()).toBeVisible();
  await button(page, /^제안/).click();
  await button(page, '하양').click();
  await text(page).fill(TEXT);
  await expect(page.getByText('15자 남았어요').first()).toBeVisible();
  await expect(button(page, '제안 도장. 바꾸기')).toBeVisible();
  await button(page, '붙일 자리 보기').click();
  await paperInHand(page); await pin(page);
  await expect(mine(page)).toHaveAccessibleName(`제안: ${TEXT}`);
  const there = await spot(page), before = await rest(page), place = (await mine(page).boundingBox())!;

  await page.reload();
  await expect(mine(page)).toHaveAccessibleName(`제안: ${TEXT}`);
  const again = await spot(page);
  expect(again.x).toBeCloseTo(there.x, 2); expect(again.y).toBeCloseTo(there.y, 2);
  // it is also drawn there, looking the same
  await button(page, '내 한 줄').click(); await button(page, '제자리로').click();
  const after = await rest(page), now = (await mine(page).boundingBox())!;
  expect(colorGap(shrink(before, place, 24, 24), shrink(after, now, 24, 24))).toBeLessThan(0.05);
});

test('the paper on the desk looks like the paper on the wall', async ({ page }) => {
  await open(page); await write(page, '파랑'); await button(page, '붙일 자리 보기').focus(); await page.waitForTimeout(500);
  const desk = await rest(page), a = (await page.locator('#own-paper').boundingBox())!;
  await button(page, '붙일 자리 보기').click(); await paperInHand(page); await pin(page);
  // close enough that the wall shows papers in their own colour
  await button(page, '확대').click();
  const wall = await rest(page), b = (await mine(page).boundingBox())!;
  const inner = (r: Box) => ({ x: r.x + r.width * 0.12, y: r.y + r.height * 0.18, width: r.width * 0.76, height: r.height * 0.5 });
  expect(colorGap(shrink(desk, inner(a), 12, 8), shrink(wall, inner(b), 12, 8))).toBeLessThan(0.13);
});

test('a paper dropped where it does not belong moves to the closest fitting place', async ({ page, isMobile }) => {
  await open(page); await write(page, '검정');
  await button(page, '붙일 자리 보기').click();
  const from = await paperInHand(page);
  // over to the side, onto whatever is there, until the wall says that it did not fit
  const goals = [[0.86, 0.3], [0.14, 0.3], [0.5, 0.2], [0.86, 0.6]], { width, height } = page.viewportSize()!;
  let told = '';
  let at = { x: from.x, y: from.y };
  for (const [x, y] of goals) {
    await drag(page, isMobile, at, { x: x * width, y: y * height });
    told = (await live(page).textContent())!; if (told.includes('가까운 자리로 옮겼어요')) break;
    at = { x: x * width, y: y * height };
  }
  expect(told).toContain('검은 종이가 어울리는 가까운 자리로 옮겼어요');
  await rest(page); await pin(page);
  // the paper really lies on dark parts of the painting
  const s = await spot(page);
  const dark = await page.evaluate(async ({ x, y }) => {
    const i = new Image(); i.src = '/art/panel-tiger.webp'; await i.decode();
    const c = document.createElement('canvas'); c.width = 90; c.height = 160; const g = c.getContext('2d')!; g.drawImage(i, 0, 0, 90, 160);
    const d = g.getImageData(Math.round(x * 10 - 5.6), Math.round((16 - y) * 10 - 5.6), 11, 11).data; let n = 0;
    for (let k = 0; k < d.length; k += 4) if (d[k] + d[k + 1] + d[k + 2] < 240) n++;
    return n / (d.length / 4);
  }, s);
  expect(dark).toBeGreaterThan(0.35);
});

/** The panel a stored line belongs to, as the page itself keeps it. */
const stored = (page: Page) => page.evaluate(() => JSON.parse(localStorage.getItem('saehae-hanjul:lines')!).lines.map((l: { spot: object }) => l.spot));

test('the writer chooses the panel, and the line stays on it in every arrangement', async ({ page }) => {
  await open(page); await expect(page.locator('#app[data-panels=ready]')).toBeAttached();
  await write(page, '빨강'); await button(page, '붙일 자리 보기').click(); await paperInHand(page);
  const choice = page.getByRole('group', { name: '어느 그림에 붙일까요' }).getByRole('button');
  await expect(choice).toHaveCount(6);
  await expect(choice.and(page.locator('[aria-pressed=true]'))).toHaveAccessibleName('까치와 호랑이');     // where one stood
  await button(page, '복주머니').click();
  await expect(live(page)).toContainText('복주머니 그림에도 빨간 종이가 필요해요'); await rest(page);
  await pin(page);
  const [spot] = await stored(page); expect(spot.panel).toBe('pouch');
  const pouch = page.getByRole('img', { name: /복주머니와/ });
  const place = async () => {
    const p = (await pouch.boundingBox())!, b = (await mine(page).boundingBox())!;
    return { x: (b.x + b.width / 2 - p.x) / p.width * 9, y: 16 - (b.y + b.height / 2 - p.y) / p.height * 16 };
  };
  const at = await place(); expect(at.x).toBeCloseTo(spot.x, 1); expect(at.y).toBeCloseTo(spot.y, 1);
  // turning the device hangs the panels in another order; the line stays with its picture
  const { width, height } = page.viewportSize()!; await page.setViewportSize({ width: height, height: width }); await rest(page);
  const turned = await place(); expect(turned.x).toBeCloseTo(spot.x, 1); expect(turned.y).toBeCloseTo(spot.y, 1);
  await page.reload(); await button(page, '내 한 줄').click();
  await expect(pouch).toBeAttached(); await rest(page); const again = await place();
  expect(again.x).toBeCloseTo(spot.x, 1); expect(again.y).toBeCloseTo(spot.y, 1);
});

test('starts with the panel one is looking at, and changes it with the keyboard', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await open(page); await expect(page.locator('#app[data-panels=ready]')).toBeAttached();
  await button(page, '그림 보기').click(); await button(page, /^다음 그림, 붉은 양/).click();
  await write(page, '하양'); await button(page, '붙일 자리 보기').click();
  await expect(live(page)).toContainText('붉은 양 그림');
  await page.keyboard.press('PageDown'); await expect(live(page)).toContainText('복주머니 그림에도');
  await page.keyboard.press('PageUp'); await expect(live(page)).toContainText('붉은 양 그림에도');
  await pin(page); expect((await stored(page))[0].panel).toBe('sheep');
});

test('a paper can be dragged across the border to the next panel', async ({ page, isMobile }) => {
  await open(page); await expect(page.locator('#app[data-panels=ready]')).toBeAttached();
  await write(page, '노랑'); await button(page, '붙일 자리 보기').click(); const from = await paperInHand(page);
  // held at the right edge, the wall moves along until the next panel is there
  await drag(page, isMobile, from, { x: page.viewportSize()!.width - 6, y: from.y }, async () => {
    await expect(page.getByText('붉은 양 그림으로 넘어왔어요.')).toBeVisible();
  });
  await rest(page); await pin(page);
  expect((await stored(page))[0].panel).toBe('sheep');
});

test('the pin goes in visibly', async ({ page }) => {
  await open(page); await write(page, '하양'); await button(page, '붙일 자리 보기').click(); await paperInHand(page);
  const before = await rest(page); await pin(page);
  const after = await rest(page), b = (await mine(page).boundingBox())!;
  // brass at the top edge where there was only paper, and the papers around it have come to rest again
  const head = { x: b.x + b.width * 0.42, y: b.y + b.height * 0.02, width: b.width * 0.16, height: b.height * 0.13 };
  expect(relief(after, head)).toBeGreaterThan(relief(before, head) * 1.5);
});

test('an own line can be taken off, put back and stays off', async ({ page }) => {
  await open(page); await write(page); await button(page, '붙일 자리 보기').click(); await paperInHand(page); await pin(page);
  await button(page, '내 한 줄').click(); await button(page, '떼어 내기').click();
  await expect(mine(page)).toHaveCount(0);
  await button(page, '다시 붙이기').click();
  await expect(mine(page)).toHaveCount(1);
  // and by touching the paper on the wall itself
  await rest(page); const b = (await mine(page).boundingBox())!;
  await page.mouse.click(b.x + b.width / 2, b.y + b.height / 2);
  await button(page, '떼어 내기').click(); await button(page, '닫기').click();
  await page.reload(); await expect(button(page, '한 줄 남기기')).toBeVisible();
  await expect(mine(page)).toHaveCount(0);
});

test('stops a line without mood, without words or with too many letters, and keeps what was written', async ({ page }) => {
  await open(page); await button(page, '한 줄 남기기').click();
  const alert = page.getByRole('alert');
  await button(page, '붙일 자리 보기').click(); await expect(alert).toHaveText('종이에 한 줄을 적어 주세요.');
  await text(page).fill('가'.repeat(43));
  await expect(page.getByText('3자 넘었어요').first()).toBeVisible();
  await button(page, '붙일 자리 보기').click(); await expect(alert).toContainText('3자만 줄여 주세요');
  await expect(text(page)).toHaveValue('가'.repeat(43));
  // the mood is asked for last; once it is there one goes on to where one was going
  await text(page).fill(TEXT); await button(page, '붙일 자리 보기').click(); await expect(alert).toHaveText('불편, 제안, 바람 가운데 이 글에 맞는 도장을 하나 골라 주세요.');
  await expect(button(page, /^불편/)).toBeFocused(); await button(page, /^바람/).click(); await paperInHand(page);
  await button(page, '다시 쓰기').click(); await expect(button(page, '바람 도장. 바꾸기')).toBeVisible(); await expect(text(page)).toHaveValue(TEXT);
  await button(page, '닫기').click();
  await button(page, '한 줄 남기기').click(); await expect(text(page)).toHaveValue(TEXT);
  await button(page, '붙일 자리 보기').click(); await paperInHand(page);
  await button(page, '다시 쓰기').click(); await expect(text(page)).toHaveValue(TEXT);
});

test('works from beginning to end with the keyboard alone and says what happens', async ({ page }) => {
  await open(page);
  const to = async (name: string | RegExp) => {
    for (let i = 0; i < 20; i++) {
      if (await page.evaluate(([n, re]) => {
        const a = document.activeElement as HTMLElement, own = a?.getAttribute('aria-label') ?? a?.textContent ?? '';
        return re ? new RegExp(n).test(own.trim()) : own.trim() === n;
      }, [name instanceof RegExp ? name.source : name, name instanceof RegExp] as const)) return;
      await page.keyboard.press('Tab');
    }
    throw new Error(`Tab never reached ${name}`);
  };
  await to('한 줄 남기기'); await page.keyboard.press('Enter');
  await to(/^바람/); await page.keyboard.press('Enter');
  await expect(live(page)).toContainText('바람 도장을 찍었어요');
  await to('하양'); await page.keyboard.press('Space');
  await expect(live(page)).toContainText('하얀 종이로 바꿨어요');
  await to('한 줄 쓰기'); await page.keyboard.type('기다림이 짧은 새해'); await page.keyboard.press('Enter');
  await to('붙일 자리 보기'); await page.keyboard.press('Enter');
  await expect(live(page)).toContainText('하얀 종이가 필요한 자리예요'); await expect(live(page)).toContainText('옆이에요');
  await rest(page);
  await page.keyboard.press('ArrowDown');
  await expect(live(page)).toContainText('이 자리에 잘 어울려요'); await rest(page);
  await to('여기에 붙이기'); await page.keyboard.press('Enter');
  await expect(live(page)).toContainText('붙였어요'); await expect(live(page)).toContainText('바람: 기다림이 짧은 새해');
  // the first one ends the waiting, the second one closes the words under the picture
  await page.keyboard.press('Escape'); await expect(live(page)).toContainText('한 조각이 됐어요');
  await page.keyboard.press('Escape'); await expect(button(page, '한 줄 남기기')).toBeVisible();
  await expect(mine(page)).toHaveCount(1);
  // the line itself can be reached and removed with the keyboard as well
  await mine(page).focus(); await page.keyboard.press('Enter');
  await to('떼어 내기'); await page.keyboard.press('Enter');
  await expect(live(page)).toContainText('떼어 냈어요'); await expect(mine(page)).toHaveCount(0);
});

test('works with reduced motion', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await open(page); await write(page, '빨강'); await button(page, '붙일 자리 보기').click(); await paperInHand(page); await pin(page);
  await expect(mine(page)).toHaveCount(1);
});

test('sends nothing anywhere while writing and pinning', async ({ page, baseURL }) => {
  await open(page); await rest(page);
  const sent: string[] = [];
  page.on('request', r => { if (r.method() !== 'GET' || !r.url().startsWith(baseURL!) || decodeURIComponent(r.url()).includes('등본') || r.url().includes('?')) sent.push(`${r.method()} ${r.url()}`); });
  page.on('websocket', w => sent.push(w.url()));
  await write(page); await button(page, '붙일 자리 보기').click(); await paperInHand(page); await pin(page);
  await page.waitForTimeout(500);
  expect(sent.filter(s => !/^GET (data|blob):/.test(s))).toEqual([]);
  expect(await page.evaluate(() => document.cookie)).toBe('');
});

test('whoever starts to write while the seal is still coming down is not interrupted', async ({ page }) => {
  await open(page); await button(page, '한 줄 남기기').click(); await button(page, /^제안/).press('Enter');
  const text = page.getByRole('textbox', { name: '한 줄 쓰기' }); await text.focus(); await page.keyboard.type('줄 서지 않는'); await expect(button(page, '노랑')).toBeVisible();     // the seal is done, the papers are out
  await page.keyboard.type(' 새해'); await expect(text).toBeFocused(); await expect(text).toHaveValue('줄 서지 않는 새해');
});

test('says so when the browser does not keep anything', async ({ page }) => {
  await page.addInitScript(() => { Storage.prototype.setItem = () => { throw new DOMException('full', 'QuotaExceededError'); }; });
  await open(page); await write(page); await button(page, '붙일 자리 보기').click(); await paperInHand(page);
  await button(page, '여기에 붙이기').click(); await expect(page.locator('#reveal-words')).toContainText('지금만 보여요');
  await button(page, '건너뛰기').click(); await expect(page.locator('#reveal-words')).toContainText('지금만 보여요');
  await expect(mine(page)).toHaveCount(1);
});

test('a paper that is put back up although the browser keeps nothing any more says so', async ({ page }) => {
  await open(page); await write(page); await button(page, '붙일 자리 보기').click(); await paperInHand(page); await pin(page);
  await button(page, '내 한 줄').click(); await button(page, '떼어 내기').click();
  await page.evaluate(() => { Storage.prototype.setItem = () => { throw new DOMException('full', 'QuotaExceededError'); }; });
  await button(page, '다시 붙이기').click(); await expect(page.locator('.card')).toContainText('제자리에 다시 붙였어요. 이 브라우저는 저장을 막아 두어서 지금만 보여요.');
  await expect(button(page, '다시 붙이기')).toBeHidden(); await button(page, '닫기').click(); await expect(mine(page)).toHaveCount(1);
});

test('a long text loses nothing when the paper becomes smaller and one goes on writing', async ({ page }) => {
  const LONG = '가나다라마바사아자차'.repeat(11); await open(page); await button(page, '한 줄 남기기').click(); await button(page, /^바람/).click(); await button(page, /^엽서/).click();
  await text(page).fill(LONG); await button(page, /^메모지/).click(); await expect(page.getByText('70자 넘었어요').first()).toBeVisible();
  await text(page).press('End'); await text(page).press('Backspace'); await expect(page.getByText('69자 넘었어요').first()).toBeVisible(); await expect(text(page)).toHaveValue(LONG.slice(0, -1));
  // the same on a roll
  await button(page, /종이$/).click(); await button(page, /^두루마리, 60자까지/).click(); await button(page, /^물/).click(); const roll = page.getByRole('textbox', { name: '이어 쓰기' });
  await expect(roll).toHaveValue(LONG.slice(0, -1)); await roll.press('End'); await roll.press('Backspace'); await expect(roll).toHaveValue(LONG.slice(0, -2)); await expect(page.getByText('48자 넘었어요')).toBeVisible();
});
