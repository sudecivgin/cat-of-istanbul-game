import { inflate } from 'pako';

// Shape of the JSON written by tools/osm2game.py.
export type Rings = number[][]; // first ring outer, others holes; each ring is [x0, y0, x1, y1, ...]
export interface MapData {
  name: string;
  w: number;
  h: number;
  origin: [number, number]; // [north latitude, west longitude]
  buildings: [number, string, number[], string?][]; // height, kind, ring, name
  roads: [string, number[]][];
  trees: number[];
  pois: { n: string; k: string; x: number; y: number }[];
  grid: { w: number; h: number; data: string };
  walk?: { w: number; h: number; data: string }; // pavement cells, same layout as grid
  elev?: { step: number; cols: number; rows: number; data: string }; // ground height in decimetres
  region?: { x0: number; y0: number; step: number; n: number; data: string }; // the wider city: metres, below 0 is sea
  ground: { size: number; cols: number; rows: number; cells: Record<string, Rings[]>[] };
}

export interface Road { cls: string; pts: number[]; cum: number[]; len: number }
export interface Spot { x: number; y: number; road: number; s: number }

export interface World {
  data: MapData;
  w: number;
  h: number;
  gw: number;
  gh: number;
  grid: Uint8Array; // 1 = building or water, 1 m cells
  walk: Uint8Array; // 1 = raised pavement
  elev: { step: number; cols: number; rows: number; h: Float32Array } | null;
  region: { x0: number; y0: number; step: number; n: number; h: Int16Array } | null;
  roads: Road[];
  spots: Spot[];
}

const B64 = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/';
export function b64(s: string) {
  const lut = new Uint8Array(128);
  for (let i = 0; i < 64; i++) lut[B64.charCodeAt(i)] = i;
  const clean = s.replace(/=+$/, '');
  const out = new Uint8Array(Math.floor((clean.length * 3) / 4));
  let o = 0;
  for (let i = 0; i < clean.length; i += 4) {
    const n = (lut[clean.charCodeAt(i)] << 18) | (lut[clean.charCodeAt(i + 1)] << 12) |
      ((lut[clean.charCodeAt(i + 2)] || 0) << 6) | (lut[clean.charCodeAt(i + 3)] || 0);
    if (o < out.length) out[o++] = (n >> 16) & 255;
    if (o < out.length) out[o++] = (n >> 8) & 255;
    if (o < out.length) out[o++] = n & 255;
  }
  return out;
}

function bits(g: { w: number; h: number; data: string }) {
  const packed = inflate(b64(g.data));
  const rowBytes = Math.ceil(g.w / 8);
  const out = new Uint8Array(g.w * g.h);
  for (let y = 0; y < g.h; y++) {
    for (let x = 0; x < g.w; x++) {
      out[y * g.w + x] = (packed[y * rowBytes + (x >> 3)] >> (7 - (x & 7))) & 1;
    }
  }
  return out;
}

export function buildWorld(data: MapData): World {
  const { w: gw, h: gh } = data.grid;
  const grid = bits(data.grid);
  const walk = data.walk ? bits(data.walk) : new Uint8Array(gw * gh);
  let elev: World['elev'] = null;
  if (data.elev) {
    const raw = inflate(b64(data.elev.data));
    const h = new Float32Array(data.elev.cols * data.elev.rows);
    for (let i = 0; i < h.length; i++) h[i] = (raw[i * 2] | (raw[i * 2 + 1] << 8)) / 10;
    elev = { step: data.elev.step, cols: data.elev.cols, rows: data.elev.rows, h };
  }
  const roads: Road[] = data.roads.map(([cls, pts]) => {
    const cum = [0];
    for (let i = 2; i < pts.length; i += 2) {
      cum.push(cum[cum.length - 1] + Math.hypot(pts[i] - pts[i - 2], pts[i + 1] - pts[i - 1]));
    }
    return { cls, pts, cum, len: cum[cum.length - 1] };
  });
  let region: World['region'] = null;
  if (data.region) {
    const raw = inflate(b64(data.region.data));
    const h = new Int16Array(data.region.n * data.region.n);
    for (let i = 0; i < h.length; i++) h[i] = (raw[i * 2] | (raw[i * 2 + 1] << 8)) << 16 >> 16;
    region = { x0: data.region.x0, y0: data.region.y0, step: data.region.step, n: data.region.n, h };
  }
  const world: World = { data, w: data.w, h: data.h, gw, gh, grid, walk, elev, region, roads, spots: [] };
  roads.forEach((r, ri) => {
    if (r.cls === 'main') return;
    for (let s = 3; s < r.len; s += 7) {
      const [x, y] = pointAt(r, s);
      if (free(world, x, y, 1)) world.spots.push({ x, y, road: ri, s });
    }
  });
  return world;
}

export function blocked(w: World, x: number, y: number) {
  const ix = Math.floor(x);
  const iy = Math.floor(y);
  if (ix < 0 || iy < 0 || ix >= w.gw || iy >= w.gh) return true;
  return w.grid[iy * w.gw + ix] === 1;
}

export function free(w: World, x: number, y: number, r: number) {
  return !blocked(w, x - r, y - r) && !blocked(w, x + r, y - r) && !blocked(w, x - r, y + r) &&
    !blocked(w, x + r, y + r) && !blocked(w, x, y);
}

export function pointAt(r: Road, s: number): [number, number, number, number] {
  s = Math.max(0, Math.min(r.len, s));
  let i = 1;
  while (i < r.cum.length - 1 && r.cum[i] < s) i++;
  const a = r.cum[i - 1];
  const seg = r.cum[i] - a || 1;
  const t = (s - a) / seg;
  const x0 = r.pts[(i - 1) * 2], y0 = r.pts[(i - 1) * 2 + 1];
  const x1 = r.pts[i * 2], y1 = r.pts[i * 2 + 1];
  const dx = (x1 - x0) / seg, dy = (y1 - y0) / seg;
  return [x0 + (x1 - x0) * t, y0 + (y1 - y0) * t, dx, dy];
}

export function latLonToWorld(w: World, lat: number, lon: number): [number, number] {
  const [north, west] = w.data.origin;
  const south = north - w.h / 110574;
  const kx = 111320 * Math.cos(((north + south) / 2) * (Math.PI / 180));
  return [(lon - west) * kx, (north - lat) * 110574];
}

export function centroid(ring: number[]): [number, number] {
  let x = 0, y = 0;
  const n = ring.length / 2;
  for (let i = 0; i < ring.length; i += 2) {
    x += ring[i];
    y += ring[i + 1];
  }
  return [x / n, y / n];
}

export function findPlace(w: World, match: string): [number, number] | null {
  const exact = w.data.pois.find((p) => p.n === match);
  if (exact) return [exact.x, exact.y];
  const b = w.data.buildings.find((b) => b[3] === match);
  if (b) return centroid(b[2]);
  const p = w.data.pois.find((p) => p.n.includes(match));
  if (p) return [p.x, p.y];
  const b2 = w.data.buildings.find((b) => b[3] && b[3].includes(match));
  return b2 ? centroid(b2[2]) : null;
}

export function nearestSpot(w: World, x: number, y: number, ok: (s: Spot) => boolean = () => true): Spot {
  let best = w.spots[0];
  let bd = Infinity;
  for (const s of w.spots) {
    if (!ok(s)) continue;
    const d = (s.x - x) ** 2 + (s.y - y) ** 2;
    if (d < bd) {
      bd = d;
      best = s;
    }
  }
  return best;
}

// Breadth-first search on the 1 m grid, limited to a window around the start.
export function findPath(w: World, sx: number, sy: number, tx: number, ty: number, R = 50): number[] | null {
  const x0 = Math.floor(sx) - R, y0 = Math.floor(sy) - R, size = R * 2 + 1;
  const ax = Math.floor(sx) - x0, ay = Math.floor(sy) - y0;
  const bx = Math.floor(tx) - x0, by = Math.floor(ty) - y0;
  if (bx < 0 || by < 0 || bx >= size || by >= size) return null;
  const prev = new Int32Array(size * size).fill(-1);
  const start = ay * size + ax, goal = by * size + bx;
  const q = new Int32Array(size * size);
  let h = 0, t = 0;
  q[t++] = start;
  prev[start] = start;
  const D = [1, 0, -1, 0, 0, 1, 0, -1, 1, 1, -1, -1, 1, -1, -1, 1];
  while (h < t) {
    const c = q[h++];
    if (c === goal) break;
    const cx = c % size, cy = (c / size) | 0;
    for (let k = 0; k < 16; k += 2) {
      const nx = cx + D[k], ny = cy + D[k + 1];
      if (nx < 0 || ny < 0 || nx >= size || ny >= size) continue;
      const ni = ny * size + nx;
      if (prev[ni] !== -1 || blocked(w, nx + x0 + 0.5, ny + y0 + 0.5)) continue;
      if (k >= 8 && (blocked(w, cx + D[k] + x0 + 0.5, cy + y0 + 0.5) || blocked(w, cx + x0 + 0.5, cy + D[k + 1] + y0 + 0.5))) continue;
      prev[ni] = c;
      q[t++] = ni;
    }
  }
  if (prev[goal] === -1) return null;
  const path: number[] = [];
  for (let c = goal; c !== start; c = prev[c]) path.push((c % size) + x0 + 0.5, ((c / size) | 0) + y0 + 0.5);
  const out: number[] = [];
  for (let i = path.length - 2; i >= 0; i -= 2) out.push(path[i], path[i + 1]);
  return out;
}

// Cells the cat can walk to from (sx, sy): islands and closed courtyards are left out.
export function reachable(w: World, sx: number, sy: number): Uint8Array {
  const out = new Uint8Array(w.gw * w.gh);
  const q = new Int32Array(w.gw * w.gh);
  let h = 0, t = 0;
  const s = Math.floor(sy) * w.gw + Math.floor(sx);
  out[s] = 1;
  q[t++] = s;
  while (h < t) {
    const c = q[h++];
    const x = c % w.gw;
    const n = [x > 0 ? c - 1 : -1, x < w.gw - 1 ? c + 1 : -1, c - w.gw, c + w.gw];
    for (const i of n) {
      if (i < 0 || i >= out.length || out[i] || w.grid[i]) continue;
      out[i] = 1;
      q[t++] = i;
    }
  }
  return out;
}

// Height of the ground in metres, smooth between the grid points; outside the map it keeps the edge value.
export function heightAt(w: World, x: number, y: number) {
  const e = w.elev;
  if (!e) return 0;
  const fx = Math.max(0, Math.min(e.cols - 1.001, x / e.step)), fy = Math.max(0, Math.min(e.rows - 1.001, y / e.step));
  const ix = Math.floor(fx), iy = Math.floor(fy), tx = fx - ix, ty = fy - iy;
  const i = iy * e.cols + ix;
  const a = e.h[i] + (e.h[i + 1] - e.h[i]) * tx;
  const b = e.h[i + e.cols] + (e.h[i + e.cols + 1] - e.h[i + e.cols]) * tx;
  return a + (b - a) * ty;
}

export const CURB = 0.14; // how far the pavement stands above the road
export function onWalk(w: World, x: number, y: number) {
  const ix = Math.floor(x), iy = Math.floor(y);
  return ix >= 0 && iy >= 0 && ix < w.gw && iy < w.gh && w.walk[iy * w.gw + ix] === 1;
}

// Height of the wider city around the map (metres; below zero is sea), or null past its edge.
export function regionAt(w: World, x: number, y: number) {
  const r = w.region;
  if (!r) return null;
  const fx = (x - r.x0) / r.step, fy = (y - r.y0) / r.step;
  if (fx < 0 || fy < 0 || fx > r.n - 1.001 || fy > r.n - 1.001) return null;
  const ix = Math.floor(fx), iy = Math.floor(fy), tx = fx - ix, ty = fy - iy;
  const i = iy * r.n + ix;
  const a = r.h[i] + (r.h[i + 1] - r.h[i]) * tx;
  const b = r.h[i + r.n] + (r.h[i + r.n + 1] - r.h[i + r.n]) * tx;
  return a + (b - a) * ty;
}
