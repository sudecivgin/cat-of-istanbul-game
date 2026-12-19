import { World, heightAt, blocked, latLonToWorld } from './world';
import { mulberry } from './iso';

// The tops of the buildings, shared by the game (the cat walks on them) and the 3D town (which draws them).

export function inside(x: number, y: number, r: number[]) {
  let c = false;
  for (let i = 0, j = r.length - 2; i < r.length; j = i, i += 2) {
    const yi = r[i + 1], yj = r[j + 1];
    if (yi > y !== yj > y && x < ((r[j] - r[i]) * (y - yi)) / (yj - yi) + r[i]) c = !c;
  }
  return c;
}

export interface Box { cx: number; cy: number; ux: number; uy: number; a: number; b: number; area: number }
// Smallest rectangle around a footprint: centre, unit axis along the long side, half lengths.
export function obb(r: number[]): Box {
  const pts: [number, number][] = [];
  for (let i = 0; i < r.length; i += 2) pts.push([r[i], r[i + 1]]);
  pts.sort((a, b) => a[0] - b[0] || a[1] - b[1]);
  const cross = (o: number[], a: number[], b: number[]) => (a[0] - o[0]) * (b[1] - o[1]) - (a[1] - o[1]) * (b[0] - o[0]);
  const lo: [number, number][] = [], hi: [number, number][] = [];
  for (const p of pts) {
    while (lo.length >= 2 && cross(lo[lo.length - 2], lo[lo.length - 1], p) <= 0) lo.pop();
    lo.push(p);
  }
  for (let i = pts.length - 1; i >= 0; i--) {
    const p = pts[i];
    while (hi.length >= 2 && cross(hi[hi.length - 2], hi[hi.length - 1], p) <= 0) hi.pop();
    hi.push(p);
  }
  const hull = lo.slice(0, -1).concat(hi.slice(0, -1));
  let best = { area: Infinity, cx: 0, cy: 0, ux: 1, uy: 0, a: 0, b: 0 };
  for (let i = 0; i < hull.length; i++) {
    const [x0, y0] = hull[i], [x1, y1] = hull[(i + 1) % hull.length];
    const l = Math.hypot(x1 - x0, y1 - y0);
    if (l < 1e-6) continue;
    const ux = (x1 - x0) / l, uy = (y1 - y0) / l;
    let mina = Infinity, maxa = -Infinity, minb = Infinity, maxb = -Infinity;
    for (const [x, y] of hull) {
      const a = x * ux + y * uy, b = -x * uy + y * ux;
      mina = Math.min(mina, a);
      maxa = Math.max(maxa, a);
      minb = Math.min(minb, b);
      maxb = Math.max(maxb, b);
    }
    const area = (maxa - mina) * (maxb - minb);
    if (area < best.area) {
      const ca = (mina + maxa) / 2, cb = (minb + maxb) / 2;
      best = { area, cx: ca * ux - cb * uy, cy: ca * uy + cb * ux, ux, uy, a: (maxa - mina) / 2, b: (maxb - minb) / 2 };
    }
  }
  if (best.a < best.b) best = { ...best, ux: -best.uy, uy: best.ux, a: best.b, b: best.a };
  return best;
}

// Pitched roofs overhang the walls by EAVE and rise RISE metres per metre in from the eaves.
export const EAVE = 0.45;
export const RISE = 0.55;

export interface Top {
  lift: number; // ground level the building stands on
  h: number; // wall height above `lift`
  pitched: boolean;
  box: Box;
  stand: boolean; // a cat may walk on it (ordinary houses; not domes, towers or the landmarks)
}

// What the 3D town needs to know to draw one building the way the game sees it.
export function topOf(world: World, ring: number[], h0: number, kind: string, name: string, special = false): Top {
  const n = ring.length / 2;
  let area2 = 0, cx = 0, cy = 0;
  for (let i = 0; i < n; i++) {
    const j = (i + 1) % n;
    area2 += ring[i * 2] * ring[j * 2 + 1] - ring[j * 2] * ring[i * 2 + 1];
    cx += ring[i * 2];
    cy += ring[i * 2 + 1];
  }
  cx /= n;
  cy /= n;
  const area = Math.abs(area2 / 2);
  let h = h0;
  let pitched = kind !== 'mosque' && kind !== 'tower';
  if (kind === 'mosque') h = Math.max(h, area > 1500 ? 16 : 9);
  if (special) h = Math.max(h, 18);
  if (area > 2600 || h > 26) pitched = false;
  // the building stands on the lowest point of its plot; uphill its walls go into the ground
  let low = heightAt(world, cx, cy);
  for (let i = 0; i < n; i++) low = Math.min(low, heightAt(world, ring[i * 2], ring[i * 2 + 1]));
  const box = obb(ring);
  const rect = area / (4 * box.a * box.b);
  if (!(rect > 0.7 && box.b > 1.2)) pitched = false;
  const stand = kind === 'house' && !special && h <= 26 && name !== 'Galata Kulesi';
  return { lift: low - 0.2, h, pitched, box, stand };
}

// Height of a roof's surface above sea level at (x, y).
export function surface(t: Top, x: number, y: number) {
  if (!t.pitched) return t.lift + t.h + (t.stand ? 0 : 0.35);
  const { box } = t;
  const dx = x - box.cx, dy = y - box.cy;
  const a = dx * box.ux + dy * box.uy, b = -dx * box.uy + dy * box.ux;
  const W = box.b + EAVE, L = box.a + EAVE;
  const m = Math.max(0, Math.min(W - Math.abs(b), L - Math.abs(a), W));
  return t.lift + t.h - 0.1 + RISE * m;
}

// A drainpipe or a climbing vine on a street wall: the cat goes up it to the roof.
export interface Climb { x: number; y: number; nx: number; ny: number; top: number; bottom: number; b: number; ivy: boolean }

export interface Roofs {
  tops: Top[]; // by building index in the map data
  cell: Int32Array; // building under each 1 m cell, -1 for none
  climbs: Climb[];
  climbCells: Map<number, number[]>; // climbs by 16 m cell
}

const cache = new WeakMap<World, Roofs>();

export function roofsOf(world: World): Roofs {
  let r = cache.get(world);
  if (r) return r;
  const data = world.data;
  const red = data.pois.find((p) => p.n.includes('Fener Rum Lisesi'));
  // the island under the Maiden's Tower: its own buildings give way to the model
  let maiden: [number, number] | null = null;
  if (data.name.toLowerCase().includes('sküdar') || data.name.toLowerCase().includes('skudar')) maiden = latLonToWorld(world, 41.02111, 29.00408);
  const tops = data.buildings.map(([h, kind, ring, name]) => {
    let special = !!red && inside(red.x, red.y, ring);
    if (maiden) {
      let sx = 0, sy = 0;
      for (let k = 0; k < ring.length; k += 2) { sx += ring[k]; sy += ring[k + 1]; }
      if (Math.hypot(sx / (ring.length / 2) - maiden[0], sy / (ring.length / 2) - maiden[1]) < 40) special = true;
    }
    const t = topOf(world, ring, h, kind, name ?? '', special);
    if (special) t.stand = false;
    return t;
  });

  // which building covers each blocked cell
  const { gw, gh } = world;
  const cell = new Int32Array(gw * gh).fill(-1);
  data.buildings.forEach(([, , ring], i) => {
    let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
    for (let k = 0; k < ring.length; k += 2) {
      x0 = Math.min(x0, ring[k]); x1 = Math.max(x1, ring[k]);
      y0 = Math.min(y0, ring[k + 1]); y1 = Math.max(y1, ring[k + 1]);
    }
    for (let iy = Math.max(0, Math.floor(y0)); iy <= Math.min(gh - 1, Math.floor(y1)); iy++) {
      for (let ix = Math.max(0, Math.floor(x0)); ix <= Math.min(gw - 1, Math.floor(x1)); ix++) {
        const c = iy * gw + ix;
        if (world.grid[c] && inside(ix + 0.5, iy + 0.5, ring)) cell[c] = i;
      }
    }
  });
  // the thin slivers between two footprints take a neighbour's roof, so a row of houses has no gaps
  for (let pass = 0; pass < 2; pass++) {
    const fill: number[] = [];
    for (let c = 0; c < cell.length; c++) {
      if (cell[c] >= 0 || !world.grid[c]) continue;
      const x = c % gw;
      for (const o of [x > 0 ? c - 1 : -1, x < gw - 1 ? c + 1 : -1, c - gw, c + gw]) {
        if (o >= 0 && o < cell.length && cell[o] >= 0) { fill.push(c, cell[o]); break; }
      }
    }
    for (let k = 0; k < fill.length; k += 2) cell[fill[k]] = fill[k + 1];
  }

  // drainpipes and vines: on street walls of houses, spread out along the streets
  const rnd = mulberry(data.buildings.length * 31 + 7);
  const climbs: Climb[] = [];
  const climbCells = new Map<number, number[]>();
  const key = (x: number, y: number) => Math.floor(y / 16) * 10000 + Math.floor(x / 16);
  const order = data.buildings.map((_, i) => i);
  for (let i = order.length - 1; i > 0; i--) {
    const j = Math.floor(rnd() * (i + 1));
    [order[i], order[j]] = [order[j], order[i]];
  }
  const tooClose = (x: number, y: number, gap: number) => {
    const cx = Math.floor(x / 16), cy = Math.floor(y / 16);
    for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) {
      for (const k of climbCells.get((cy + dy) * 10000 + cx + dx) ?? []) if (Math.hypot(climbs[k].x - x, climbs[k].y - y) < gap) return true;
    }
    return false;
  };
  for (const bi of order) {
    const t = tops[bi];
    if (!t.stand || t.h > 18) continue;
    const ring = data.buildings[bi][2];
    const n = ring.length / 2;
    let area2 = 0;
    for (let i = 0; i < n; i++) {
      const j = (i + 1) % n;
      area2 += ring[i * 2] * ring[j * 2 + 1] - ring[j * 2] * ring[i * 2 + 1];
    }
    const sgn = area2 > 0 ? 1 : -1;
    for (let i = 0; i < n; i++) {
      const j = (i + 1) % n;
      const ax = ring[i * 2], ay = ring[i * 2 + 1], bx = ring[j * 2], by = ring[j * 2 + 1];
      const len = Math.hypot(bx - ax, by - ay);
      if (len < 3) continue;
      const ux = (bx - ax) / len, uy = (by - ay) / len;
      const nx = sgn * uy, ny = -sgn * ux;
      // close to one end of the wall, where a pipe would come down from the gutter
      const s = rnd() < 0.5 ? 0.45 + rnd() * 0.6 : len - 0.45 - rnd() * 0.6;
      const x = ax + ux * s, y = ay + uy * s;
      // a street in front, wide enough to stand in
      if (blocked(world, x + nx * 0.7, y + ny * 0.7) || blocked(world, x + nx * 1.6, y + ny * 1.6) ||
        blocked(world, x + nx * 0.7 + ux * 0.5, y + ny * 0.7 + uy * 0.5) || blocked(world, x + nx * 0.7 - ux * 0.5, y + ny * 0.7 - uy * 0.5)) continue;
      // and roof behind it to step onto
      const ix = Math.floor(x - nx * 1.2), iy = Math.floor(y - ny * 1.2);
      if (ix < 0 || iy < 0 || ix >= gw || iy >= gh || cell[iy * gw + ix] !== bi) continue;
      if (tooClose(x, y, 22)) continue;
      const k = climbs.length;
      climbs.push({ x, y, nx, ny, top: t.lift + t.h - 0.1, bottom: heightAt(world, x + nx * 0.4, y + ny * 0.4), b: bi, ivy: rnd() < 0.3 });
      const kk = key(x, y);
      let a = climbCells.get(kk);
      if (!a) climbCells.set(kk, (a = []));
      a.push(k);
      break; // one per building
    }
  }

  r = { tops, cell, climbs, climbCells };
  cache.set(world, r);
  return r;
}

// Height above sea level of whatever stands at (x, y): a roof, Infinity for a wall the cat cannot
// get on top of (water, domes, towers), -Infinity for open ground.
export function topAt(world: World, x: number, y: number, standOnly = true) {
  if (!blocked(world, x, y)) return -Infinity;
  const ix = Math.floor(x), iy = Math.floor(y);
  if (ix < 0 || iy < 0 || ix >= world.gw || iy >= world.gh) return Infinity;
  const r = roofsOf(world);
  const b = r.cell[iy * world.gw + ix];
  if (b < 0) return Infinity;
  const t = r.tops[b];
  if (standOnly && !t.stand) return Infinity;
  return surface(t, x, y);
}

// the climbs within `d` metres of (x, y)
export function climbsNear(world: World, x: number, y: number, d: number): number[] {
  const r = roofsOf(world);
  const out: number[] = [];
  const cx = Math.floor(x / 16), cy = Math.floor(y / 16);
  for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) {
    for (const k of r.climbCells.get((cy + dy) * 10000 + cx + dx) ?? []) {
      if (Math.hypot(r.climbs[k].x - x, r.climbs[k].y - y) < d) out.push(k);
    }
  }
  return out;
}
