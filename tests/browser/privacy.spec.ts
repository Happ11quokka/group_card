// What /privacy/ says has to be what the server does.
import { randomUUID } from 'node:crypto';
import { KEPT_UNTIL, spoken } from '../../src/shared/season';
import { send, shown } from './lines';
import { expect, test } from './test';

/** Every column of every table, with the words on the page that tell of it. null: nothing of a visitor. A new column needs its words there. */
const KEPT: Record<string, Record<string, string | null>> = {
  lines: { id: '글의 번호', key_hash: '열쇠', device_hash: '기기 번호', text: '쓴 글', mind: '고른 종류', paper: '종이의 색', form: '모양', stickers: '스티커의 종류와 위치', reply_to: '이어 썼다면 그 글의 번호', status: '지금 상태', at: '쓴 시각', place: '병풍에서 글이 붙은 자리', reported: '신고로 가려졌는지' },
  metoos: { line_id: '나도요를 누른 글의 번호', device_hash: '기기 번호' }, reports: { line_id: '신고한 글의 번호', device_hash: '기기 번호', reason: '고른 이유', at: '신고한 시각' },
  schema_steps: { step: null, at: null }, settings: { name: null, value: null },
};

test.describe('with a server of its own', () => {
  test.use({ ownServer: { OPEN_UNTIL: '2027-02-08T00:00:00+09:00', CONTACT: 'maker@example.org', STORED_IN: '어느 나라의 어느 도시' } });
  test('names everything that is kept, and nothing is kept that it does not name', async ({ page, request, server }) => {
    const first = await shown(request, '번호표를 두 번 뽑아요'); await request.post('/api/admin/writing', { data: { on: true } });
    expect((await send(request, { text: '저도 그랬어요', mind: '불편', replyTo: first.id, stickers: [{ kind: 'tiger', x: 0.5, y: 0.5, size: 0.3, rot: 0 }] })).status()).toBe(201);
    for (const [method, path, data] of [['PUT', 'metoo', undefined], ['POST', 'report', { reason: '광고' }]] as const) expect((await request.fetch(`/api/lines/${first.id}/${path}`, { method, data, headers: { 'X-Device': randomUUID() } })).status()).toBe(200);
    const all: Record<string, object[]> = JSON.parse(await server.everything());
    for (const [table, rows] of Object.entries(all)) { expect(KEPT, `/privacy/ says nothing of the table ${table}`).toHaveProperty(table); for (const row of rows) expect(Object.keys(row).filter(c => !(c in KEPT[table])), `/privacy/ says nothing of these in ${table}`).toEqual([]); }
    await page.goto('/privacy/'); const kept = page.getByRole('region', { name: '무엇을 저장하나요?' }); for (const words of Object.values(KEPT).flatMap(t => Object.values(t))) if (words) await expect(kept).toContainText(words);
  });

  test('says how long, where, by whom, how to take a line back and how to ask', async ({ page }) => {
    await page.goto('/write/'); await page.getByRole('link', { name: '무엇을 저장하고 어떻게 지우나요?' }).click(); await expect(page).toHaveURL('/privacy/');
    await page.getByRole('link', { name: '바로 한 줄 쓰기' }).click(); await page.getByRole('link', { name: '개인정보 안내' }).click(); await expect(page).toHaveURL('/privacy/');
    const part = (name: string) => page.getByRole('region', { name });
    await expect(part('언제까지 두나요?')).toContainText('2027년 2월 7일까지 받아요'); await expect(part('언제까지 두나요?')).toContainText(spoken(KEPT_UNTIL));
    await expect(part('누구에게 맡기고, 어디에 저장하나요?')).toContainText(/Railway[^]*어느 나라의 어느 도시/);
    await expect(part('내 글은 어떻게 지우나요?')).toContainText('내가 쓴 한 줄'); for (const words of ['이름과 연락처', '사진', 'IP 주소']) await expect(part('무엇을 저장하지 않나요?')).toContainText(words);
    await expect(part('여기는 어떤 곳인가요?')).toContainText(/개인이 만든 작품[^]*민원을 접수하는 곳도 아니에요/);
    await expect(part('만든 사람에게 물어보려면?').getByRole('link', { name: 'maker@example.org' })).toHaveAttribute('href', 'mailto:maker@example.org');
  });
});

test('says so when it cannot ask the server', async ({ page }) => {
  await page.route('**/api/state', r => r.abort()); await page.goto('/privacy/'); await expect(page.getByText('지금 불러오지 못했어요.')).toHaveCount(2); await expect(page.getByRole('heading', { level: 2 })).toHaveCount(9);
});
