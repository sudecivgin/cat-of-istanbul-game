import * as THREE from 'three';
import { Buf, RGB, rgb, scale, proto, mat } from './geom';
import { mulberry } from '../game/iso';

// The small things that make an Istanbul street feel lived in: flower boxes under windows,
// air conditioners, iron balconies, striped shop awnings, potted plants by doors, laundry
// strung across the street and sagging power cables. Everything is merged into the city's
// per-block buffers, so it costs no extra draw calls.

export interface StreetWall {
  ax: number; ay: number; bx: number; by: number; // along the wall, outside on the left of a→b
  nx: number; ny: number; len: number;
  gH: number; h: number; lift: number; // ground floor height, wall height, ground level under the building
  wall: RGB;
}

type Add = (x: number, y: number) => Buf; // the 'plain' (vertex coloured) buffer of the block at x, y

const box = () => proto('sl-box', () => new THREE.BoxGeometry(1, 1, 1));
const cyl = () => proto('sl-cyl', () => new THREE.CylinderGeometry(1, 0.8, 1, 8));
const leaf = () => proto('sl-leaf', () => new THREE.IcosahedronGeometry(1, 0));
const disc = () => proto('sl-disc', () => new THREE.CylinderGeometry(1, 1, 1, 10, 1));

const FLOWERS = ['#e0405a', '#f07ab0', '#f6f0e8', '#f2c14e', '#c94bd8', '#ff7d3b'].map(rgb);
const GREEN = [rgb('#4f8a3a'), rgb('#679e46'), rgb('#3f7432')];
const TERRACOTTA = rgb('#b8643f');
const AWNINGS: [string, string][] = [['#c8372d', '#f3eee4'], ['#2f7d4f', '#f3eee4'], ['#2d5d9a', '#f3eee4'], ['#d98b2a', '#f8efd9'], ['#7a2f4f', '#efe4d6']];
const LAUNDRY = ['#f4f1ea', '#e24b4b', '#3d7fd1', '#f2c14e', '#7fc4a8', '#f08fb3', '#ffffff', '#9a6ad1', '#ff9a4a', '#2f3e5c'].map(rgb);
const IRON = rgb('#2c2b2e');
const AC = rgb('#e7e4dc');
const CABLE = rgb('#262422');

export function addStreetLife(walls: StreetWall[], add: Add, ground: (x: number, y: number) => number, blocked: (x: number, y: number) => boolean, seed: number) {
  const rnd = mulberry(seed * 31 + 7);
  let flowers = 0, acs = 0, balconies = 0, awnings = 0, pots = 0, lines = 0, cables = 0;
  // in a random order, so the details spread over the whole district before any limit is reached
  const order = walls.slice();
  for (let i = order.length - 1; i > 0; i--) {
    const j = Math.floor(rnd() * (i + 1));
    [order[i], order[j]] = [order[j], order[i]];
  }

  for (const w of order) {
    const ux = (w.bx - w.ax) / w.len, uy = (w.by - w.ay) / w.len;
    const ry = Math.atan2(-w.ny, w.nx); // turns a model's +x out of the wall
    // a point on the wall: t along it, o out from it, z above the building's ground
    const at = (t: number, o: number): [number, number] => [w.ax + ux * t + w.nx * o, w.ay + uy * t + w.ny * o];
    Buf.lift = w.lift;
    const B = add((w.ax + w.bx) / 2, (w.ay + w.by) / 2);
    const put = (g: THREE.BufferGeometry, t: number, o: number, z: number, sx: number, sy: number, sz: number, col: RGB, rx = 0, rz = 0) => {
      const [x, y] = at(t, o);
      B.add(g, mat(x, z, y, sx, sy, sz, ry, rx, rz), col);
    };

    // upper floors: one window per 2.6 m bay, sill 0.66 m above each floor
    const floors = Math.max(0, Math.round((w.h - w.gH) / 3));
    const bays = Math.max(1, Math.round(w.len / 2.6));
    const bw = w.len / bays;
    if (w.len >= 2.4) for (let f = 0; f < floors; f++) {
      const z0 = w.gH + f * 3;
      if (z0 + 2.6 > w.h) break;
      for (let k = 0; k < bays; k++) {
        const t = (k + 0.5) * bw;
        const r = rnd();
        if (r < 0.1 && flowers < 900) {
          // a flower box on the sill
          flowers++;
          const pot = rnd() < 0.5 ? TERRACOTTA : scale(w.wall, 0.7);
          put(box(), t, 0.14, z0 + 0.58, 0.24, 0.2, 0.92, pot);
          put(leaf(), t, 0.16, z0 + 0.74, 0.13, 0.1, 0.42, GREEN[k % 3]);
          const fc = FLOWERS[Math.floor(rnd() * FLOWERS.length)];
          for (let i = 0; i < 3; i++) put(leaf(), t - 0.3 + i * 0.3, 0.2 + rnd() * 0.04, z0 + 0.8 + rnd() * 0.06, 0.08, 0.07, 0.08, i === 1 ? FLOWERS[(i + 2) % FLOWERS.length] : fc);
          // trailing leaves
          for (const s of [-0.28, 0.3]) put(leaf(), t + s, 0.2, z0 + 0.42, 0.05, 0.16, 0.07, GREEN[(k + 1) % 3]);
        } else if (r < 0.16 && acs < 500) {
          // an air conditioner beside the window
          acs++;
          const side = rnd() < 0.5 ? -1 : 1;
          const tt = t + side * Math.min(0.95, bw / 2 - 0.45);
          put(box(), tt, 0.16, z0 + 1.55, 0.3, 0.52, 0.78, AC);
          put(disc(), tt, 0.31, z0 + 1.55, 0.17, 0.01, 0.17, scale(AC, 0.55), 0, Math.PI / 2);
          put(box(), tt, 0.13, z0 + 1.24, 0.3, 0.03, 0.7, IRON); // bracket
        } else if (r < 0.215 && f < 3 && balconies < 350 && bw >= 2.2) {
          // a shallow iron balcony
          balconies++;
          const bwid = Math.min(bw - 0.3, 2.2), dep = 0.7;
          put(box(), t, dep / 2, z0 + 0.06, dep, 0.12, bwid, scale(w.wall, 0.82));
          put(box(), t, dep - 0.02, z0 + 1.08, 0.05, 0.04, bwid, IRON); // top rail
          put(box(), t, dep - 0.02, z0 + 0.2, 0.04, 0.03, bwid, IRON);
          for (const s of [-1, 1]) put(box(), t + (s * bwid) / 2, dep / 2, z0 + 1.08, dep, 0.04, 0.04, IRON); // side rails
          const n = Math.round(bwid / 0.22);
          for (let i = 0; i <= n; i++) put(box(), t - bwid / 2 + (i * bwid) / n, dep - 0.02, z0 + 0.64, 0.025, 0.9, 0.025, IRON);
          if (rnd() < 0.6) {
            // a pot or two on the balcony
            put(cyl(), t - bwid / 2 + 0.3, 0.4, z0 + 0.3, 0.14, 0.24, 0.14, TERRACOTTA);
            put(leaf(), t - bwid / 2 + 0.3, 0.4, z0 + 0.55, 0.22, 0.24, 0.22, GREEN[f % 3]);
          }
        }
      }
    }

    // ground floor: a shop awning over the window of a two-bay pair, or a pot by the door
    if (w.len >= 3 && w.gH >= 3) {
      const pairs = Math.max(1, Math.round(w.len / 5.2));
      const pw = w.len / pairs;
      for (let k = 0; k < pairs; k++) {
        const base = k * pw;
        const r = rnd();
        if (r < 0.24 && awnings < 520) {
          awnings++;
          const [c1, c2] = AWNINGS[Math.floor(rnd() * AWNINGS.length)].map(rgb);
          const wid = Math.min(pw * 0.42, 2.3), t = base + pw * 0.26;
          const top = w.gH - 0.3, out = 1.05, drop = 0.55;
          const stripes = Math.max(4, Math.round(wid / 0.3));
          for (let i = 0; i < stripes; i++) {
            const s0 = t - wid / 2 + (i * wid) / stripes, s1 = s0 + wid / stripes;
            const c = i % 2 ? c2 : c1;
            const [x0, y0] = at(s0, 0.02), [x1, y1] = at(s1, 0.02), [x2, y2] = at(s1, out), [x3, y3] = at(s0, out);
            const nn: [number, number, number] = [w.nx * 0.46, 0.89, w.ny * 0.46];
            B.quad([x0, top, y0], [x1, top, y1], [x2, top - drop, y2], [x3, top - drop, y3], nn, c);
            B.quad([x3, top - drop, y3], [x2, top - drop, y2], [x1, top, y1], [x0, top, y0], [-nn[0], -nn[1], -nn[2]], scale(c, 0.7));
            // the scalloped valance hanging from the front edge
            B.quad([x3, top - drop, y3], [x2, top - drop, y2], [x2, top - drop - 0.2, y2], [x3, top - drop - 0.2, y3], [w.nx, 0, w.ny], scale(c, 0.92));
            B.quad([x3, top - drop - 0.2, y3], [x2, top - drop - 0.2, y2], [x2, top - drop, y2], [x3, top - drop, y3], [-w.nx, 0, -w.ny], scale(c, 0.6));
          }
          for (const s of [-1, 1]) put(box(), t + (s * wid) / 2, out / 2, top - drop / 2, out * 1.12, 0.025, 0.025, IRON, 0, -Math.atan2(drop, out));
        } else if (r < 0.36 && pots < 420) {
          // a big pot by the door, sometimes two
          pots++;
          const td = base + pw * 0.72;
          for (const s of rnd() < 0.4 ? [-0.95, 0.95] : [0.95]) {
            const big = 0.85 + rnd() * 0.4;
            put(cyl(), td + s, 0.4, 0.23 * big, 0.2 * big, 0.46 * big, 0.2 * big, TERRACOTTA);
            put(leaf(), td + s, 0.4, 0.62 * big, 0.3 * big, 0.36 * big, 0.3 * big, GREEN[pots % 3]);
            put(leaf(), td + s + 0.05, 0.35, 0.8 * big, 0.18 * big, 0.22 * big, 0.18 * big, GREEN[(pots + 1) % 3]);
          }
        }
      }
    }

    // across the street: laundry lines and power cables to the house opposite
    if (!(w.nx > 1e-3 || (Math.abs(w.nx) <= 1e-3 && w.ny > 0)) || w.h < 6.5) continue;
    const [mx, my] = at(w.len / 2, 0);
    let D = 0;
    for (let s = 2.5; s <= 11; s += 0.5) {
      if (blocked(mx + w.nx * s, my + w.ny * s)) {
        D = s;
        break;
      }
    }
    if (D < 3.5) continue;
    const r = rnd();
    Buf.lift = 0;
    const g1 = ground(mx + w.nx * D, my + w.ny * D) - 0.2; // the ground under the house opposite
    // height of a rope at k (0 here, 1 opposite), z above each house's ground, sagging in the middle
    const ropeY = (k: number, z: number, sag: number) => (1 - k) * (w.lift + z) + k * (g1 + z) - Math.sin(Math.PI * k) * sag;
    const span = (t: number, z: number, sag: number, thick: number, col: RGB, items: boolean) => {
      // a rope from this wall to the one opposite, in four sagging pieces
      const pts: [number, number, number][] = [];
      for (let i = 0; i <= 4; i++) {
        const [x, y] = at(t, 0.05 + (i / 4) * (D - 0.1));
        pts.push([x, ropeY(i / 4, z, sag), y]);
      }
      for (let i = 0; i < 4; i++) {
        const [x0, y0, z0] = pts[i], [x1, y1, z1] = pts[i + 1];
        const L = Math.hypot(x1 - x0, y1 - y0, z1 - z0);
        const m = new THREE.Matrix4().lookAt(new THREE.Vector3(x0, y0, z0), new THREE.Vector3(x1, y1, z1), new THREE.Vector3(0, 1, 0));
        m.scale(new THREE.Vector3(thick, thick, L)).setPosition((x0 + x1) / 2, (y0 + y1) / 2, (z0 + z1) / 2);
        B.add(box(), m, col);
      }
      if (!items) return;
      // shirts, towels and socks pegged along it
      const n = 3 + Math.floor(rnd() * 5);
      for (let i = 0; i < n; i++) {
        const k = (i + 0.5 + (rnd() - 0.5) * 0.4) / n;
        const [x, y] = at(t, 0.05 + k * (D - 0.1));
        const yy = ropeY(k, z, sag);
        const kind = rnd();
        const hgt = kind < 0.2 ? 0.22 : kind < 0.6 ? 0.55 : 0.75, wid = kind < 0.2 ? 0.1 : kind < 0.6 ? 0.5 : 0.45;
        const col2 = LAUNDRY[Math.floor(rnd() * LAUNDRY.length)];
        const ry2 = Math.atan2(-uy, ux);
        B.add(box(), mat(x, yy - hgt / 2, y, wid, hgt, 0.02, ry2 + Math.PI / 2 + (rnd() - 0.5) * 0.2), col2);
        if (kind >= 0.2 && kind < 0.6) B.add(box(), mat(x, yy - 0.08, y, 0.8, 0.16, 0.021, ry2 + Math.PI / 2), col2); // shirt sleeves
      }
    };
    if (r < 0.32 && lines < 240) {
      lines++;
      const z = w.gH + 2.3 + Math.floor(rnd() * Math.max(1, Math.min(3, floors - 1))) * 3;
      if (z < w.h - 0.6) {
        const t = w.len * (0.3 + rnd() * 0.4);
        span(t, z, 0.35, 0.012, rgb('#d9d4c8'), true);
        if (rnd() < 0.5) span(t + 0.5, z - 0.05, 0.3, 0.012, rgb('#d9d4c8'), true);
      }
    } else if (r < 0.62 && cables < 300) {
      cables++;
      const z = Math.min(w.h - 0.4, 6.2 + rnd() * 1.5);
      const t = w.len * (0.15 + rnd() * 0.7);
      span(t, z, 0.5, 0.022, CABLE, false);
      if (rnd() < 0.5) span(t + 0.25, z - 0.25, 0.55, 0.018, CABLE, false);
    }
  }
  Buf.lift = 0;
  return { flowers, acs, balconies, awnings, pots, lines, cables };
}
