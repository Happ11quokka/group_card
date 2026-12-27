import { readFileSync } from 'node:fs';
import { expect, it } from 'vitest';

const read = (file: string) => readFileSync(new URL(`../../src/data/${file}`, import.meta.url), 'utf8').split('\n').filter(l => l && !l.startsWith('#')).map(l => l.split('|'));
const rows = read('samples.txt');
const texts = rows.map(r => r[2]);

it('has about 200 different lines of all three kinds, none longer than a note', () => {
  expect(new Set(texts).size).toBe(texts.length);
  expect(texts.length).toBeGreaterThanOrEqual(200);
  for (const kind of ['불', '제', '바']) expect(rows.filter(r => r[0] === kind).length).toBeGreaterThan(40);
  for (const t of texts) expect(t.length, t).toBeLessThanOrEqual(40);
});

it('answers in a few words as well', () => {
  const answers = read('answers.txt'); expect(answers.length).toBeGreaterThanOrEqual(10);
  for (const r of answers) { expect(r).toHaveLength(6); expect(r[3].length, r[3]).toBeLessThanOrEqual(40); }
});

it('names no real office, website, brand or person, and no contact data', () => {
  // a net for slips; the lines were also read one by one
  const real = /정부24|홈택스|위택스|복지로|국세청|관세청|경찰청|병무청|(?:행정|교육|외교|법무|국토|보건|고용|환경|기획)\S*부(?![모터탁])|공단|[가-힣]{2,}(?:시청|구청|군청|도청)|서울|부산|대구|인천|광주|대전|울산|세종|제주|카카오|네이버|구글|삼성|애플|아이폰|갤럭시|토스|쿠팡|엘지|[가-힣]{2,4} ?(?:씨|장관|시장|대통령)(?![가-힣])|\d{2,}-\d{3,}|@|www|\.com|\.kr/;
  for (const t of [...texts, ...read('scrolls.txt').map(r => r[2]), ...read('answers.txt').map(r => r[3])]) expect(t).not.toMatch(real);
});
