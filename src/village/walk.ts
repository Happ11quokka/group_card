// Finds the way over the plan. Pure calculation.
export type Point = [x: number, z: number];
/** left, back, right, front */
export type Rect = [x0: number, z0: number, x1: number, z1: number];
const CELL = 0.2, inside = ([x, z]: Point, [x0, z0, x1, z1]: Rect) => x >= x0 && x <= x1 && z >= z0 && z <= z1;

export class Ground {
  private left: number; private back: number; private wide: number; private deep: number; private open: Uint8Array;
  constructor(private free: Rect[], private taken: Rect[]) {
    this.left = Math.min(...free.map(r => r[0])); this.back = Math.min(...free.map(r => r[1]));
    this.wide = Math.ceil((Math.max(...free.map(r => r[2])) - this.left) / CELL) + 1; this.deep = Math.ceil((Math.max(...free.map(r => r[3])) - this.back) / CELL) + 1;
    this.open = Uint8Array.from({ length: this.wide * this.deep }, (_, i) => Number(this.isFree(this.middle(i))));
  }
  private middle(i: number): Point { return [this.left + i % this.wide * CELL, this.back + Math.floor(i / this.wide) * CELL]; }

  isFree(p: Point) { return this.free.some(r => inside(p, r)) && !this.taken.some(r => inside(p, r)); }
  /** Nothing in the way on the straight line. */
  clear(a: Point, b: Point) {
    const n = Math.ceil(Math.hypot(b[0] - a[0], b[1] - a[1]) / 0.05);
    for (let i = 0; i <= n; i++) if (!this.isFree([a[0] + (b[0] - a[0]) * i / (n || 1), a[1] + (b[1] - a[1]) * i / (n || 1)])) return false;
    return true;
  }
  /** The free cell nearest to a spot. */
  private cell([x, z]: Point) {
    let best = -1, least = Infinity;
    this.open.forEach((free, i) => { if (!free) return; const m = this.middle(i), d = (m[0] - x) ** 2 + (m[1] - z) ** 2; if (d < least) { least = d; best = i; } });
    return best;
  }
  nearest(p: Point): Point { return this.isFree(p) ? p : this.middle(this.cell(p)); }

  /** The corners of the way from here to there, or to the free spot nearest to it. */
  way(from: Point, to: Point): Point[] {
    const goal = this.nearest(to); if (this.clear(from, goal)) return [goal];
    const start = this.cell(from), end = this.cell(goal), [gx, gz] = this.middle(end), n = this.open.length;
    const cost = new Float32Array(n).fill(Infinity), before = new Int32Array(n).fill(-1), done = new Uint8Array(n), heap: [number, number][] = [[0, start]]; cost[start] = 0;
    const push = (e: [number, number]) => { let i = heap.push(e) - 1; while (i && heap[(i - 1) >> 1][0] > e[0]) { heap[i] = heap[(i - 1) >> 1]; i = (i - 1) >> 1; } heap[i] = e; };
    const pop = () => {
      const top = heap[0], last = heap.pop()!; if (!heap.length) return top;
      let i = 0; for (;;) { let k = i * 2 + 1; if (k >= heap.length) break; if (k + 1 < heap.length && heap[k + 1][0] < heap[k][0]) k++; if (heap[k][0] >= last[0]) break; heap[i] = heap[k]; i = k; }
      heap[i] = last; return top;
    };
    while (heap.length) {
      const [, at] = pop(); if (at === end) break; if (done[at]) continue; done[at] = 1; const x = at % this.wide, z = Math.floor(at / this.wide);
      for (let dz = -1; dz <= 1; dz++) for (let dx = -1; dx <= 1; dx++) {
        const nx = x + dx, nz = z + dz, next = nz * this.wide + nx; if ((!dx && !dz) || nx < 0 || nz < 0 || nx >= this.wide || nz >= this.deep || !this.open[next]) continue;
        if (dx && dz && !(this.open[z * this.wide + nx] && this.open[nz * this.wide + x])) continue;                  // not across a corner
        const c = cost[at] + Math.hypot(dx, dz); if (c >= cost[next]) continue;
        cost[next] = c; before[next] = at; const m = this.middle(next); push([c + Math.hypot(m[0] - gx, m[1] - gz) / CELL, next]);
      }
    }
    if (before[end] < 0 && end !== start) return [];              // no way: the plan has two parts that do not touch
    const cells: Point[] = [goal]; for (let i = end; i >= 0; i = before[i]) cells.push(this.middle(i)); cells.reverse();
    // straight where nothing is in the way
    const way: Point[] = []; let here = from, i = 0;
    while (i < cells.length) { let far = i; for (let k = cells.length - 1; k > i; k--) if (this.clear(here, cells[k])) { far = k; break; } here = cells[far]; way.push(here); i = far + 1; }
    return way;
  }

  /** A step as far as nothing is in the way; along the wall if it goes against one. */
  step([x, z]: Point, dx: number, dz: number): Point {
    for (const [sx, sz] of [[dx, dz], [dx, 0], [0, dz]]) if ((sx || sz) && this.isFree([x + sx, z + sz])) return [x + sx, z + sz];
    return [x, z];
  }
}
