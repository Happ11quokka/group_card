import { expect, test } from 'vitest';
import { newDraft, type Line, type LineForm } from '../../src/line';
import { along, layOut } from '../../src/share/picture';
import { abilities } from '../../src/share/share';

const AGENTS = {
  iphone: 'Mozilla/5.0 (iPhone; CPU iPhone OS 27_2 like Mac OS X) AppleWebKit/605.1.15 Version/27.2 Mobile/15E148 Safari/604.1',
  ipad: 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 Version/27.2 Safari/605.1.15',
  android: 'Mozilla/5.0 (Linux; Android 16; K) AppleWebKit/537.36 Chrome/150.0.0.0 Mobile Safari/537.36',
  kakaoAndroid: 'Mozilla/5.0 (Linux; Android 16; SM-S931N Build/X; wv) AppleWebKit/537.36 Version/4.0 Chrome/150.0.0.0 Mobile Safari/537.36 KAKAOTALK/26.1.0 (INAPP)',
  kakaoIphone: 'Mozilla/5.0 (iPhone; CPU iPhone OS 27_2 like Mac OS X) AppleWebKit/605.1.15 Mobile/15E148 KAKAOTALK/26.1.0 (INAPP)',
  windows: 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 Chrome/150.0.0.0 Safari/537.36',
};

test('every browser gets the ways that work there, and no button that does nothing', () => {
  const of = (agent: keyof typeof AGENTS, touch: boolean, canSend: boolean) => { const { send, save } = abilities(AGENTS[agent], touch, canSend); return `${send ? 'send ' : ''}${save ? 'save' : ''}`.trim(); };
  expect(of('windows', false, true)).toBe('save'); expect(of('android', true, true)).toBe('send save');
  expect(of('iphone', true, true)).toBe('send'); expect(of('iphone', true, false)).toBe('save'); expect(of('ipad', true, true)).toBe('send');
  expect(of('kakaoAndroid', true, false)).toBe(''); expect(of('kakaoIphone', true, true)).toBe('send'); expect(of('kakaoIphone', true, false)).toBe('');
});

test('wherever a line hangs, the thread in the picture to send leaves the seal and the stamp free', () => {
  for (const form of ['memo', 'postcard'] as LineForm[]) for (let x = 0.7; x < 8.6; x += 0.4) for (let y = 0.7; y < 15.6; y += 0.4) {
    const line: Line = { ...newDraft(), form, text: '한 줄', mind: '제안', id: 'a', spot: { panel: 'tiger', x, y, rot: 0 }, at: 1 }, { top, pin, end, bend, seal } = layOut(line), where = `${form} ${x.toFixed(1)} ${y.toFixed(1)}`;
    if (top) { expect(bend, where).toBeUndefined(); continue; }             // behind the paper
    expect(bend, where).toBeDefined(); expect(bend!.y, where).toBeGreaterThan(-300);
    for (let t = 0; t <= 1; t += 0.01) { const p = along(pin, bend!, end, t); expect(Math.max(Math.abs(p.x - seal.x), Math.abs(p.y - seal.y)), where).toBeGreaterThan(seal.half + 5); }
  }
});
