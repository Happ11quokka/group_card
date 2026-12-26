// Music and the small noises of paper, pin and stamp. One switch for all of it, off until the visitor turns it on:
// a page opened on a bus or in an office stays silent whatever one does on it. The choice is kept for the next visit.
// Nothing is loaded before that. A browser only lets a page sound after a touch or a key, so on a later visit the music
// comes in with the first one.

/** pin = goes through the paper into the wall, paper = laid on or taken off the wall, stamp = a wooden seal comes down */
export type Effect = 'pin' | 'paper' | 'stamp';
/** how loud each is beside the others; the files themselves are levelled in assets-src/pack-sound.py */
const LEVEL: Record<Effect | 'music' | 'roll', number> = { pin: 0.8, paper: 0.55, stamp: 0.8, roll: 0.5, music: 0.5 };
/**
 * Endless pieces, in seconds. What is inside a file repeats itself exactly after `length` and is longer than that at both
 * ends. So it does not matter that every browser cuts an mp3 a little differently: any `length` out of the middle joins itself.
 */
export const LOOPS = { music: { from: 1, length: 70.25 }, roll: { from: 0.3, length: 4.25 } };
const KEY = 'saehae-hanjul:sound';

const kept = () => { try { return localStorage.getItem(KEY) === 'on'; } catch { return false; } };

export class Sound {
  private wanted = kept(); private ctx?: AudioContext; private files = new Map<string, Promise<AudioBuffer | undefined>>();
  private music?: GainNode; private rolling?: { gain: GainNode; tone: BiquadFilterNode }; private still = 0;

  constructor(private button: HTMLButtonElement) {
    button.hidden = false; button.onclick = () => this.turn(!this.wanted); this.show();
    // `pointerup` and `keydown` count as a wish to hear something, `pointerdown` does not everywhere
    for (const t of ['pointerup', 'touchend', 'keydown'] as const) addEventListener(t, () => { if (this.wanted && !document.hidden) this.wake(); }, { capture: true, passive: true });
    document.addEventListener('visibilitychange', () => { if (document.hidden) void this.ctx?.suspend(); else if (this.wanted) void this.ctx?.resume(); });
  }

  get on() { return this.wanted; }

  private show() { this.button.querySelector('span')!.textContent = this.button.title = this.wanted ? '소리 끄기' : '소리 켜기'; this.button.classList.toggle('on', this.wanted); }

  turn(on: boolean) {
    this.wanted = on; this.show();
    try { localStorage.setItem(KEY, on ? 'on' : 'off'); } catch { /* then only for this visit */ }
    if (on) this.wake();
    else if (this.ctx) { this.fade(this.music, 0, 0.25); this.fade(this.rolling?.gain, 0, 0.05); const { ctx } = this; setTimeout(() => { if (!this.wanted) void ctx.suspend(); }, 700); }
  }

  /** Only from a touch or a key. */
  private wake() {
    if (!this.ctx) {
      // like a poster that sings: it does not stop the visitor's own music, and the mute switch of a phone silences it
      const session = (navigator as { audioSession?: { type: string } }).audioSession; if (session) session.type = 'ambient';
      try { this.ctx = new AudioContext(); } catch { return; }
      for (const e of ['pin', 'paper', 'stamp'] as const) void this.file(e);
    }
    if (this.ctx.state !== 'running') void this.ctx.resume();
    if (this.music) this.fade(this.music, LEVEL.music, 0.6); else this.startMusic();
  }

  private file(name: string): Promise<AudioBuffer | undefined> {
    let f = this.files.get(name);
    if (!f) {
      f = fetch(`${import.meta.env.BASE_URL}sound/${name}.mp3`).then(r => { if (!r.ok) throw new Error(`${r.status}`); return r.arrayBuffer(); })
        .then(b => this.ctx!.decodeAudioData(b)).catch(() => { this.files.delete(name); return undefined; });
      this.files.set(name, f);
    }
    return f;
  }

  private gain(value: number) { const g = this.ctx!.createGain(); g.gain.value = value; g.connect(this.ctx!.destination); return g; }
  private fade(g: GainNode | undefined, to: number, time: number) { if (g) g.gain.setTargetAtTime(to, this.ctx!.currentTime, time); }

  private endless(name: keyof typeof LOOPS, buffer: AudioBuffer, to: AudioNode) {
    const s = this.ctx!.createBufferSource(), { from, length } = LOOPS[name];
    s.buffer = buffer; s.loop = true; s.loopStart = from; s.loopEnd = from + length; s.connect(to); s.start(0, from);
  }

  private startMusic() {
    const g = this.music = this.gain(0);
    void this.file('music').then(b => { if (!b) { this.music = undefined; return; } this.endless('music', b, g); if (this.wanted) this.fade(g, LEVEL.music, 0.9); });
  }

  /** A single noise, `wait` seconds from now, without its first `from` seconds. Never the same twice: paper does not sound like a machine. */
  play(name: Effect, strength = 1, from = 0, wait = 0) {
    if (!this.wanted || !this.ctx || document.hidden) return;
    const asked = performance.now();
    void this.file(name).then(b => {
      if (!b || !this.wanted || performance.now() - asked > 120) return;      // too late is worse than not at all
      const s = this.ctx!.createBufferSource(); s.buffer = b; s.playbackRate.value = 0.95 + Math.random() * 0.1;
      s.connect(this.gain(LEVEL[name] * strength * (0.9 + Math.random() * 0.2))); s.start(this.ctx!.currentTime + wait, from);
    });
  }

  /**
   * Long paper that is pulled off its roll or wound up again (#12). Call it on every frame with the speed, 0 to 1 and more; it falls
   * silent by itself when the calls stop. The first call loads it.
   */
  pull(speed: number) {
    if (!this.wanted || !this.ctx || document.hidden) return;
    if (!this.rolling) {
      const gain = this.gain(0), tone = this.ctx.createBiquadFilter(); tone.type = 'lowpass'; tone.frequency.value = 2000; tone.connect(gain);
      this.rolling = { gain, tone }; void this.file('roll').then(b => { if (b) this.endless('roll', b, tone); else this.rolling = undefined; });
    }
    // fast paper is louder and brighter
    const v = speed < 0.015 ? 0 : Math.min(1, speed); this.fade(this.rolling.gain, LEVEL.roll * v ** 0.7, 0.04); this.rolling.tone.frequency.setTargetAtTime(1400 + 9000 * v, this.ctx.currentTime, 0.05);
    clearTimeout(this.still); this.still = window.setTimeout(() => this.fade(this.rolling?.gain, 0, 0.07), 90);
  }
}
