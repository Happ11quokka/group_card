import { readFileSync } from 'node:fs';
import { PNG } from 'pngjs';
import { describe, expect, it } from 'vitest';
import { ANSWERS, LINES, SEATS } from '../../src/data/answers';
import { PANELS } from '../../src/data/panels';
import { KNOWN, SAMPLES, TAGS } from '../../src/data/samples';
import { asScroll } from '../../src/data/scrolls';
import { refuse } from '../../src/gate';
import { layoutPanel, paintingFromPixels } from '../../src/layout';
import { lineFrom } from '../../src/finish';
import { newDraft } from '../../src/line';
import { inspect } from '../../src/safety';
import { openTopic, suggest, topicList, topicsIn } from '../../src/topics';
import { FEW, hanging, Sway, tiePlace, whole } from '../../src/wall/ties';
import { findRooms, isCovered, shareLines } from '../../src/wall/writing';

const topics = (text: string) => topicList(text, KNOWN);

describe('which threads run from end to end', () => {
  const others = (n: number) => Array.from({ length: n }, (_, i) => ({ matters: false, away: 10 - i }));
  it('is all of them while there are few', () => expect(whole(others(FEW), 1)).toEqual(Array(FEW).fill(true)));
  it('is only what matters and what is nearest once there are many', () => {
    const all = [{ matters: true, away: 50 }, ...others(8), { matters: true, away: 0 }], seen = whole(all, 20); expect(seen.filter(Boolean)).toHaveLength(FEW + 2); expect(seen[0] && seen[9]).toBe(true); expect(seen.slice(1, 9)).toEqual([...Array(8 - FEW).fill(false), ...Array(FEW).fill(true)]);
    expect(whole(all, 3.5).slice(1, 9)).toEqual([...Array(7).fill(false), true]);          // none that only passes by
  });
});

describe('free topics', () => {
  it('finds what is written behind a #', () => {
    expect(topics('자리가 없어요 #주차')).toEqual(['주차']); expect(topics('#주차 #이사철에 #PC방')).toEqual(['주차', '이사철에', 'PC방']);
    expect(topics('#주차#이사')).toEqual(['주차', '이사']); expect(topics('#주차! 정말 #주차?')).toEqual(['주차']); expect(topics('#pc #PC')).toEqual(['pc']);
    for (const none of ['주차', '# 주차', '#', '번호표 #47', '##', '#!']) expect(topics(none), none).toEqual([]);
  });
  it('does not take a particle for a part of a known topic, and leaves unknown words whole', () => {
    expect(topicsIn('올해는 #주차가 쉽길', KNOWN)).toEqual([{ topic: '주차', from: 4, to: 7 }]);
    expect(topics('#키오스크에서 #이사까지')).toEqual(['키오스크', '이사']); expect(topics('#꽃가루가')).toEqual(['꽃가루가']);
  });
  it('offers topics while one is being typed, also in the middle of a syllable', () => {
    expect(openTopic('안녕 #주')).toBe('주'); expect(openTopic('안녕 #')).toBe(''); expect(openTopic('안녕 #주차 ')).toBeUndefined(); expect(openTopic('안녕')).toBeUndefined();
    for (const typed of ['ㅈ', '주', '줓', '주ㅊ']) expect(suggest(typed, '', TAGS), typed).toContain('주차');
    expect(suggest('주차', '', TAGS)).not.toContain('주차'); expect(suggest('', '챗봇이 또 못 알아들어요 #', TAGS)[0]).toBe('챗봇'); expect(suggest('힣', '', TAGS)).toEqual([]);
  });
  it('has to pass the same check as the words', () => {
    const say = (text: string) => refuse({ ...newDraft(), mind: '불편', text });
    expect(say('자리가 없어요 #주차')).toBeUndefined();
    for (const bad of ['#씨발', '참 #ㅅㅂ', '#시발', '#시#발', '#010_1234_5678', '연락은 #01012345678']) expect(say(bad)?.marks?.length, bad).toBeGreaterThan(0);
    for (const t of TAGS) expect(inspect(`#${t}`), t).toEqual([]);
  });
  it('goes up with the line', () => { expect(lineFrom({ ...newDraft(), mind: '제안', text: ' 자리를 보여 주세요  #주차 ' }, { panel: 'tiger', x: 1, y: 1, rot: 0 }, 1)).toMatchObject({ text: '자리를 보여 주세요 #주차', topics: ['주차'] }); });
  it('is shared by at least three examples each', () => { for (const t of TAGS) expect(SAMPLES.filter(s => s.topic === t).length, t).toBeGreaterThanOrEqual(3); expect(TAGS.length).toBeGreaterThan(15); });
});

describe('ready-made answers', () => {
  const hung = PANELS.map(p => {
    const png = PNG.sync.read(readFileSync(new URL(`../../src/data/panel-${p.key}-grid.png`, import.meta.url))), sheets = layoutPanel(paintingFromPixels(png.data, png.width, png.height), p.seed);
    const shapes = LINES.map(l => [{ w: Math.min(6, l.text.length * 0.5), h: 1.1 * Math.ceil(l.text.length / 12) }]);
    return { key: p.key, sheets, written: shareLines(sheets, findRooms(sheets), shapes, p.seed, SEATS.map(s => s.panel === p.key ? s : undefined), SAMPLES.length) };
  });
  it('hang where they should, in readable letters, and nowhere else', () => {
    SEATS.forEach((seat, i) => {
      const h = hung.find(h => h.key === seat.panel)!, w = h.written.find(w => w.seat === i)!, s = h.sheets[w.sheet];
      expect(w.line).toBe(seat.line); expect(w.size).toBeGreaterThan(0.09); expect(Math.hypot(s.x - seat.x, s.y - seat.y), LINES[seat.line].text).toBeLessThan(1.6);
    });
    for (let line = SAMPLES.length; line < LINES.length; line++) expect(hung.flatMap(h => h.written).filter(w => w.line === line), LINES[line].text).toHaveLength(1);
    expect(new Set(ANSWERS.flatMap(a => [SEATS[a.from].panel, SEATS[a.to].panel])).size).toBe(6);
    expect(ANSWERS.filter(a => SEATS[a.from].panel !== SEATS[a.to].panel).length).toBeGreaterThanOrEqual(3);
  });
  it('are sewn on where the thread can be seen', () => {
    let hidden = 0, all = 0;
    for (const { sheets, written } of hung) for (const w of written) {
      const s = sheets[w.sheet], t = tiePlace(sheets, { ...w, words: { w: w.room.w * 0.9, h: w.room.h * 0.8 } }), dx = t.x - s.x, dy = t.y - s.y, c = Math.cos(s.rot), q = Math.sin(s.rot), x = dx * c + dy * q, y = dy * c - dx * q;
      expect(Math.abs(x)).toBeLessThan(s.w / 2); expect(Math.abs(y)).toBeLessThan(s.h / 2); all++; if (isCovered(sheets, w.sheet, x, y)) hidden++;
    }
    expect(hidden / all).toBeLessThan(0.01);
  });
});

describe('threads', () => {
  it('hang down, more when longer, and bow aside between papers above each other', () => {
    expect(hanging(2, 0, 0.5).sag).toBeGreaterThan(0.1); expect(hanging(9, 0, 0.5).sag).toBeGreaterThan(hanging(2, 0, 0.5).sag); expect(hanging(40, 0, 1).sag).toBeLessThan(3);
    expect(hanging(5, 0, 0.5).bow).toBeCloseTo(0); expect(Math.abs(hanging(0, 5, 0.5).bow)).toBeGreaterThan(0.2); expect(Number.isFinite(hanging(0, 0, 0.5).sag)).toBe(true);
  });
  it('swing when pulled and come to rest, whatever the frame rate', () => {
    const run = (dt: number) => { const s = new Sway(); s.push(3); let t = 0, most = 0; while (s.step(dt) && t < 9) { t += dt; most = Math.max(most, Math.abs(s.at)); } return { t, most }; };
    const a = run(1 / 60), b = run(1 / 20); expect(a.most).toBeGreaterThan(0.1); expect(a.t).toBeLessThan(3); expect(b.t).toBeLessThan(3); expect(b.most).toBeCloseTo(a.most, 1);
  });
  it('stay on the wall: a line that goes to a roll is not tied', () => { expect(asScroll({ ...newDraft(), text: '이어요', replyTo: 'x' }).replyTo).toBeUndefined(); });
});
