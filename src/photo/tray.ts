// The drawer in which a photo is chosen, cut out and changed back. The same drawer serves the photo as a sticker
// of its own and as a piece on a memo or postcard; the desk puts it where it is needed.
import './photo.css';
import { el } from '../compose/scene';
import type { Draft } from '../line';
import { PHOTO_KIND } from '../pieces';
import { Trouble, type Photos, type Shot } from './photos';

const NOTE = '얼굴이나 개인정보가 없는 사진을 써 주세요. 사진은 기기 밖으로 나가지 않아요.';
const HTML = `
  <p class="photo-note"></p>
  <p class="photo-state" id="photo-state" role="status"></p>
  <div class="photo-bar" aria-hidden="true"><i></i></div>
  <div class="choice photo-ways" role="group" aria-label="사진 모양">
    <button type="button" data-way="cut" aria-pressed="false">배경 지우기</button><button type="button" data-way="whole" aria-pressed="false">원본 그대로</button>
  </div>
  <div class="photo-row">
    <label class="photo-choose"><input type="file" accept="image/*" id="photo-file" class="visually-hidden"><span></span></label>
  </div>`;

type Way = 'cut' | 'whole';
interface Kept extends Shot { way: Way; state: 'cutting' | 'done' | 'none' | 'failed'; since: number }
interface Hooks {
  /** a new photo is there */
  place(key: string): void;
  /** the photo looks different now; `from` are the keys it may have had */
  swap(from: string[], to: string): void;
  say(text: string): void;
}
/** After so long it is worth saying that nobody has to wait. */
const LONG = 7000;

export class PhotoTray {
  readonly box = document.createElement('div');
  private shots: Kept[] = []; private now?: Kept; private trouble = ''; private clock = 0; private opening = 0; private awake = false;

  constructor(private photos: Photos, private hooks: Hooks, note = NOTE) {
    this.box.className = 'photo-tray'; this.box.innerHTML = HTML; el(this.box, '.photo-note').textContent = note;
    const file = el<HTMLInputElement>(this.box, '#photo-file');
    file.addEventListener('click', () => photos.prepare());           // loads while the visitor looks through the album
    file.addEventListener('change', () => { const f = file.files?.[0]; file.value = ''; if (f) void this.take(f); });
    this.box.querySelectorAll<HTMLElement>('[data-way]').forEach(b => b.onclick = () => this.go(b.dataset.way as Way));
    photos.onLoaded = () => this.show(); this.show();
  }

  /** Shows the photo this draft is about: the one of the sticker, or the piece that was touched last. */
  use(draft: Draft, picked?: string) {
    const keys = [picked?.startsWith(PHOTO_KIND) ? picked.slice(PHOTO_KIND.length) : '', draft.form === 'photo' ? draft.photo : '', ...draft.stickers.map(s => s.kind.slice(PHOTO_KIND.length)).reverse()];
    const next = keys.map(k => k && this.shots.find(s => this.keys(s).includes(k))).find(Boolean) || undefined;
    if (next !== this.now) { this.now = next; this.trouble = ''; this.show(); }
  }

  /** Everything is forgotten that is not on this paper; what has become ready meanwhile goes onto it. */
  begin(draft: Draft) {
    this.awake = true;
    const there = new Set([draft.photo, ...draft.stickers.map(s => s.kind.slice(PHOTO_KIND.length))]);
    this.shots = this.shots.filter(s => this.keys(s).some(k => there.has(k))); this.trouble = ''; this.now = undefined;
    this.shots.forEach(s => this.apply(s)); this.use(draft); this.show();
  }

  /** The paper leaves the desk: from now on it stays as it is, even if a cut-out becomes ready. */
  end() { this.awake = false; }

  private keys(s: Kept) { const id = s.whole.replace(/whole$/, ''); return [s.whole, `${id}cut`]; }
  private apply(s: Kept) { if (this.awake) this.hooks.swap(this.keys(s), s.way === 'cut' && s.cut ? s.cut : s.whole); }

  private async take(file: Blob) {
    const turn = ++this.opening; this.trouble = ''; this.box.classList.add('opening'); this.show('사진을 여는 중이에요.');
    try {
      const shot = await this.photos.open(file); if (turn !== this.opening || !this.awake) return;
      const kept: Kept = Object.assign(shot, { way: 'cut' as const, state: 'cutting' as const, since: 0 });
      this.shots.push(kept); this.now = kept; this.hooks.place(kept.whole);
      this.hooks.say('사진을 종이에 올렸어요. 배경을 지우는 동안 글을 쓰거나 원본 그대로 붙여도 돼요.');
      void this.cut(kept);
    } catch (e) {
      if (turn !== this.opening) return;
      this.trouble = e instanceof Trouble ? e.message : '사진을 열지 못했어요. 다른 사진을 골라 주세요.';
    } finally { if (turn === this.opening) { this.box.classList.remove('opening'); this.show(); } }
  }

  private async cut(s: Kept) {
    s.state = 'cutting'; s.since = performance.now(); this.show(); clearTimeout(this.clock); this.clock = window.setTimeout(() => this.show(), LONG + 50);
    try { s.state = await this.photos.cut(s) ? 'done' : 'none'; } catch (e) { console.warn('photo', e); s.state = 'failed'; }
    if (s.state === 'done') this.apply(s);
    if (s === this.now) { this.show(); this.hooks.say(this.words(s)); }
  }

  private go(way: Way) {
    const s = this.now; if (!s) return; s.way = way;
    if (way === 'cut' && !s.cut && s.state !== 'cutting') { void this.cut(s); return; }
    this.apply(s); this.show(); this.hooks.say(this.words(s));
  }

  private words(s: Kept): string {
    if (s.way === 'whole') return '원본 그대로 붙여요.';
    if (s.state === 'done') return s.doubt ? '배경이 깔끔하게 지워지지 않은 것 같아요. 원본 그대로 붙여도 좋아요.' : '배경을 지웠어요.';
    if (s.state === 'none') return '무엇을 남길지 찾지 못했어요. 원본 그대로 붙여 두었어요.';
    if (s.state === 'failed') return '배경을 지우지 못했어요. 원본 그대로 붙여 두었어요.';
    if (performance.now() - s.since > LONG) return '조금 더 걸려요. 기다리지 않고 원본으로 붙여도 돼요.';
    return this.photos.loaded < 1 ? '배경 지우는 도구를 받고 있어요.' : '배경을 지우고 있어요.';
  }

  private show(state = this.trouble || (this.now ? this.words(this.now) : '')) {
    const s = this.now, busy = s?.state === 'cutting' && s.way === 'cut', line = el(this.box, '#photo-state'), { loaded } = this.photos;
    if (line.textContent !== state) line.textContent = state;
    line.classList.toggle('bad', !!this.trouble); this.box.classList.toggle('empty', !s); this.box.classList.toggle('busy', busy);
    // the file is one part of the wait, thinking the other
    el(this.box, '.photo-bar i').style.width = `${busy ? (loaded < 1 ? loaded * 45 : 92) : 0}%`;
    this.box.querySelectorAll<HTMLElement>('[data-way]').forEach(b => b.setAttribute('aria-pressed', String(b.dataset.way === s?.way)));
    el(this.box, '.photo-choose span').textContent = s ? '다른 사진' : '사진 고르기';
  }
}
