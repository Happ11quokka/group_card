// How far a scroll is unrolled, and how it moves by itself after the hand has let go. Pure calculation, any unit of length.
//
// Let go, the roll runs on for as long as its speed carries it, comes to rest between two lines and not in the middle
// of one, and gives a little at both ends like something that hangs on a cord.

const clamp = (v: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, v));
/** per second: how quickly a push dies away, and how quickly the roll goes to a place it was told to go to */
const SLIDE = 4.2, GO = 7.5;
/** how far it gives beyond its ends */
const GIVE = 46;

export class Unroll {
  /** length of the paper that is out */
  out: number; speed = 0;
  private goal?: { at: number; pull: number };
  private hand?: number;                            // where the hand wants it, not softened at the ends
  /** lengths at which no line is cut in two */
  stops: number[] = [];

  constructor(public least: number, public most: number) { this.out = least; }

  get held() { return this.hand !== undefined; }
  /** where it will come to rest */
  get target() { return this.goal?.at ?? this.out; }

  hold() { this.goal = undefined; this.hand = this.out; this.speed = 0; }

  /** Moved by the hand. Beyond the ends the paper follows less and less. */
  pull(by: number) { this.hand = (this.hand ?? this.out) + by; this.out = this.soft(this.hand); }
  pullTo(length: number) { this.hand = length; this.out = this.soft(length); }

  private soft(v: number) {
    const over = v > this.most ? v - this.most : v < this.least ? v - this.least : 0;
    return over ? clamp(v, this.least, this.most) + Math.sign(over) * GIVE * (1 - Math.exp(-Math.abs(over) / (GIVE * 2))) : v;
  }

  /** The hand opens; `speed` in lengths per second. */
  letGo(speed = 0) {
    this.hand = undefined; this.speed = speed;
    const far = clamp(this.out + speed / SLIDE, this.least, this.most);
    const near = [this.least, ...this.stops, this.most].filter(s => s >= this.least && s <= this.most)
      .reduce((a, b) => Math.abs(b - far) < Math.abs(a - far) ? b : a);
    this.goal = { at: near, pull: Math.abs(speed) > 60 ? SLIDE : GO };
  }

  /** Told where to go; `speed` = what the hand gave it on the way, `pull` = how quickly it gets there. */
  go(to: number, speed = this.speed, pull = GO) { this.hand = undefined; this.speed = speed; this.goal = { at: clamp(to, this.least, this.most), pull }; }
  jump(to: number) { this.hand = this.goal = undefined; this.speed = 0; this.out = clamp(to, this.least, this.most); }

  /** true while it still moves */
  tick(seconds: number): boolean {
    const g = this.goal; if (!g) return false;
    // critically damped: no swinging back and forth, whatever the frame rate
    const x = this.out - g.at, k = g.pull, b = this.speed + k * x, fade = Math.exp(-k * seconds);
    this.out = g.at + (x + b * seconds) * fade; this.speed = (this.speed - k * b * seconds) * fade;
    if (Math.abs(this.out - g.at) < 0.25 && Math.abs(this.speed) < 4) { this.out = g.at; this.speed = 0; this.goal = undefined; }
    return true;
  }
}

/** Half the thickness of what is still rolled up: every turn needs paper, so the roll gets thinner while it opens. */
export const rollRadius = (left: number, whole: number, core: number, full: number) =>
  Math.sqrt(core ** 2 + (full ** 2 - core ** 2) * clamp(left / Math.max(whole, 1), 0, 1));

/** A small swing on the nail, pushed by a sideways hand. Degrees. */
export class Swing {
  angle = 0; private speed = 0;
  push(by: number) { this.speed = clamp(this.speed + by, -26, 26); }
  still() { this.angle = this.speed = 0; }
  tick(seconds: number): boolean {
    for (let t = seconds; t > 0; t -= 0.008) { const d = Math.min(t, 0.008); this.speed += (-58 * this.angle - 4.6 * this.speed) * d; this.angle += this.speed * d; }
    if (Math.abs(this.angle) < 0.01 && Math.abs(this.speed) < 0.1) { this.still(); return false; }
    return true;
  }
}
