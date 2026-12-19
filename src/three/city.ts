import * as THREE from 'three';
import type { LevelDef } from '../game/levels';
import { World, latLonToWorld, blocked, heightAt, regionAt, CURB } from '../game/world';
import { buildFar } from './far';
import { galataModel, maidenModel } from './landmarks';
import { carGeos, CAR_PART_COLORS } from './carshape';
import { furnitureOf, HALF } from '../game/furniture';
import { GRAFFITI_CELLS } from './textures';
import { addStreetLife, StreetWall } from './streetlife';
import { inside, obb, roofsOf } from '../game/roofs';
import { mulberry } from '../game/iso';
import { Buf, RGB, V3, rgb, scale, mixRGB, proto, mat } from './geom';
import { materials, Materials } from './materials';

// Builds the 3D town from the OpenStreetMap data of one district.
// Map x is east, map y is south; in 3D that is x east, y up, z south.

export interface City {
  group: THREE.Group;
  water: number[]; // sample points far out in the water, [x, z, ...], for boats
  murals: number[]; // where graffiti was painted: [x, z, normal x, normal z, ...]
  size: { w: number; h: number };
}

type MatKey = Exclude<keyof Materials, 'skyline' | 'blob'>;
const BLOCK = 200;

const hash = (i: number) => ((i * 2654435761) >>> 0) % 9973;
const UP: V3 = [0, 1, 0];
const DOWN: V3 = [0, -1, 0];

const CREAM = rgb('#f3e6cf');
const LEAD = rgb('#7d8994');
const STONE = rgb('#e8ddc9');
const EAVE = rgb('#5e4636');

interface Bufs { [k: string]: Buf }

export function buildCity(level: LevelDef, world: World): City {
  const data = world.data;
  const mats = materials();
  const blocks = new Map<string, Bufs>();
  const bufAt = (x: number, y: number, k: MatKey) => {
    const key = `${Math.floor(x / BLOCK)},${Math.floor(y / BLOCK)}`;
    let b = blocks.get(key);
    if (!b) blocks.set(key, (b = {}));
    return b[k] ?? (b[k] = new Buf());
  };

  // ---------------------------------------------------------------- buildings
  const red = data.pois.find((p) => p.n.includes('Fener Rum Lisesi'));
  const list = data.buildings.map((b) => ({ h: b[0], kind: b[1], ring: b[2], name: b[3] ?? '', wall: '' }));
  // the great landmarks get their own detailed models instead of the plain shapes from the map
  const models: { kind: 'galata' | 'maiden'; x: number; z: number }[] = [];
  if (level.id === 'uskudar') {
    const [kx, ky] = latLonToWorld(world, 41.02111, 29.00408);
    models.push({ kind: 'maiden', x: kx, z: ky });
    // the island's own buildings from the map would stand inside the model
    for (let i = list.length - 1; i >= 0; i--) {
      const r = list[i].ring;
      let sx = 0, sz = 0;
      for (let k = 0; k < r.length; k += 2) { sx += r[k]; sz += r[k + 1]; }
      if (Math.hypot(sx / (r.length / 2) - kx, sz / (r.length / 2) - ky) < 40) list.splice(i, 1);
    }
  }
  for (let i = list.length - 1; i >= 0; i--) {
    if (list[i].name !== 'Galata Kulesi') continue;
    const r = list[i].ring;
    let sx = 0, sz = 0;
    for (let k = 0; k < r.length; k += 2) { sx += r[k]; sz += r[k + 1]; }
    models.push({ kind: 'galata', x: sx / (r.length / 2), z: sz / (r.length / 2) });
    list.splice(i, 1);
  }
  // the ground: real heights inside the map, fading to sea level a few hundred metres outside it
  const Hin = (x: number, z: number) => heightAt(world, x, z);
  const Hout = (x: number, z: number) => {
    const ox = Math.max(0, -x, x - world.w), oz = Math.max(0, -z, z - world.h);
    const d = Math.hypot(ox, oz);
    if (d === 0) return Hin(x, z);
    const reg = regionAt(world, x, z);
    if (reg !== null) {
      // from the map's own edge to the heights of the wider city
      const t = Math.min(1, d / 200), k = t * t * (3 - 2 * t);
      return Hin(x, z) * (1 - k) + Math.max(0, reg) * k;
    }
    const t = Math.min(1, d / 260);
    return Hin(x, z) * (1 - t * t * (3 - 2 * t));
  };
  // A flat triangle laid over the ground: split until no edge is longer than `max`, then each corner
  // takes the height of the ground under it.
  const drape = (buf: Buf, a: [number, number], b: [number, number], c: [number, number], y: number, col: RGB,
    uv: (x: number, z: number) => [number, number], max = 9, H = Hin) => {
    const la = Math.hypot(b[0] - c[0], b[1] - c[1]), lb = Math.hypot(a[0] - c[0], a[1] - c[1]), lc = Math.hypot(a[0] - b[0], a[1] - b[1]);
    const m = Math.max(la, lb, lc);
    if (m > max) {
      if (m === lc) {
        const ab: [number, number] = [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2];
        drape(buf, a, ab, c, y, col, uv, max, H);
        drape(buf, ab, b, c, y, col, uv, max, H);
      } else if (m === la) {
        const bc: [number, number] = [(b[0] + c[0]) / 2, (b[1] + c[1]) / 2];
        drape(buf, a, b, bc, y, col, uv, max, H);
        drape(buf, a, bc, c, y, col, uv, max, H);
      } else {
        const ac: [number, number] = [(a[0] + c[0]) / 2, (a[1] + c[1]) / 2];
        drape(buf, a, b, ac, y, col, uv, max, H);
        drape(buf, ac, b, c, y, col, uv, max, H);
      }
      return;
    }
    const A: V3 = [a[0], H(a[0], a[1]) + y, a[1]], B: V3 = [b[0], H(b[0], b[1]) + y, b[1]], C: V3 = [c[0], H(c[0], c[1]) + y, c[1]];
    const ux = B[0] - A[0], uy = B[1] - A[1], uz = B[2] - A[2], vx = C[0] - A[0], vy = C[1] - A[1], vz = C[2] - A[2];
    let nx = uy * vz - uz * vy, ny = uz * vx - ux * vz, nz = ux * vy - uy * vx;
    if (ny < 0) { nx = -nx; ny = -ny; nz = -nz; }
    const l = Math.hypot(nx, ny, nz) || 1;
    buf.tri(A, B, C, [nx / l, ny / l, nz / l], col, [uv(a[0], a[1]), uv(b[0], b[1]), uv(c[0], c[1])]);
  };
  // an upright strip along the ground, from `y0` to `y1` above it, cut into pieces that follow the slope
  const wallStrip = (buf: Buf, ax: number, az: number, bx: number, bz: number, y0: number, y1: number, n: V3, col: RGB) => {
    const len = Math.hypot(bx - ax, bz - az);
    const k = Math.max(1, Math.ceil(len / 6));
    for (let i = 0; i < k; i++) {
      const x0 = ax + ((bx - ax) * i) / k, z0 = az + ((bz - az) * i) / k, x1 = ax + ((bx - ax) * (i + 1)) / k, z1 = az + ((bz - az) * (i + 1)) / k;
      const h0 = Hin(x0, z0), h1 = Hin(x1, z1);
      buf.quad([x0, h0 + y0, z0], [x1, h1 + y0, z1], [x1, h1 + y1, z1], [x0, h0 + y1, z0], n, col);
    }
  };
  const grnd = mulberry(level.seed * 13 + 1);
  const graffiti = new Buf();
  let graffitiCount = 0;
  const murals: number[] = [];

  const streetWalls: StreetWall[] = []; // walls that face a street, for balconies, awnings and laundry
  const palette = level.walls.map((w) => mixRGB(rgb(w), CREAM, 0.3));
  const roofs = level.roofs.map((r) => rgb(r));

  list.forEach((b, idx) => {
    const r = b.ring;
    const n = r.length / 2;
    if (n < 3) return;
    let area2 = 0, cx = 0, cy = 0;
    for (let i = 0; i < n; i++) {
      const j = (i + 1) % n;
      area2 += r[i * 2] * r[j * 2 + 1] - r[j * 2] * r[i * 2 + 1];
      cx += r[i * 2];
      cy += r[i * 2 + 1];
    }
    cx /= n;
    cy /= n;
    const area = Math.abs(area2 / 2);
    const rnd = mulberry(hash(idx) + 17);
    let { h, kind } = b;
    let wall = b.wall ? rgb(b.wall) : palette[hash(idx) % palette.length];
    wall = scale(wall, 0.94 + rnd() * 0.1);
    let roofC = roofs[hash(idx + 7) % roofs.length];
    let wallMat: MatKey = 'facade';
    let pitched = true;
    let dome = 0;
    if (kind === 'mosque') {
      wall = STONE;
      wallMat = 'stone';
      pitched = false;
      h = Math.max(h, area > 1500 ? 16 : 9);
    } else if (kind === 'church' || kind === 'synagogue') {
      wall = rgb('#dccab0');
      wallMat = 'stone';
      roofC = rgb('#a8472f');
    } else if (kind === 'tower') {
      wall = b.wall ? rgb(b.wall) : rgb('#c9b18a');
      wallMat = 'stone';
      pitched = false;
    } else if (kind === 'school') {
      wall = rgb('#e2cfb2');
    }
    if (red && inside(red.x, red.y, r)) {
      wall = rgb('#a9452f');
      roofC = rgb('#7d2a1d');
      wallMat = 'stone';
      h = Math.max(h, 18);
      dome = Math.sqrt(area) * 0.14;
    }
    if (area > 2600 || h > 26) pitched = false;

    const sgn = area2 > 0 ? 1 : -1;
    const B = (k: MatKey) => bufAt(cx, cy, k);
    // the building stands on the lowest point of its plot; uphill its walls go into the ground
    let low = Hin(cx, cy);
    for (let i = 0; i < n; i++) low = Math.min(low, Hin(r[i * 2], r[i * 2 + 1]));
    Buf.lift = low - 0.2;
    const gH = wallMat === 'stone' ? 0 : Math.min(h, 3.6);
    const dark = scale(wall, 0.72), mid = scale(wall, 0.92);

    // walls
    let best = -1, bestLen = 0;
    for (let i = 0; i < n; i++) {
      const ax = r[i * 2], ay = r[i * 2 + 1];
      const j = (i + 1) % n;
      const bx = r[j * 2], by = r[j * 2 + 1];
      const ex = bx - ax, ey = by - ay;
      const len = Math.hypot(ex, ey);
      if (len < 0.05) continue;
      const nx = (sgn * ey) / len, ny = (-sgn * ex) / len;
      const N: V3 = [nx, 0, ny];
      const A0: V3 = [ax, 0, ay], B0: V3 = [bx, 0, by];
      const short = len < 2;
      if (wallMat === 'stone') {
        const u = short ? 0.2 * (len / 3) : Math.max(1, Math.round(len / 3));
        const v = Math.max(1, Math.round(h / 4));
        B('stone').quad(A0, B0, [bx, h, by], [ax, h, ay], N, [dark, dark, wall, wall], [[0, 0], [u, 0], [u, v], [0, v]]);
        continue;
      }
      // ground floor: a shop window and a door per two bays
      const ug = short ? 0.12 * (len / 5.2) : Math.max(1, Math.round(len / 5.2));
      const vg = gH / 3.6;
      B('ground').quad(A0, B0, [bx, gH, by], [ax, gH, ay], N, [dark, dark, mid, mid], [[0, 0], [ug, 0], [ug, vg], [0, vg]]);
      // now and then a piece of graffiti on a street-facing ground floor
      if (len >= 3.4 && kind === 'house' && graffitiCount < 260 && grnd() < 0.14) {
        const mx = (ax + bx) / 2, my = (ay + by) / 2;
        if (!blocked(world, mx + nx * 2, my + ny * 2)) {
          graffitiCount++;
          murals.push(mx, my, nx, ny);
          const cell = Math.floor(grnd() * GRAFFITI_CELLS);
          const gw = Math.min(len - 0.6, 2.4 + grnd() * 1.4), gh2 = gw / 2;
          const ux = (bx - ax) / len, uy = (by - ay) / len;
          const t0 = 0.3 + grnd() * (len - 0.6 - gw);
          // its bottom sits just above the ground where it is painted
          const g0 = Hin(ax + ux * t0, ay + uy * t0), g1 = Hin(ax + ux * (t0 + gw), ay + uy * (t0 + gw));
          const base = Math.max(g0, g1) - Buf.lift + 0.35;
          const o = 0.03;
          const u0 = (cell % 4) / 4, v0 = cell < 4 ? 0.5 : 0, u1 = u0 + 0.25, v1 = v0 + 0.5;
          graffiti.quad(
            [ax + ux * t0 + nx * o, base, ay + uy * t0 + ny * o], [ax + ux * (t0 + gw) + nx * o, base, ay + uy * (t0 + gw) + ny * o],
            [ax + ux * (t0 + gw) + nx * o, base + gh2, ay + uy * (t0 + gw) + ny * o], [ax + ux * t0 + nx * o, base + gh2, ay + uy * t0 + ny * o],
            N, [1, 1, 1], [[u0, v0], [u1, v0], [u1, v1], [u0, v1]]);
        }
      }
      if (kind === 'house' && len >= 2.4 && !blocked(world, (ax + bx) / 2 + nx * 1.5, (ay + by) / 2 + ny * 1.5))
        streetWalls.push({ ax, ay, bx, by, nx, ny, len, gH, h, lift: Buf.lift, wall });
      if (h > gH + 0.5) {
        const floors = Math.max(1, Math.round((h - gH) / 3));
        const uu = short ? 0.25 * (len / 2.6) : Math.max(1, Math.round(len / 2.6));
        B('facade').quad([ax, gH, ay], [bx, gH, by], [bx, h, by], [ax, h, ay], N, [mid, mid, wall, wall], [[0, 0], [uu, 0], [uu, floors], [0, floors]]);
      }
      if (len > bestLen && len >= 5 && h >= 7.5 && kind === 'house') {
        const mx = (ax + bx) / 2, my = (ay + by) / 2;
        if (!blocked(world, mx + nx * 2.5, my + ny * 2.5) && !blocked(world, mx + nx * 4, my + ny * 4)) {
          best = i;
          bestLen = len;
        }
      }
    }

    // a cumba: the wooden bay window that hangs over the street
    if (best >= 0 && rnd() < 0.6) {
      const i = best, j = (i + 1) % n;
      const ax = r[i * 2], ay = r[i * 2 + 1], bx = r[j * 2], by = r[j * 2 + 1];
      const len = Math.hypot(bx - ax, by - ay);
      const ux = (bx - ax) / len, uy = (by - ay) / len;
      const nx = sgn * uy, ny = -sgn * ux;
      const w = Math.min(len * 0.62, 2.6 * Math.max(1, Math.round((len * 0.5) / 2.6)));
      const t0 = (len - w) / 2, dep = 0.75;
      const z0 = gH + 0.4, z1 = Math.min(h - 0.25, gH + 0.4 + 3 * Math.max(1, Math.floor((h - gH - 0.6) / 3)));
      const p = (t: number, o: number, z: number): V3 => [ax + ux * t + nx * o, z, ay + uy * t + ny * o];
      const fl = Math.max(1, Math.round((z1 - z0) / 3));
      const bays = Math.max(1, Math.round(w / 2.6));
      const cw = scale(wall, 1.03);
      B('facade').quad(p(t0, dep, z0), p(t0 + w, dep, z0), p(t0 + w, dep, z1), p(t0, dep, z1), [nx, 0, ny], cw,
        [[0, 0], [bays, 0], [bays, fl], [0, fl]]);
      for (const [t, s] of [[t0, -1], [t0 + w, 1]] as const) {
        B('facade').quad(p(t, 0, z0), p(t, dep, z0), p(t, dep, z1), p(t, 0, z1), [ux * s, 0, uy * s], scale(cw, 0.9),
          [[0, 0], [0.24, 0], [0.24, fl], [0, fl]]);
      }
      B('plain').quad(p(t0, 0, z0), p(t0 + w, 0, z0), p(t0 + w, dep, z0), p(t0, dep, z0), DOWN, scale(wall, 0.55));
      // a small tiled roof sloping down from the wall
      const rz = z1 + 0.35;
      const sn = [nx * 0.4, 0.92, ny * 0.4] as V3;
      B('tiles').quad(p(t0 - 0.15, 0, rz), p(t0 + w + 0.15, 0, rz), p(t0 + w + 0.15, dep + 0.2, z1 - 0.05), p(t0 - 0.15, dep + 0.2, z1 - 0.05), sn, roofC,
        [[0, 0], [w / 1.6, 0], [w / 1.6, 0.6], [0, 0.6]]);
      for (const [t, s] of [[t0 - 0.15, -1], [t0 + w + 0.15, 1]] as const) {
        B('plain').tri(p(t, 0, rz), p(t, 0, z1 - 0.05), p(t, dep + 0.2, z1 - 0.05), [ux * s, 0, uy * s], scale(roofC, 0.6));
      }
    }

    // roof
    const box = obb(r);
    const rect = area / (4 * box.a * box.b);
    if (pitched && rect > 0.7 && box.b > 1.2) {
      const e = 0.45;
      const L = box.a + e, W = box.b + e;
      const rise = W * 0.55;
      const y0 = h - 0.1, y1 = y0 + rise;
      const { ux, uy } = box;
      const vx = -uy, vy = ux;
      const P = (a: number, bb: number, y: number): V3 => [box.cx + ux * a + vx * bb, y, box.cy + uy * a + vy * bb];
      const ridge = Math.max(0, L - W);
      const slope = Math.hypot(W, rise) / 1.6;
      const T = 1 / 1.6;
      const nl = Math.hypot(rise, W);
      // two long sides
      for (const s of [1, -1]) {
        const nn: V3 = [(vx * s * rise) / nl, W / nl, (vy * s * rise) / nl];
        B('tiles').quad(P(-L, W * s, y0), P(L, W * s, y0), P(ridge, 0, y1), P(-ridge, 0, y1), nn, roofC,
          [[-L * T, 0], [L * T, 0], [ridge * T, slope], [-ridge * T, slope]]);
      }
      // two hipped ends
      for (const s of [1, -1]) {
        const nn: V3 = [(ux * s * rise) / nl, W / nl, (uy * s * rise) / nl];
        B('tiles').tri(P(L * s, -W, y0), P(L * s, W, y0), P(ridge * s, 0, y1), nn, scale(roofC, 0.93),
          [[-W * T, 0], [W * T, 0], [0, slope]]);
      }
      B('plain').quad(P(-L, -W, y0), P(L, -W, y0), P(L, W, y0), P(-L, W, y0), DOWN, EAVE);
      // chimney
      if (rnd() < 0.45 && box.a > 3) {
        const ca = (rnd() - 0.5) * ridge * 1.4, cb = (rnd() - 0.5) * W * 0.5;
        const [x, , z] = P(ca, cb, 0);
        const top = y1 + 0.7;
        const hh = top - y0;
        B('plain').add(proto('box', () => new THREE.BoxGeometry(1, 1, 1)), mat(x, y0 + hh / 2, z, 0.55, hh, 0.55, Math.atan2(-uy, ux)), scale(wall, 0.85));
        B('plain').add(proto('box', () => new THREE.BoxGeometry(1, 1, 1)), mat(x, top + 0.05, z, 0.75, 0.12, 0.75, Math.atan2(-uy, ux)), rgb('#6b5a50'));
      }
    } else {
      // flat roof
      const contour: THREE.Vector2[] = [];
      for (let i = 0; i < n; i++) contour.push(new THREE.Vector2(r[i * 2], r[i * 2 + 1]));
      const tris = THREE.ShapeUtils.triangulateShape(contour, []);
      const top = kind === 'mosque' ? STONE : kind === 'tower' ? scale(wall, 0.9) : rgb(rnd() < 0.5 ? '#d4cbbd' : '#c9bfb1');
      for (const [a, bb, c] of tris) {
        B('plain').tri([contour[a].x, h, contour[a].y], [contour[bb].x, h, contour[bb].y], [contour[c].x, h, contour[c].y], UP, top);
      }
      // a thin parapet edge so flat tops do not look cut off
      for (let i = 0; i < n; i++) {
        const j = (i + 1) % n;
        const ax = r[i * 2], ay = r[i * 2 + 1], bx = r[j * 2], by = r[j * 2 + 1];
        const len = Math.hypot(bx - ax, by - ay);
        if (len < 0.05) continue;
        const nx = (sgn * (by - ay)) / len, ny = (-sgn * (bx - ax)) / len;
        B('plain').quad([ax, h, ay], [bx, h, by], [bx, h + 0.35, by], [ax, h + 0.35, ay], [nx, 0, ny], scale(top, 1.05));
      }
    }

    // domes and minarets
    const plain = B('plain');
    const addDome = (x: number, z: number, y: number, rd: number) => {
      plain.add(proto('drum', () => new THREE.CylinderGeometry(1, 1, 1, 20, 1, true)), mat(x, y + rd * 0.17, z, rd * 1.02, rd * 0.34, rd * 1.02), STONE);
      plain.add(proto('dome', () => new THREE.SphereGeometry(1, 20, 8, 0, Math.PI * 2, 0, Math.PI / 2)), mat(x, y + rd * 0.34, z, rd, rd * 0.95, rd), LEAD);
      plain.add(proto('fin', () => new THREE.CylinderGeometry(0.08, 0.12, 1, 6)), mat(x, y + rd * 1.29 + 0.6, z, 1, 1.2, 1), rgb('#d9b25a'));
      plain.add(proto('ball', () => new THREE.SphereGeometry(1, 8, 6)), mat(x, y + rd * 1.29 + 1.3, z, 0.22, 0.22, 0.22), rgb('#d9b25a'));
    };
    if (kind === 'mosque' && area > 60) {
      const rd = Math.min(Math.sqrt(area) * 0.3, 17);
      if (area > 2000) {
        for (const [ox, oy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) addDome(cx + ox * rd * 1.05, cy + oy * rd * 1.05, h, rd * 0.55);
      }
      addDome(cx, cy, h + (area > 2000 ? rd * 0.25 : 0), rd);
      const count = b.name === 'Sultan Ahmet Camii' ? 6 : b.name === 'Ayasofya' ? 4 : area > 1500 ? 2 : area > 150 ? 1 : 0;
      const mh = area > 3000 ? 48 : area > 800 ? 34 : 24;
      for (let s = 0; s < count; s++) {
        let bi = -1, bd = -1;
        for (let i = 0; i < n; i++) {
          const a = (Math.atan2(r[i * 2 + 1] - cy, r[i * 2] - cx) + Math.PI * 2) % (Math.PI * 2);
          if (Math.floor((a / (Math.PI * 2)) * count) !== s) continue;
          const d = Math.hypot(r[i * 2] - cx, r[i * 2 + 1] - cy);
          if (d > bd) {
            bd = d;
            bi = i;
          }
        }
        if (bi < 0) continue;
        const x = r[bi * 2], z = r[bi * 2 + 1];
        const rr = mh > 40 ? 1.5 : 1.15;
        plain.add(proto('box', () => new THREE.BoxGeometry(1, 1, 1)), mat(x, h * 0.35, z, rr * 2.6, h * 0.7, rr * 2.6), STONE);
        plain.add(proto('shaft', () => new THREE.CylinderGeometry(1, 1, 1, 10)), mat(x, mh / 2, z, rr, mh, rr), rgb('#efe6d6'));
        for (const f of mh > 40 ? [0.55, 0.72, 0.86] : [0.78]) {
          plain.add(proto('balc', () => new THREE.CylinderGeometry(1, 0.85, 1, 12)), mat(x, mh * f, z, rr * 1.55, 0.55, rr * 1.55), rgb('#ddd2bf'));
        }
        plain.add(proto('cone', () => new THREE.ConeGeometry(1, 1, 10)), mat(x, mh + rr * 2.6, z, rr * 1.08, rr * 5.2, rr * 1.08), LEAD);
        plain.add(proto('fin', () => new THREE.CylinderGeometry(0.08, 0.12, 1, 6)), mat(x, mh + rr * 5.2 + 0.6, z, 1, 1.2, 1), rgb('#d9b25a'));
      }
    }
    if (dome) addDome(cx, cy, h, dome);
    if (kind === 'tower') {
      const rr = Math.sqrt(area / Math.PI);
      plain.add(proto('cone', () => new THREE.ConeGeometry(1, 1, 10)), mat(cx, h + rr * 0.85, cy, rr * 1.18, rr * 1.7, rr * 1.18), rgb('#5b6470'));
    }
    Buf.lift = 0;
  });
  Buf.lift = 0;


  // balconies, flower boxes, awnings, laundry and cables on the street-facing walls
  // in their own per-block meshes, so the stage skips them when they are far
  const lifeBufs = new Map<string, Buf>();
  const lifeAt = (x: number, y: number) => {
    const key = `${Math.floor(x / BLOCK)},${Math.floor(y / BLOCK)}`;
    let b = lifeBufs.get(key);
    if (!b) lifeBufs.set(key, (b = new Buf()));
    return b;
  };
  addStreetLife(streetWalls, lifeAt, Hin, (x, y) => blocked(world, x, y), level.id.length * 97 + data.buildings.length);

  // drainpipes and vines the cat climbs to the roofs
  {
    const PIPE = rgb('#5b5f5a'), COPPER = rgb('#8c6a4c'), STEM = rgb('#5a4a32');
    const LEAF = [rgb('#3f6e2c'), rgb('#4f7f34'), rgb('#36602a'), rgb('#5d8c3a'), rgb('#6e9a40')];
    const crnd = mulberry(level.seed * 41 + 3);
    const cyl = proto('pipe', () => new THREE.CylinderGeometry(1, 1, 1, 6, 1, true));
    // a flat diamond facing out of the wall (local +x)
    const ball = proto('leaf', () => {
      const g = new THREE.BufferGeometry();
      g.setAttribute('position', new THREE.Float32BufferAttribute([0, -1, 0, 0, 1, 0, 0, 0, 1, 0, -1, 0, 0, 0, -1, 0, 1, 0], 3));
      g.setAttribute('normal', new THREE.Float32BufferAttribute(Array.from({ length: 6 }, () => [1, 0, 0]).flat(), 3));
      return g;
    });
    const box = proto('box', () => new THREE.BoxGeometry(1, 1, 1));
    for (const c of roofsOf(world).climbs) {
      const b = lifeAt(c.x, c.y);
      const px = c.x + c.nx * 0.09, py = c.y + c.ny * 0.09;
      const h = c.top - c.bottom + 0.15;
      const ry = Math.atan2(-c.ny, c.nx);
      if (!c.ivy) {
        const col = crnd() < 0.3 ? COPPER : PIPE;
        b.add(cyl, mat(px, c.bottom + h / 2, py, 0.065, h, 0.065), col);
        // the shoe at the foot and the brackets holding it to the wall
        b.add(cyl, mat(px + c.nx * 0.06, c.bottom + 0.1, py + c.ny * 0.06, 0.08, 0.2, 0.08, 0, 0, 0.5), col);
        for (let y = 1.4; y < h - 0.3; y += 1.8) b.add(box, mat(px - c.nx * 0.05, c.bottom + y, py - c.ny * 0.05, 0.1, 0.05, 0.16, ry), scale(col, 0.8));
        // the gutter it drains along the eaves
        b.add(box, mat(px - c.nx * 0.02, c.top + 0.02, py - c.ny * 0.02, 0.18, 0.12, 2.4, ry), scale(col, 0.9));
      } else {
        // an old vine: a twisting stem and clumps of leaves all the way up
        b.add(cyl, mat(px, c.bottom + h / 2, py, 0.05, h, 0.05), STEM);
        // small leaves lying flat on the wall, spreading wider toward the bottom
        const ux = -c.ny, uy = c.nx;
        for (let y = 0.15; y < h + 0.15; y += 0.1) {
          const spread = 0.25 + 0.45 * Math.max(0, 1 - y / h);
          const side = (crnd() - 0.5) * 2 * spread;
          const s = 0.14 + crnd() * 0.11;
          const o = 0.05 + crnd() * 0.06;
          b.add(ball, mat(px + ux * side + c.nx * o, c.bottom + y, py + uy * side + c.ny * o, s * 0.35, s, s * 1.25, ry, 0, (crnd() - 0.5) * 1.2),
            LEAF[Math.floor(crnd() * LEAF.length)]);
        }
      }
    }
  }

  // ---------------------------------------------------------------- ground
  const { size, cols, cells } = data.ground;
  type Layer = { mat: MatKey; y: number; col: RGB; uv: number };
  const LAYER: Record<string, Layer> = {
    // layers sit a few centimetres apart so they do not flicker against each other far away
    water: { mat: 'water', y: 0.05, col: rgb('#ffffff'), uv: 0 },
    green: { mat: 'plain', y: 0.07, col: rgb('#86a85e'), uv: 0 },
    pitch: { mat: 'plain', y: 0.09, col: rgb('#6f9a4e'), uv: 0 },
    // as on a map: grey asphalt roads, paved squares and footpaths, stone steps
    plaza: { mat: 'paving', y: 0.11, col: rgb('#ddd4c4'), uv: 2 },
    path: { mat: 'paving', y: 0.13, col: rgb('#d6ccba'), uv: 1.6 },
    street: { mat: 'asphalt', y: 0.15, col: rgb('#7b7672'), uv: 4 },
    steps: { mat: 'cobble', y: 0.17, col: rgb('#d6cab4'), uv: 1 },
    main: { mat: 'asphalt', y: 0.19, col: rgb('#66625f'), uv: 4 },
    walk: { mat: 'paving', y: 0.15 + CURB, col: rgb('#d9d3c8'), uv: 1.6 },
  };
  const KERB = rgb('#bdb6ab');
  const QUAY = rgb('#cdbfa5');
  cells.forEach((cell, ci) => {
    const x0 = (ci % cols) * size, y0 = Math.floor(ci / cols) * size;
    for (const k of Object.keys(LAYER)) {
      const polys = cell[k];
      if (!polys) continue;
      const L = LAYER[k];
      const buf = bufAt(x0 + 1, y0 + 1, L.mat);
      for (const rings of polys) {
        if (!rings.length || rings[0].length < 6) continue;
        const toV = (ring: number[]) => {
          const out: THREE.Vector2[] = [];
          for (let i = 0; i < ring.length; i += 2) out.push(new THREE.Vector2(ring[i], ring[i + 1]));
          if (out.length > 1 && out[0].equals(out[out.length - 1])) out.pop();
          return out;
        };
        const contour = toV(rings[0]);
        const holes = rings.slice(1).map(toV).filter((h) => h.length >= 3);
        const all = contour.concat(...holes);
        let tris: number[][] = [];
        try {
          tris = THREE.ShapeUtils.triangulateShape(contour, holes);
        } catch {
          tris = [];
        }
        const uv = (x: number, z: number): [number, number] => (L.uv ? [x / L.uv, z / L.uv] : [0, 0]);
        for (const [a, b, c] of tris) {
          if (k === 'water') {
            const wuv = (p: THREE.Vector2): [number, number] => [p.x / 32, p.y / 32];
            buf.tri([all[a].x, L.y, all[a].y], [all[b].x, L.y, all[b].y], [all[c].x, L.y, all[c].y], UP, L.col, [wuv(all[a]), wuv(all[b]), wuv(all[c])]);
            continue;
          }
          drape(buf, [all[a].x, all[a].y], [all[b].x, all[b].y], [all[c].x, all[c].y], L.y, L.col, uv);
        }
        if (k === 'walk') {
          // the kerb: the pavement's edge drops down to the road
          const onEdge = (x: number, y: number) =>
            Math.abs(x - x0) < 0.5 || Math.abs(x - x0 - size) < 0.5 || Math.abs(y - y0) < 0.5 || Math.abs(y - y0 - size) < 0.5;
          const kb = bufAt(x0 + 1, y0 + 1, 'plain');
          rings.forEach((ring, ri) => {
            let a2 = 0;
            const m = ring.length / 2;
            for (let i = 0; i < m; i++) {
              const j = (i + 1) % m;
              a2 += ring[i * 2] * ring[j * 2 + 1] - ring[j * 2] * ring[i * 2 + 1];
            }
            const sg = (a2 > 0 ? 1 : -1) * (ri === 0 ? 1 : -1);
            for (let i = 0; i < m; i++) {
              const j = (i + 1) % m;
              const ax = ring[i * 2], ay = ring[i * 2 + 1], bx = ring[j * 2], by = ring[j * 2 + 1];
              const len = Math.hypot(bx - ax, by - ay);
              if (len < 0.05 || (onEdge(ax, ay) && onEdge(bx, by))) continue;
              // outward normal, away from the pavement
              const nx = (sg * (by - ay)) / len, ny = (-sg * (bx - ax)) / len;
              if (blocked(world, (ax + bx) / 2 + nx * 0.5, (ay + by) / 2 + ny * 0.5)) continue; // against a house
              wallStrip(kb, ax, ay, bx, by, 0.1, L.y, [nx, 0, ny], KERB);
            }
          });
        }
        if (k === 'water') {
          // a stone quay along the shore, on the land side
          const quay = bufAt(x0 + 1, y0 + 1, 'plain');
          rings.forEach((ring, ri) => {
            let a2 = 0;
            const m = ring.length / 2;
            for (let i = 0; i < m; i++) {
              const j = (i + 1) % m;
              a2 += ring[i * 2] * ring[j * 2 + 1] - ring[j * 2] * ring[i * 2 + 1];
            }
            const s = (a2 > 0 ? 1 : -1) * (ri === 0 ? 1 : -1);
            const onEdge = (x: number, y: number) =>
              Math.abs(x - x0) < 0.5 || Math.abs(x - x0 - size) < 0.5 || Math.abs(y - y0) < 0.5 || Math.abs(y - y0 - size) < 0.5;
            for (let i = 0; i < m; i++) {
              const j = (i + 1) % m;
              const ax = ring[i * 2], ay = ring[i * 2 + 1], bx = ring[j * 2], by = ring[j * 2 + 1];
              const len = Math.hypot(bx - ax, by - ay);
              if (len < 0.05 || (onEdge(ax, ay) && onEdge(bx, by))) continue;
              const nx = (s * (by - ay)) / len, ny = (-s * (bx - ax)) / len;
              const w = 1.1;
              const ha = Hin(ax, ay), hb = Hin(bx, by), hc = Hin(bx + nx * w, by + ny * w), hd = Hin(ax + nx * w, ay + ny * w);
              quay.quad([ax, ha + 0.22, ay], [bx, hb + 0.22, by], [bx + nx * w, hc + 0.22, by + ny * w], [ax + nx * w, hd + 0.22, ay + ny * w], UP, QUAY);
              quay.quad([ax, -0.6, ay], [bx, -0.6, by], [bx, hb + 0.22, by], [ax, ha + 0.22, ay], [-nx, 0, -ny], scale(QUAY, 0.7));
            }
          });
        }
      }
    }
  });

  // dashed centre lines on the main roads
  const DASH = rgb('#f1ece0');
  for (const [cls, pts] of data.roads) {
    if (cls !== 'main') continue;
    let carry = 0;
    for (let i = 0; i + 3 < pts.length; i += 2) {
      const ax = pts[i], ay = pts[i + 1], bx = pts[i + 2], by = pts[i + 3];
      const len = Math.hypot(bx - ax, by - ay);
      if (len < 0.01) continue;
      const ux = (bx - ax) / len, uy = (by - ay) / len;
      for (let t = carry; t < len; t += 3.8) {
        const t1 = Math.min(len, t + 1.6);
        const px = -uy * 0.08, py = ux * 0.08;
        const h0 = Hin(ax + ux * t, ay + uy * t) + 0.21, h1 = Hin(ax + ux * t1, ay + uy * t1) + 0.21;
        bufAt(ax, ay, 'plain').quad(
          [ax + ux * t + px, h0, ay + uy * t + py], [ax + ux * t1 + px, h1, ay + uy * t1 + py],
          [ax + ux * t1 - px, h1, ay + uy * t1 - py], [ax + ux * t - px, h0, ay + uy * t - py], UP, DASH);
        carry = t + 3.8 - len;
      }
    }
  }

  // ---------------------------------------------------------------- beyond the map
  const W = world.w, H = world.h;
  const isWater = (x: number, y: number) => {
    const c = Math.min(cols - 1, Math.max(0, Math.floor(x / size)));
    const rr = Math.min(data.ground.rows - 1, Math.max(0, Math.floor(y / size)));
    const polys = cells[rr * cols + c]?.water;
    return !!polys && polys.some((rings) => inside(x, y, rings[0]) && !rings.slice(1).some((hole) => inside(x, y, hole)));
  };
  // each side of the map is cut into pieces; a piece whose edge is mostly water continues as open water
  const SEG = 8;
  const segWater = (f: (t: number) => [number, number]) =>
    Array.from({ length: SEG }, (_, k) => {
      let n = 0;
      for (let i = 0; i < 12; i++) {
        const [x, y] = f((k + (i + 0.5) / 12) / SEG);
        if (isWater(x, y)) n++;
      }
      return n > 6;
    });
  const sides = {
    n: segWater((t) => [t * W, 3]),
    s: segWater((t) => [t * W, H - 3]),
    w: segWater((t) => [3, t * H]),
    e: segWater((t) => [W - 3, t * H]),
  };
  const outWater = (x: number, z: number) => {
    const reg = regionAt(world, x, z);
    if (reg !== null && (x < 0 || z < 0 || x > W || z > H)) return reg <= 0.4;
    const cx = Math.max(0, Math.min(W - 0.01, x)), cz = Math.max(0, Math.min(H - 0.01, z));
    const sx = Math.floor((cx / W) * SEG), sz = Math.floor((cz / H) * SEG);
    return (z < 0 && sides.n[sx]) || (z > H && sides.s[sx]) || (x < 0 && sides.w[sz]) || (x > W && sides.e[sz]);
  };
  const FAR = 2500;
  const LAND_OUT = rgb('#d8c9ad');
  const outer = new Buf();
  const oq = (x0: number, z0: number, x1: number, z1: number, y: number, col: RGB, b: Buf) =>
    b.quad([x0, y, z0], [x1, y, z0], [x1, y, z1], [x0, y, z1], UP, col, [[x0 / 2, z0 / 2], [x1 / 2, z0 / 2], [x1 / 2, z1 / 2], [x0 / 2, z1 / 2]]);
  const NEAR = 300;
  if (!world.region) {
    oq(-FAR, -FAR, W + FAR, -NEAR, -0.12, LAND_OUT, outer);
    oq(-FAR, H + NEAR, W + FAR, H + FAR, -0.12, LAND_OUT, outer);
    oq(-FAR, -NEAR, -NEAR, H + NEAR, -0.12, LAND_OUT, outer);
    oq(W + NEAR, -NEAR, W + FAR, H + NEAR, -0.12, LAND_OUT, outer);
  }
  // near the map the land rises and falls with the ground inside it
  const BASE = rgb('#c9c4ba'); // light concrete grey, as the blank blocks on a map
  const ouv = (x: number, z: number): [number, number] => [x / 6, z / 6];
  for (let gx = -NEAR; gx < W + NEAR; gx += 20) {
    for (let gz = -NEAR; gz < H + NEAR; gz += 20) {
      const x1 = Math.min(gx + 20, W + NEAR), z1 = Math.min(gz + 20, H + NEAR);
      const inMap = gx >= 0 && z1 <= H && x1 <= W && gz >= 0;
      if (!inMap && outWater((gx + x1) / 2, (gz + z1) / 2)) continue;
      const y = inMap ? 0 : -0.12;
      const col = inMap ? BASE : LAND_OUT;
      drape(outer, [gx, gz], [x1, gz], [x1, z1], y, col, ouv, 30, Hout);
      drape(outer, [gx, gz], [x1, z1], [gx, z1], y, col, ouv, 30, Hout);
    }
  }
  const outerWater = new Buf();
  const WHITE = rgb('#ffffff');
  if (!world.region) {
    for (let k = 0; k < SEG; k++) {
      const x0 = (k / SEG) * W, x1 = ((k + 1) / SEG) * W, z0 = (k / SEG) * H, z1 = ((k + 1) / SEG) * H;
      if (sides.n[k]) oq(x0, -FAR, x1, 0, 0.05, WHITE, outerWater);
      if (sides.s[k]) oq(x0, H, x1, H + FAR, 0.05, WHITE, outerWater);
      if (sides.w[k]) oq(-FAR, z0, 0, z1, 0.05, WHITE, outerWater);
      if (sides.e[k]) oq(W, z0, W + FAR, z1, 0.05, WHITE, outerWater);
    }
    // corners next to open water on both sides
    if (sides.n[0] && sides.w[0]) oq(-FAR, -FAR, 0, 0, 0.05, WHITE, outerWater);
    if (sides.n[SEG - 1] && sides.e[0]) oq(W, -FAR, W + FAR, 0, 0.05, WHITE, outerWater);
    if (sides.s[0] && sides.w[SEG - 1]) oq(-FAR, H, 0, H + FAR, 0.05, WHITE, outerWater);
    if (sides.s[SEG - 1] && sides.e[SEG - 1]) oq(W, H, W + FAR, H + FAR, 0.05, WHITE, outerWater);
  }

  // made-up houses past the edges of the map on the land sides, so the town does not just stop
  const filler = { tiles: new Buf(), facade: new Buf(), ground: new Buf(), plain: new Buf() };
  const frnd = mulberry(level.seed * 31 + 7);
  const fillHouse = (x: number, z: number, rot: number) => {
    Buf.lift = Hout(x, z) - 0.3;
    const a = 3.5 + frnd() * 2.5, bb = 3 + frnd() * 1.8;
    const h = 3.6 + 3 * (1 + Math.floor(frnd() * 3));
    const ux = Math.cos(rot), uy = Math.sin(rot);
    const vx = -uy, vy = ux;
    const C = (s: number, t: number): [number, number] => [x + ux * a * s + vx * bb * t, z + uy * a * s + vy * bb * t];
    const corners = [C(-1, -1), C(1, -1), C(1, 1), C(-1, 1)];
    const wall = scale(palette[Math.floor(frnd() * palette.length)], 0.95);
    const roofC = roofs[Math.floor(frnd() * roofs.length)];
    for (let i = 0; i < 4; i++) {
      const [ax, ay] = corners[i], [bx, by] = corners[(i + 1) % 4];
      const len = Math.hypot(bx - ax, by - ay);
      const N: V3 = [(by - ay) / len, 0, -(bx - ax) / len];
      const ug = Math.max(1, Math.round(len / 5.2)), uu = Math.max(1, Math.round(len / 2.6)), fl = Math.round((h - 3.6) / 3);
      filler.ground.quad([ax, -0.15, ay], [bx, -0.15, by], [bx, 3.6, by], [ax, 3.6, ay], N, scale(wall, 0.8), [[0, 0], [ug, 0], [ug, 1], [0, 1]]);
      filler.facade.quad([ax, 3.6, ay], [bx, 3.6, by], [bx, h, by], [ax, h, ay], N, wall, [[0, 0], [uu, 0], [uu, fl], [0, fl]]);
    }
    const L = a + 0.4, Wd = bb + 0.4, rise = Wd * 0.55, y0 = h - 0.1, y1 = y0 + rise, ridge = Math.max(0, L - Wd);
    const P = (s: number, t: number, y: number): V3 => [x + ux * s + vx * t, y, z + uy * s + vy * t];
    const nl = Math.hypot(rise, Wd);
    for (const s of [1, -1]) {
      filler.tiles.quad(P(-L, Wd * s, y0), P(L, Wd * s, y0), P(ridge, 0, y1), P(-ridge, 0, y1), [(vx * s * rise) / nl, Wd / nl, (vy * s * rise) / nl], roofC,
        [[-L / 1.6, 0], [L / 1.6, 0], [ridge / 1.6, nl / 1.6], [-ridge / 1.6, nl / 1.6]]);
      filler.tiles.tri(P(L * s, -Wd, y0), P(L * s, Wd, y0), P(ridge * s, 0, y1), [(ux * s * rise) / nl, Wd / nl, (uy * s * rise) / nl], scale(roofC, 0.93),
        [[-Wd / 1.6, 0], [Wd / 1.6, 0], [0, nl / 1.6]]);
    }
  };
  const band = 170, step = 15;
  for (let gx = -band; gx < W + band; gx += step) {
    for (let gz = -band; gz < H + band; gz += step) {
      const out = gx < -8 || gz < -8 || gx > W + 8 || gz > H + 8;
      if (!out) continue;
      if (outWater(gx, gz) || outWater(gx + 12, gz) || outWater(gx - 12, gz) || outWater(gx, gz + 12) || outWater(gx, gz - 12)) continue;
      if (frnd() < 0.18) continue;
      fillHouse(gx + (frnd() - 0.5) * 4, gz + (frnd() - 0.5) * 4, (frnd() < 0.5 ? 0 : Math.PI / 2) + (frnd() - 0.5) * 0.3);
    }
  }
  Buf.lift = 0;

  // ---------------------------------------------------------------- trees
  const trees = data.trees;
  const round: number[] = [], cypress: number[] = [], leafy: number[] = [], judas: number[] = [];
  for (let i = 0; i < trees.length; i += 2) (hash(i) % 10 < 3 ? cypress : round).push(trees[i], trees[i + 1]);
  {
    // more trees than the map lists: rows along the pavements and groves filling the parks
    const trnd = mulberry(level.seed * 7 + 11);
    const busy = new Set<number>();
    const key = (x: number, y: number) => Math.floor(x / 3) * 100003 + Math.floor(y / 3);
    const free = (x: number, y: number) => {
      for (let dx = -1; dx <= 1; dx++) for (let dy = -1; dy <= 1; dy++) if (busy.has(key(x + dx * 3, y + dy * 3))) return false;
      return true;
    };
    const take = (x: number, y: number) => busy.add(key(x, y));
    const F0 = furnitureOf(world);
    for (const l of F0.lamps) take(l.x, l.y);
    for (const l of F0.lights) take(l.x, l.y);
    for (const b of F0.bins) take(b.x, b.y);
    for (let i = 0; i < trees.length; i += 2) take(trees[i], trees[i + 1]);
    const plant = (x: number, y: number, park: boolean) => {
      if (x < 1 || y < 1 || x > world.w - 1 || y > world.h - 1 || blocked(world, x, y) || !free(x, y)) return;
      take(x, y);
      const r = trnd();
      (park ? (r < 0.22 ? cypress : r < 0.38 ? judas : leafy) : (r < 0.2 ? judas : leafy)).push(x, y);
    };
    for (const [cls, pts] of data.roads) {
      if (cls !== 'main' && cls !== 'street') continue;
      if (cls === 'street' && trnd() < 0.45) continue; // many old streets are too narrow for trees
      const off = cls === 'main' ? 5.5 : 2.95, gap = cls === 'main' ? 11 : 14;
      let carry = trnd() * gap, side = 1;
      for (let i = 0; i + 3 < pts.length; i += 2) {
        const ax = pts[i], ay = pts[i + 1], bx = pts[i + 2], by = pts[i + 3];
        const len = Math.hypot(bx - ax, by - ay);
        if (len < 0.01) continue;
        const ux = (bx - ax) / len, uy = (by - ay) / len;
        for (let t = carry; t < len; t += gap) {
          for (const sd of cls === 'main' ? [1, -1] : [side]) {
            const x = ax + ux * t - uy * off * sd, y = ay + uy * t + ux * off * sd;
            if (world.walk[Math.floor(y) * world.gw + Math.floor(x)]) plant(x, y, false);
          }
          side = -side;
          carry = t + gap - len;
        }
      }
    }
    cells.forEach((cell) => {
      for (const rings of cell.green ?? []) {
        const r0 = rings[0];
        let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
        for (let i = 0; i < r0.length; i += 2) {
          x0 = Math.min(x0, r0[i]); x1 = Math.max(x1, r0[i]); y0 = Math.min(y0, r0[i + 1]); y1 = Math.max(y1, r0[i + 1]);
        }
        for (let gx = x0 + 3; gx < x1; gx += 8) {
          for (let gy = y0 + 3; gy < y1; gy += 8) {
            if (trnd() < 0.25) continue; // clearings
            const x = gx + (trnd() - 0.5) * 5, y = gy + (trnd() - 0.5) * 5;
            if (inside(x, y, r0) && !rings.slice(1).some((h) => inside(x, y, h))) plant(x, y, true);
          }
        }
      }
    });
  }
  const roundGeo = (() => {
    const b = new Buf();
    b.add(proto('trunk', () => new THREE.CylinderGeometry(0.16, 0.24, 1, 6)), mat(0, 1.2, 0, 1, 2.4, 1), rgb('#6b4b34'));
    b.add(proto('crown', () => new THREE.IcosahedronGeometry(1, 1)), mat(0, 3.6, 0, 2.3, 2.0, 2.3), rgb('#6f9a48'));
    b.add(proto('crown', () => new THREE.IcosahedronGeometry(1, 1)), mat(0.9, 4.4, 0.4, 1.5, 1.4, 1.5), rgb('#7fae55'));
    b.add(proto('crown', () => new THREE.IcosahedronGeometry(1, 1)), mat(-0.7, 4.6, -0.5, 1.3, 1.2, 1.3), rgb('#86b35a'));
    return b.geometry();
  })();
  const cypressGeo = (() => {
    const b = new Buf();
    b.add(proto('trunk', () => new THREE.CylinderGeometry(0.16, 0.24, 1, 6)), mat(0, 0.6, 0, 0.8, 1.2, 0.8), rgb('#5b4030'));
    const pts = [0, 0.55, 0.8, 0.85, 0.8, 0.65, 0.4, 0.05].map((rr, i) => new THREE.Vector2(rr, i * 1.25));
    b.add(proto('cyp', () => new THREE.LatheGeometry(pts, 8)), mat(0, 0.8, 0, 1, 1, 1), rgb('#3f6a3a'));
    return b.geometry();
  })();
  // a lighter, low-poly tree for the many added ones, green or in the pink blossom of a Judas tree
  const lowTree = (a: string, b: string) => {
    const t = new Buf();
    t.add(proto('trunk4', () => new THREE.CylinderGeometry(0.14, 0.22, 1, 5, 1, true)), mat(0, 1.1, 0, 1, 2.2, 1), rgb('#6b4b34'));
    t.add(proto('crown0', () => new THREE.IcosahedronGeometry(1, 0)), mat(0, 3.4, 0, 2.1, 1.9, 2.1), rgb(a));
    t.add(proto('crown0', () => new THREE.IcosahedronGeometry(1, 0)), mat(0.8, 4.2, 0.4, 1.4, 1.3, 1.4), rgb(b));
    t.add(proto('crown0', () => new THREE.IcosahedronGeometry(1, 0)), mat(-0.7, 4.3, -0.5, 1.2, 1.1, 1.2), rgb(b));
    return t.geometry();
  };
  const leafyGeo = lowTree('#5f9a45', '#76b052'), judasGeo = lowTree('#e58fb8', '#f2a9c9');
  const group = new THREE.Group();
  for (const m of models) {
    const o = m.kind === 'galata' ? galataModel() : maidenModel();
    o.position.set(m.x, m.kind === 'galata' ? Hin(m.x, m.z) - 0.3 : 0, m.z);
    if (m.kind === 'maiden') o.scale.setScalar(1.15);
    group.add(o);
  }
  // one instanced mesh per type and per block of the town, so the far blocks can be skipped
  const forest = (geo: THREE.BufferGeometry, pts: number[]) => {
    if (!pts.length) return;
    const byBlock = new Map<string, number[]>();
    for (let i = 0; i < pts.length; i += 2) {
      const k = `${Math.floor(pts[i] / BLOCK)},${Math.floor(pts[i + 1] / BLOCK)}`;
      let l = byBlock.get(k);
      if (!l) byBlock.set(k, (l = []));
      l.push(pts[i], pts[i + 1]);
    }
    const trnd = mulberry(pts.length + 3);
    const c = new THREE.Color();
    for (const l of byBlock.values()) {
      const im = new THREE.InstancedMesh(geo, mats.plain, l.length / 2);
      for (let i = 0; i < l.length; i += 2) {
        const s = 0.8 + trnd() * 0.5;
        im.setMatrixAt(i / 2, mat(l[i], Hin(l[i], l[i + 1]), l[i + 1], s, s * (0.9 + trnd() * 0.3), s, trnd() * 6.28));
        im.setColorAt(i / 2, c.setScalar(0.85 + trnd() * 0.3));
      }
      im.instanceMatrix.needsUpdate = true;
      im.computeBoundingSphere();
      im.userData.reach = 700;
      im.userData.trees = true;
      group.add(im);
    }
  };
  forest(roundGeo, round);
  forest(cypressGeo, cypress);
  forest(leafyGeo, leafy);
  forest(judasGeo, judas);

  // ---------------------------------------------------------------- street furniture
  const F = furnitureOf(world);
  const BOX = proto('box', () => new THREE.BoxGeometry(1, 1, 1));
  const CYLP = proto('cyl5open', () => new THREE.CylinderGeometry(1, 1, 1, 5, 1, true));
  const glow = new Buf();
  // a part in the frame of something standing at (x, z), turned to face (ax, az); lx along, lz across
  const put = (buf: Buf, geo: THREE.BufferGeometry, x: number, y0: number, z: number, ax: number, az: number,
    lx: number, ly: number, lz: number, sx: number, sy: number, sz: number, col: RGB) => {
    buf.add(geo, mat(x + lx * ax - lz * az, y0 + ly, z + lx * az + lz * ax, sx, sy, sz, -Math.atan2(az, ax)), col);
  };
  const ground = (x: number, z: number) => Hin(x, z) + (world.walk[Math.floor(z) * world.gw + Math.floor(x)] ? 0.15 + CURB : 0.15);

  // street lamps: a dark green post, a curved arm over the road and a lantern
  const POST = rgb('#2f3b33');
  for (const l of F.lamps) {
    const b = bufAt(l.x, l.y, 'plain'), y = ground(l.x, l.y), ax = Math.cos(l.a), az = Math.sin(l.a);
    put(b, BOX, l.x, y, l.y, ax, az, 0, 0.25, 0, 0.22, 0.5, 0.22, POST);
    put(b, CYLP, l.x, y, l.y, ax, az, 0, 2.3, 0, 0.055, 4.4, 0.055, POST);
    put(b, BOX, l.x, y, l.y, ax, az, 0.45, 4.45, 0, 0.95, 0.06, 0.06, POST);
    put(b, BOX, l.x, y, l.y, ax, az, 0.9, 4.33, 0, 0.3, 0.07, 0.3, POST);
    put(glow, BOX, l.x, y, l.y, ax, az, 0.9, 4.18, 0, 0.22, 0.24, 0.22, rgb('#ffe2a8'));
  }

  // rubbish containers: grey bins with green lids on small wheels
  for (const c of F.bins) {
    const b = bufAt(c.x, c.y, 'plain'), y = Hin(c.x, c.y) + 0.15;
    put(b, BOX, c.x, y, c.y, c.ax, c.ay, 0, 0.62, 0, 1.2, 0.9, 1.0, rgb('#7d8680'));
    put(b, BOX, c.x, y, c.y, c.ax, c.ay, 0, 1.1, 0, 1.26, 0.08, 1.06, rgb('#3f6b4a'));
    put(b, BOX, c.x, y, c.y, c.ax, c.ay, 0, 0.62, 0.505, 1.0, 0.5, 0.02, rgb('#5e6660'));
    put(b, BOX, c.x, y, c.y, c.ax, c.ay, 0, 0.09, 0, 1.0, 0.18, 0.8, rgb('#222222'));
  }

  // parked cars: rounded cartoon cars in their own per-block meshes, so the stage can skip the far ones
  const carBufs = new Map<string, Buf>();
  const partCol = Object.fromEntries(Object.entries(CAR_PART_COLORS).map(([k, v]) => [k, rgb(v)])) as Record<string, RGB>;
  const CARG = carGeos();
  for (const c of F.parked) {
    const key = `${Math.floor(c.x / BLOCK)},${Math.floor(c.y / BLOCK)}`;
    let b = carBufs.get(key);
    if (!b) carBufs.set(key, (b = new Buf()));
    const m = mat(c.x, Hin(c.x, c.y) + 0.15, c.y, 1, 1, 1, -Math.atan2(c.ay, c.ax));
    const col = rgb(c.color);
    for (const { part: k, geo } of CARG) b.add(geo, m, k === 'paint' ? col : partCol[k]);
  }

  // zebra crossings in front of the traffic lights
  const ZEBRA = rgb('#f3efe6');
  for (const z of F.crossings) {
    const b = bufAt(z.x, z.y, 'plain');
    const nx = -z.ay, ny = z.ax;
    for (let o = -z.w + 0.6; o <= z.w - 0.4; o += 1.0) {
      const cx = z.x + nx * o, cy = z.y + ny * o;
      const q = (u: number, v: number): V3 => {
        const px = cx + z.ax * u + nx * v, py = cy + z.ay * u + ny * v;
        return [px, Hin(px, py) + 0.215, py];
      };
      b.quad(q(-1.4, -0.25), q(1.4, -0.25), q(1.4, 0.25), q(-1.4, 0.25), UP, ZEBRA);
    }
  }

  // traffic light posts; the lamps in them are lit by the stage as the lights change
  for (const t of F.lights) {
    const b = bufAt(t.x, t.y, 'plain'), y = ground(t.x, t.y), ax = Math.cos(t.a), az = Math.sin(t.a);
    put(b, CYLP, t.x, y, t.y, ax, az, 0, 1.6, 0, 0.07, 3.2, 0.07, rgb('#3a3d40'));
    put(b, BOX, t.x, y, t.y, ax, az, 0, 3.0, 0, 0.22, 0.95, 0.32, rgb('#1f2224'));
    put(b, BOX, t.x, y, t.y, ax, az, -0.02, 3.0, 0, 0.18, 1.05, 0.4, rgb('#2c3033'));
  }
  void HALF;

  // ---------------------------------------------------------------- meshes
  for (const bufs of blocks.values()) {
    for (const k of Object.keys(bufs) as MatKey[]) {
      if (bufs[k].empty) continue;
      group.add(new THREE.Mesh(bufs[k].geometry(), mats[k]));
    }
  }
  group.add(new THREE.Mesh(outer.geometry(), mats.yard));
  for (const b of carBufs.values()) {
    const m = new THREE.Mesh(b.geometry(), mats.plain);
    m.userData.reach = 320;
    group.add(m);
  }
  for (const b of lifeBufs.values()) {
    const m = new THREE.Mesh(b.geometry(), mats.plain);
    m.userData.reach = 380;
    group.add(m);
  }
  if (!glow.empty) group.add(new THREE.Mesh(glow.geometry(), mats.glow));
  if (!graffiti.empty) group.add(new THREE.Mesh(graffiti.geometry(), mats.graffiti));
  if (!outerWater.empty) group.add(new THREE.Mesh(outerWater.geometry(), mats.water));
  // the rest of the city, out to the horizon
  const far = buildFar(world, { x0: -NEAR, z0: -NEAR, x1: W + NEAR, z1: H + NEAR }, level.seed);
  far.userData.far = true;
  group.add(far);
  for (const k of Object.keys(filler) as (keyof typeof filler)[]) {
    if (!filler[k].empty) group.add(new THREE.Mesh(filler[k].geometry(), mats[k]));
  }
  group.traverse((o) => {
    o.matrixAutoUpdate = false;
    o.updateMatrix();
  });

  // open water for boats: points with water all around them
  const water: number[] = [];
  for (let x = 20; x < W; x += 25) {
    for (let y = 20; y < H; y += 25) {
      if ([[0, 0], [30, 0], [-30, 0], [0, 30], [0, -30]].every(([dx, dy]) => isWater(x + dx, y + dy))) water.push(x, y);
    }
  }

  return { group, water, murals, size: { w: W, h: H } };
}
