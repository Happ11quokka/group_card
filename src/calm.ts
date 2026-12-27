// Whether things may move by themselves. The system setting counts, and so does the switch in the slip about this work
// (about.ts): pictures that go on moving need a way to be stopped, also for those who do not know the system setting.
const KEY = 'saehae-hanjul:still', system = matchMedia('(prefers-reduced-motion: reduce)');
const kept = () => { try { return localStorage.getItem(KEY) === '1'; } catch { return false; } };

export class Calm {
  private wanted = kept(); private listeners: (() => void)[] = [];
  constructor() { this.show(); system.addEventListener('change', () => this.tell()); }

  get on() { return this.wanted || system.matches; }
  /** the system asks for it already, there is nothing to choose */
  get given() { return system.matches; }
  onChange(listener: () => void) { this.listeners.push(listener); }

  turn(on: boolean) {
    this.wanted = on; try { if (on) localStorage.setItem(KEY, '1'); else localStorage.removeItem(KEY); } catch { /* then only for this visit */ }
    this.show(); this.tell();
  }
  private show() { document.documentElement.classList.toggle('still', this.wanted); }
  private tell() { this.listeners.forEach(f => f()); }
}
