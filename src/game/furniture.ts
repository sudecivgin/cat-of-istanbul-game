import { World, Road, pointAt, blocked, onWalk } from './world';
import { mulberry } from './iso';

// Street furniture worked out from the roads of the map, the same way every time, so the game rules
// (what the cat can jump on, where cars stop) and the 3D town agree on where everything stands.

export const HALF: Record<string, number> = { main: 4.6, street: 2.4, path: 1.6, steps: 1.6 }; // carriageway half widths

export interface Lamp { x: number; y: number; a: number } // a: the arm points this way, over the road
export interface Bin { x: number; y: number; ax: number; ay: number }
export interface Parked { x: number; y: number; ax: number; ay: number; color: string }
export interface Light {
  x: number; y: number; a: number; // pole, and the way the lamps face
  road: number; stop: number; dir: number; // cars on this road going this way wait at `stop`
  group: number;
}
export interface Crossing { x: number; y: number; ax: number; ay: number; w: number }
// parkSide: for each street with parked cars, the side they stand on (+1 left of the drawing direction, -1 right)
export interface Furniture { lamps: Lamp[]; bins: Bin[]; parked: Parked[]; lights: Light[]; crossings: Crossing[]; parkSide: Map<number, number> }

const CAR_COLORS = ['#f3efe6', '#4a8fd8', '#8fc3cf', '#e0533d', '#3d6fb6', '#f3efe6', '#88b369', '#e8b04a', '#f2c14e', '#c46a8a'];

// Traffic lights: the two directions of a junction take turns, 20 s a round.
export function lightState(group: number, t: number): 'g' | 'y' | 'r' {
  const k = (t + group * 10) % 20;
  return k < 8 ? 'g' : k < 10 ? 'y' : 'r';
}

const cache = new WeakMap<World, Furniture>();
export function furnitureOf(w: World): Furniture {
  let f = cache.get(w);
  if (!f) cache.set(w, (f = build(w)));
  return f;
}

function build(w: World): Furniture {
  const rnd = mulberry(Math.round(w.w * 7 + w.h));
  const roads = w.roads;

  // segments of every road in 20 m buckets, to ask how close a point is to another road
  const CELL = 20;
  const buckets = new Map<number, number[]>();
  const key = (cx: number, cy: number) => cy * 10000 + cx;
  roads.forEach((r, ri) => {
    for (let i = 0; i + 3 < r.pts.length; i += 2) {
      const x0 = Math.min(r.pts[i], r.pts[i + 2]), x1 = Math.max(r.pts[i], r.pts[i + 2]);
      const y0 = Math.min(r.pts[i + 1], r.pts[i + 3]), y1 = Math.max(r.pts[i + 1], r.pts[i + 3]);
      for (let cx = Math.floor(x0 / CELL); cx <= Math.floor(x1 / CELL); cx++) {
        for (let cy = Math.floor(y0 / CELL); cy <= Math.floor(y1 / CELL); cy++) {
          const k = key(cx, cy);
          let b = buckets.get(k);
          if (!b) buckets.set(k, (b = []));
          b.push(ri, i);
        }
      }
    }
  });
  // how far a point is from the edge of any road other than `skip` (negative: on it)
  const roadGap = (x: number, y: number, skip: number) => {
    let best = Infinity;
    const cx = Math.floor(x / CELL), cy = Math.floor(y / CELL);
    for (let dx = -1; dx <= 1; dx++) {
      for (let dy = -1; dy <= 1; dy++) {
        const b = buckets.get(key(cx + dx, cy + dy));
        if (!b) continue;
        for (let k = 0; k < b.length; k += 2) {
          const ri = b[k];
          if (ri === skip) continue;
          const p = roads[ri].pts, i = b[k + 1];
          const d = segDist(x, y, p[i], p[i + 1], p[i + 2], p[i + 3]) - HALF[roads[ri].cls];
          if (d < best) best = d;
        }
      }
    }
    return best;
  };

  const lamps: Lamp[] = [], bins: Bin[] = [], parked: Parked[] = [];
  const parkSide = new Map<number, number>();
  const near = (list: { x: number; y: number }[], x: number, y: number, d: number) => list.some((o) => Math.hypot(o.x - x, o.y - y) < d);

  roads.forEach((r, ri) => {
    if (r.cls !== 'main' && r.cls !== 'street') return;
    const half = HALF[r.cls];
    // lamps on the pavement next to the kerb, alternating sides
    const gap = r.cls === 'main' ? 24 : 30;
    let side = rnd() < 0.5 ? 1 : -1;
    for (let s = 6 + rnd() * 8; s < r.len - 4; s += gap) {
      side = -side;
      const [cx, cy, tx, ty] = pointAt(r, s);
      const nx = -ty * side, ny = tx * side;
      const x = cx + nx * (half + 0.45), y = cy + ny * (half + 0.45);
      if (!onWalk(w, x, y) || blocked(w, x + nx * 0.5, y + ny * 0.5) || near(lamps, x, y, 12)) continue;
      lamps.push({ x, y, a: Math.atan2(-ny, -nx) });
    }
    // rubbish containers stand in the road against the kerb
    for (let s = 20 + rnd() * 40; s < r.len - 10; s += 70 + rnd() * 50) {
      const sd = rnd() < 0.5 ? 1 : -1;
      const [cx, cy, tx, ty] = pointAt(r, s);
      const nx = -ty * sd, ny = tx * sd;
      const x = cx + nx * (half - 0.6), y = cy + ny * (half - 0.6);
      if (blocked(w, x, y) || roadGap(x, y, ri) < 1.5 || near(bins, x, y, 30)) continue;
      bins.push({ x, y, ax: tx, ay: ty });
    }
    // parked cars along one side of the streets
    if (r.cls !== 'street' || r.len < 25) return;
    const ps = (Math.floor(rnd() * 2) * 2 - 1);
    for (let s = 9; s < r.len - 9; s += 6.2) {
      if (rnd() < 0.65) continue;
      const [cx, cy, tx, ty] = pointAt(r, s);
      const nx = -ty * ps, ny = tx * ps;
      const x = cx + nx * 1.3, y = cy + ny * 1.3;
      // whole car clear of houses and of the other streets it would block
      let ok = true;
      for (const [u, v] of [[2.2, 0.9], [-2.2, 0.9], [2.2, -0.9], [-2.2, -0.9], [0, 0]]) {
        const px = x + tx * u + nx * v, py = y + ty * u + ny * v;
        if (blocked(w, px, py) || roadGap(px, py, ri) < 0.8) ok = false;
      }
      // a sharp bend: the car would stick out
      const [, , tx2, ty2] = pointAt(r, Math.min(r.len, s + 2.5));
      const [, , tx1, ty1] = pointAt(r, Math.max(0, s - 2.5));
      if (tx1 * tx2 + ty1 * ty2 < 0.96) ok = false;
      if (!ok || near(parked, x, y, 5.4) || near(bins, x, y, 4)) continue;
      parked.push({ x, y, ax: tx, ay: ty, color: CAR_COLORS[Math.floor(rnd() * CAR_COLORS.length)] });
      parkSide.set(ri, ps);
    }
  });

  // ---- junctions of main roads get traffic lights and zebra crossings
  const lights: Light[] = [], crossings: Crossing[] = [];
  const mains = roads.map((r, i) => ({ r, i })).filter((o) => o.r.cls === 'main');
  const junctions: { x: number; y: number; roads: number[] }[] = [];
  for (const a of mains) {
    for (let i = 0; i + 3 < a.r.pts.length; i += 2) {
      const ax = a.r.pts[i], ay = a.r.pts[i + 1], bx = a.r.pts[i + 2], by = a.r.pts[i + 3];
      for (const b of mains) {
        if (b.i <= a.i) continue;
        for (let j = 0; j + 3 < b.r.pts.length; j += 2) {
          const p = segHit(ax, ay, bx, by, b.r.pts[j], b.r.pts[j + 1], b.r.pts[j + 2], b.r.pts[j + 3]);
          if (!p) continue;
          if (p[0] < 20 || p[1] < 20 || p[0] > w.w - 20 || p[1] > w.h - 20) continue;
          const old = junctions.find((q) => Math.hypot(q.x - p[0], q.y - p[1]) < 22);
          if (old) {
            for (const ri of [a.i, b.i]) if (!old.roads.includes(ri)) old.roads.push(ri);
          } else junctions.push({ x: p[0], y: p[1], roads: [a.i, b.i] });
        }
      }
    }
  }
  for (const J of junctions) {
    J.roads.sort((p, q) => p - q);
    J.roads.forEach((ri, gi) => {
      const r = roads[ri];
      const sj = nearestS(r, J.x, J.y);
      for (const dir of [1, -1]) {
        const stop = sj - dir * 9;
        if (stop < 4 || stop > r.len - 4) continue;
        const [cx, cy, tx, ty] = pointAt(r, stop);
        const hx = tx * dir, hy = ty * dir; // the way the cars go
        const rx = -hy, ry = hx; // their right
        const x = cx + rx * (HALF.main + 0.6), y = cy + ry * (HALF.main + 0.6);
        if (blocked(w, x, y)) continue;
        lights.push({ x, y, a: Math.atan2(-hy, -hx), road: ri, stop, dir, group: gi % 2 });
        const [zx, zy, zx2, zy2] = pointAt(r, sj - dir * 6.5);
        if (!near(crossings, zx, zy, 7)) crossings.push({ x: zx, y: zy, ax: zx2, ay: zy2, w: HALF.main });
      }
    });
  }
  return { lamps, bins, parked, lights, crossings, parkSide };
}

function segDist(px: number, py: number, ax: number, ay: number, bx: number, by: number) {
  const dx = bx - ax, dy = by - ay;
  const l2 = dx * dx + dy * dy;
  const t = l2 ? Math.max(0, Math.min(1, ((px - ax) * dx + (py - ay) * dy) / l2)) : 0;
  return Math.hypot(px - ax - dx * t, py - ay - dy * t);
}

// where two segments cross, or where the end of one touches the other
function segHit(ax: number, ay: number, bx: number, by: number, cx: number, cy: number, dx: number, dy: number): [number, number] | null {
  const rx = bx - ax, ry = by - ay, sx = dx - cx, sy = dy - cy;
  const den = rx * sy - ry * sx;
  if (Math.abs(den) > 1e-9) {
    const t = ((cx - ax) * sy - (cy - ay) * sx) / den, u = ((cx - ax) * ry - (cy - ay) * rx) / den;
    if (t >= -0.02 && t <= 1.02 && u >= -0.02 && u <= 1.02) return [ax + rx * t, ay + ry * t];
  }
  for (const [px, py, qx, qy, ux, uy] of [[ax, ay, cx, cy, dx, dy], [bx, by, cx, cy, dx, dy], [cx, cy, ax, ay, bx, by], [dx, dy, ax, ay, bx, by]]) {
    if (segDist(px, py, qx, qy, ux, uy) < 1.5) return [px, py];
  }
  return null;
}

function nearestS(r: Road, x: number, y: number) {
  let best = 0, bd = Infinity;
  for (let i = 0; i + 3 < r.pts.length; i += 2) {
    const ax = r.pts[i], ay = r.pts[i + 1], bx = r.pts[i + 2], by = r.pts[i + 3];
    const dx = bx - ax, dy = by - ay, l2 = dx * dx + dy * dy;
    const t = l2 ? Math.max(0, Math.min(1, ((x - ax) * dx + (y - ay) * dy) / l2)) : 0;
    const d = Math.hypot(x - ax - dx * t, y - ay - dy * t);
    if (d < bd) {
      bd = d;
      best = r.cum[i / 2] + Math.sqrt(l2) * t;
    }
  }
  return best;
}
