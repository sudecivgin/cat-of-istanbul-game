import * as THREE from 'three';
import { World, regionAt, latLonToWorld } from '../game/world';
import { mulberry } from '../game/iso';
import { Buf, RGB, V3, rgb, scale, mixRGB, proto, mat } from './geom';
import { carpetTexture } from './textures';
import { materials } from './materials';

// The city around the playable map, far away: the sea, the hills covered with houses, the Bosphorus
// with its bridges, the big mosques and towers. Coarse, but in the right places.

const UP: V3 = [0, 1, 0];

let farMats: { land: THREE.Material; plain: THREE.Material; houses: THREE.Material; sea: THREE.Material } | null = null;
function mats() {
  if (!farMats) {
    farMats = {
      land: new THREE.MeshLambertMaterial({ map: carpetTexture(), vertexColors: true }),
      plain: new THREE.MeshLambertMaterial({ vertexColors: true }),
      houses: new THREE.MeshLambertMaterial({ vertexColors: true }),
      sea: materials().water,
    };
  }
  return farMats;
}

type Mark =
  | { kind: 'mosque'; lat: number; lon: number; r: number; top: number; minarets: number; mh: number; wall?: string }
  | { kind: 'tower'; lat: number; lon: number; r: number; h: number; cone: number; color: string }
  | { kind: 'galata'; lat: number; lon: number }
  | { kind: 'maiden'; lat: number; lon: number }
  | { kind: 'bridge'; a: [number, number]; b: [number, number]; deck: number; towers: number }
  | { kind: 'deck'; a: [number, number]; b: [number, number] }
  | { kind: 'mast'; lat: number; lon: number; h: number }
  | { kind: 'cluster'; lat: number; lon: number; n: number; lo: number; hi: number; spread: number };

// Places that can be seen from far away. Positions are approximate, to a few tens of metres.
const MARKS: Mark[] = [
  { kind: 'mosque', lat: 41.0162, lon: 28.9639, r: 13.3, top: 53, minarets: 4, mh: 76 }, // Süleymaniye
  { kind: 'mosque', lat: 41.0054, lon: 28.9768, r: 11.7, top: 43, minarets: 6, mh: 64 }, // Sultan Ahmet
  { kind: 'mosque', lat: 41.0086, lon: 28.9802, r: 15.5, top: 55, minarets: 4, mh: 60, wall: '#d4977a' }, // Ayasofya
  { kind: 'mosque', lat: 41.0171, lon: 28.9706, r: 9, top: 36, minarets: 2, mh: 62 }, // Yeni Cami
  { kind: 'mosque', lat: 41.0197, lon: 28.9497, r: 13, top: 44, minarets: 2, mh: 60 }, // Fatih
  { kind: 'mosque', lat: 41.0275, lon: 28.9494, r: 12.2, top: 40, minarets: 2, mh: 55 }, // Yavuz Selim
  { kind: 'mosque', lat: 41.0276, lon: 29.0689, r: 17, top: 72, minarets: 6, mh: 107 }, // Çamlıca
  { kind: 'mosque', lat: 41.0473, lon: 29.0270, r: 6, top: 25, minarets: 2, mh: 38 }, // Ortaköy
  { kind: 'mosque', lat: 41.0268, lon: 29.0155, r: 7, top: 28, minarets: 2, mh: 45 }, // Mihrimah, Üsküdar
  { kind: 'galata', lat: 41.0256, lon: 28.9742 }, // Galata Kulesi
  { kind: 'maiden', lat: 41.02111, lon: 29.00408 }, // Kız Kulesi
  { kind: 'mast', lat: 41.0262, lon: 29.0618, h: 220 }, // Çamlıca tower
  { kind: 'bridge', a: [41.0476, 29.0276], b: [41.0431, 29.0391], deck: 64, towers: 165 }, // 15 Temmuz Şehitler Köprüsü
  { kind: 'bridge', a: [41.0918, 29.0561], b: [41.0902, 29.0688], deck: 64, towers: 110 }, // Fatih Sultan Mehmet Köprüsü
  { kind: 'deck', a: [41.0214, 28.9748], b: [41.0172, 28.9719] }, // Galata Köprüsü
  { kind: 'cluster', lat: 41.0806, lon: 29.0119, n: 14, lo: 70, hi: 210, spread: 450 }, // Levent
  { kind: 'cluster', lat: 41.1100, lon: 29.0200, n: 9, lo: 60, hi: 160, spread: 400 }, // Maslak
  { kind: 'cluster', lat: 40.9920, lon: 29.1230, n: 10, lo: 60, hi: 180, spread: 450 }, // Ataşehir
];

// ---- landmark models, shared with the map itself; k makes them larger than life when far away

const LM_CYL = () => proto('lmcyl', () => new THREE.CylinderGeometry(1, 1, 1, 18));
const LM_OCT = () => proto('lmoct', () => new THREE.CylinderGeometry(1, 1, 1, 8));
const LM_CONE = () => proto('lmcone', () => new THREE.ConeGeometry(1, 1, 18));
const LM_BOX = () => proto('box', () => new THREE.BoxGeometry(1, 1, 1));

// Galata Tower: a round stone tower with rows of windows, a gallery and a tall lead cone.
export function galataTower(b: Buf, x: number, g: number, z: number, k = 1) {
  const S = rgb('#d3bb92'), D = rgb('#8a7457'), LEADC = rgb('#56677a'), LIGHT = rgb('#efe6d3');
  const C = LM_CYL(), CO = LM_CONE();
  b.add(C, mat(x, g + 3 * k, z, 9.4 * k, 6 * k, 9.4 * k), scale(S, 0.9));
  b.add(C, mat(x, g + 24 * k, z, 8.6 * k, 42 * k, 8.6 * k), S);
  for (const f of [12, 19, 26, 33, 40]) b.add(C, mat(x, g + f * k, z, 8.66 * k, 1.3 * k, 8.66 * k), D); // the rows of windows
  b.add(C, mat(x, g + 45.5 * k, z, 10.2 * k, 1 * k, 10.2 * k), LIGHT); // the gallery
  b.add(C, mat(x, g + 46.5 * k, z, 10.1 * k, 1.2 * k, 10.1 * k), D); // its railing
  b.add(C, mat(x, g + 50 * k, z, 8 * k, 7 * k, 8 * k), S);
  b.add(C, mat(x, g + 50.5 * k, z, 8.06 * k, 2.6 * k, 8.06 * k), D); // arched windows of the top floor
  b.add(CO, mat(x, g + (53.5 + 8.5) * k, z, 8.8 * k, 17 * k, 8.8 * k), LEADC);
  b.add(C, mat(x, g + 71.5 * k, z, 0.35 * k, 2 * k, 0.35 * k), rgb('#d9b25a'));
}

// Maiden's Tower: a small island with a white stone building and its lead-roofed tower.
export function maidenTower(b: Buf, x: number, g: number, z: number, k = 1) {
  const W = rgb('#f4efe5'), STONEC = rgb('#cdbfa5'), LEADC = rgb('#5e6f80'), RED = rgb('#d23a32');
  const C = LM_CYL(), O = LM_OCT(), CO = LM_CONE(), B = LM_BOX();
  b.add(C, mat(x, g - 1, z, 21 * k, 4.6, 19 * k), STONEC); // the island and its quay
  b.add(C, mat(x, g + 1.6, z, 21.4 * k, 0.6, 19.4 * k), scale(STONEC, 0.85));
  b.add(B, mat(x - 4 * k, g + 1.3 + 4 * k, z, 20 * k, 8 * k, 12 * k), W);
  b.add(B, mat(x - 4 * k, g + 1.3 + 8.4 * k, z, 20.6 * k, 0.8 * k, 12.6 * k), LEADC);
  for (const u of [-10, -4, 2]) b.add(B, mat(x + (u - 1) * k, g + 1.3 + 4.5 * k, z, 1.6 * k, 2.4 * k, 12.1 * k), rgb('#4d6a86')); // windows
  b.add(B, mat(x + 7 * k, g + 1.3 + 8 * k, z, 8 * k, 16 * k, 8 * k), W); // the tower
  b.add(B, mat(x + 7 * k, g + 1.3 + 16.3 * k, z, 9 * k, 0.6 * k, 9 * k), STONEC);
  b.add(O, mat(x + 7 * k, g + 1.3 + 20 * k, z, 3.6 * k, 7 * k, 3.6 * k), W);
  b.add(O, mat(x + 7 * k, g + 1.3 + 23.3 * k, z, 4.4 * k, 0.5 * k, 4.4 * k), STONEC); // the balcony
  b.add(CO, mat(x + 7 * k, g + 1.3 + 27.5 * k, z, 4 * k, 8 * k, 4 * k), LEADC);
  b.add(C, mat(x + 7 * k, g + 1.3 + 32.5 * k, z, 0.18 * k, 2.5 * k, 0.18 * k), rgb('#d9b25a'));
  b.add(B, mat(x - 12 * k, g + 1.3 + 12 * k, z, 0.12 * k, 7 * k, 0.12 * k), rgb('#e9e9e9')); // flagpole
  b.add(B, mat(x - 12 * k + 1.2 * k, g + 1.3 + 14.6 * k, z, 2.4 * k, 1.6 * k, 0.08 * k), RED);
}

export function buildFar(world: World, near: { x0: number; z0: number; x1: number; z1: number }, seed: number) {
  const group = new THREE.Group();
  const R = world.region;
  if (!R) return group;
  const M = mats();
  const rnd = mulberry(seed * 101 + 3);
  const hr = (x: number, z: number) => regionAt(world, x, z) ?? -5;
  const inner = (x: number, z: number, m = 0) => x > near.x0 - m && x < near.x1 + m && z > near.z0 - m && z < near.z1 + m;
  const span = R.step * (R.n - 1);

  // the sea, under everything
  const sea = new Buf();
  const e = 30000;
  {
    // in pieces, so the texture coordinates stay small enough to be exact on a phone
    const P = 8000;
    for (let sx = R.x0 - e; sx < R.x0 + span + e; sx += P) {
      for (let sz = R.y0 - e; sz < R.y0 + span + e; sz += P) {
        const ex = sx + P, ez = sz + P, k = 32, ox = Math.floor(sx / k), oz = Math.floor(sz / k);
        const uv = (x: number, z: number): [number, number] => [x / k - ox, z / k - oz];
        sea.quad([sx, -0.03, sz], [ex, -0.03, sz], [ex, -0.03, ez], [sx, -0.03, ez], UP, [1, 1, 1], [uv(sx, sz), uv(ex, sz), uv(ex, ez), uv(sx, ez)]);
      }
    }
  }
  group.add(new THREE.Mesh(sea.geometry(), M.sea));

  // the land: the height grid, cut away where the map and the ground around it are drawn
  const land = new Buf();
  const URBAN = rgb('#e2cfae'), PARK = rgb('#8fb06a'), HILL = rgb('#cdb894'), SHORE = rgb('#e6dccb');
  const colAt = (x: number, z: number, h: number): RGB => {
    const n = Math.sin(x * 0.0021 + z * 0.0013) * Math.sin(z * 0.0019 - x * 0.0007);
    let c = mixRGB(URBAN, HILL, Math.min(1, Math.max(0, (h - 60) / 120)));
    if (n > 0.55) c = mixRGB(c, PARK, Math.min(1, (n - 0.55) * 4)); // groves and parks
    if (h < 3) c = mixRGB(c, SHORE, Math.min(1, (3 - h) / 2)); // a light stone quay along the water
    return c;
  };
  // A smooth (Catmull-Rom) reading of the height grid, so coastlines curve instead of stepping.
  const cr = (p0: number, p1: number, p2: number, p3: number, t: number) =>
    p1 + 0.5 * t * (p2 - p0 + t * (2 * p0 - 5 * p1 + 4 * p2 - p3 + t * (3 * (p1 - p2) + p3 - p0)));
  const hs = (x: number, z: number) => {
    const fx = (x - R.x0) / R.step, fz = (z - R.y0) / R.step;
    const c = Math.floor(fx), r = Math.floor(fz), tx = fx - c, tz = fz - r;
    const at = (cc: number, rr: number) => R.h[Math.min(R.n - 1, Math.max(0, rr)) * R.n + Math.min(R.n - 1, Math.max(0, cc))];
    const row = (rr: number) => cr(at(c - 1, rr), at(c, rr), at(c + 1, rr), at(c + 2, rr), tx);
    return cr(row(r - 1), row(r), row(r + 1), row(r + 2), tz);
  };
  for (let r = 0; r < R.n - 1; r++) {
    for (let c = 0; c < R.n - 1; c++) {
      const x0 = R.x0 + c * R.step, z0 = R.y0 + r * R.step, x1 = x0 + R.step, z1 = z0 + R.step;
      if (inner(x0, z0) && inner(x1, z1)) continue;
      const i = r * R.n + c;
      const h00 = R.h[i], h10 = R.h[i + 1], h01 = R.h[i + R.n], h11 = R.h[i + R.n + 1];
      if (h00 <= 0 && h10 <= 0 && h01 <= 0 && h11 <= 0) continue;
      // cells that touch the area drawn in detail are split so the edges meet
      const P = (x: number, z: number, h: number): V3 => [x, Math.max(h, -4), z];
      const pts: [number, number, number][] = [[x0, z0, h00], [x1, z0, h10], [x1, z1, h11], [x0, z1, h01]];
      if (inner(x0, z0) || inner(x1, z0) || inner(x0, z1) || inner(x1, z1)) {
        // split into 10 m pieces and drop those inside the detailed area
        const k = 10;
        for (let a = 0; a < k; a++) {
          for (let b = 0; b < k; b++) {
            const sx = x0 + (a / k) * R.step, sz = z0 + (b / k) * R.step, ex = sx + R.step / k, ez = sz + R.step / k;
            if (inner((sx + ex) / 2, (sz + ez) / 2)) continue;
            const q = [[sx, sz], [ex, sz], [ex, ez], [sx, ez]].map(([x, z]) => P(x, z, hr(x, z)));
            land.quad(q[0], q[1], q[2], q[3], UP, q.map((p) => colAt(p[0], p[2], p[1])) as [RGB, RGB, RGB, RGB],
              q.map((p) => [p[0] / 60, p[2] / 60]) as [number, number][]);
          }
        }
        continue;
      }
      if (Math.min(h00, h10, h01, h11) <= 0) {
        // on the shore: smaller pieces following the smooth heights
        const k = 5, d = R.step / k;
        for (let a = 0; a < k; a++) {
          for (let b = 0; b < k; b++) {
            const sx = x0 + a * d, sz = z0 + b * d;
            const q = [[sx, sz], [sx + d, sz], [sx + d, sz + d], [sx, sz + d]].map(([x, z]) => P(x, z, hs(x, z)));
            if (q.every((p) => p[1] <= 0)) continue;
            land.quad(q[0], q[1], q[2], q[3], UP, q.map((p) => colAt(p[0], p[2], p[1])) as [RGB, RGB, RGB, RGB],
              q.map((p) => [p[0] / 60, p[2] / 60]) as [number, number][]);
          }
        }
        continue;
      }
      const q = pts.map(([x, z, h]) => P(x, z, h));
      const nx = (h00 + h01 - h10 - h11) / (2 * R.step), nz = (h00 + h10 - h01 - h11) / (2 * R.step);
      const l = Math.hypot(nx, 1, nz);
      land.quad(q[0], q[1], q[2], q[3], [nx / l, 1 / l, nz / l], q.map((p) => colAt(p[0], p[2], p[1])) as [RGB, RGB, RGB, RGB],
        q.map((p) => [p[0] / 60, p[2] / 60]) as [number, number][]);
    }
  }
  group.add(new THREE.Mesh(land.geometry(), M.land));

  // houses standing out of the carpet near the map, thinning out with distance
  const house = (() => {
    const b = new Buf();
    b.add(proto('farbox', () => new THREE.BoxGeometry(1, 1, 1)), mat(0, 0.5, 0, 1, 1, 1), rgb('#f1e6d2'));
    b.add(proto('farroof', () => new THREE.ConeGeometry(0.75, 0.32, 4, 1).rotateY(Math.PI / 4)), mat(0, 1.16, 0, 1, 1, 1), rgb('#c0603e'));
    return b.geometry();
  })();
  const spots: number[] = [];
  for (let r = 0; r < R.n - 1; r++) {
    for (let c = 0; c < R.n - 1; c++) {
      const cx = R.x0 + (c + 0.5) * R.step, cz = R.y0 + (r + 0.5) * R.step;
      if (inner(cx, cz, 30)) continue;
      const dx = Math.max(near.x0 - cx, 0, cx - near.x1), dz = Math.max(near.z0 - cz, 0, cz - near.z1);
      const d = Math.hypot(dx, dz);
      const n = d < 900 ? 4 : d < 2200 ? 2 : d < 4000 ? 1 : 0;
      for (let k = 0; k < n; k++) {
        const x = cx + (rnd() - 0.5) * R.step, z = cz + (rnd() - 0.5) * R.step;
        const h = hr(x, z);
        if (h < 2 || inner(x, z, 15)) continue;
        // not on steep slopes
        if (Math.abs(hr(x + 15, z) - hr(x - 15, z)) > 12 || Math.abs(hr(x, z + 15) - hr(x, z - 15)) > 12) continue;
        if (Math.sin(x * 0.0021 + z * 0.0013) * Math.sin(z * 0.0019 - x * 0.0007) > 0.6) continue; // parks
        spots.push(x, h, z);
      }
    }
  }
  if (spots.length) {
    const count = spots.length / 3;
    const im = new THREE.InstancedMesh(house, M.houses, count);
    const col = new THREE.Color();
    const tints = ['#ffffff', '#f6e3c4', '#f3d0c2', '#e2e6cf', '#f4ead9', '#e9d6b8'];
    for (let i = 0; i < count; i++) {
      const [x, h, z] = [spots[i * 3], spots[i * 3 + 1], spots[i * 3 + 2]];
      const w = 8 + rnd() * 8, dd = 7 + rnd() * 6, hh = 7 + rnd() * 12;
      im.setMatrixAt(i, mat(x, h - 1.5, z, w, hh, dd, Math.floor(rnd() * 4) * (Math.PI / 2) + (rnd() - 0.5) * 0.3));
      im.setColorAt(i, col.set(tints[Math.floor(rnd() * tints.length)]));
    }
    im.instanceMatrix.needsUpdate = true;
    im.computeBoundingSphere();
    group.add(im);
  }

  // landmarks
  const plain = new Buf();
  const STONE = rgb('#ece3d3'), LEAD = rgb('#7d8994'), GOLD = rgb('#d9b25a');
  const BOX = proto('box', () => new THREE.BoxGeometry(1, 1, 1));
  const CYL = proto('farcyl', () => new THREE.CylinderGeometry(1, 1, 1, 10));
  const CONE = proto('farcone', () => new THREE.ConeGeometry(1, 1, 10));
  const DOME = proto('fardome', () => new THREE.SphereGeometry(1, 16, 6, 0, Math.PI * 2, 0, Math.PI / 2));
  const at = (lat: number, lon: number) => latLonToWorld(world, lat, lon);
  const ground = (x: number, z: number) => Math.max(0, hr(x, z));
  for (const m of MARKS) {
    if (m.kind === 'mosque' || m.kind === 'tower' || m.kind === 'mast' || m.kind === 'cluster' || m.kind === 'galata' || m.kind === 'maiden') {
      const [x, z] = at(m.lat, m.lon);
      if (inner(x, z, -40) && x > 0 && z > 0 && x < world.w && z < world.h) continue; // the map draws its own
      const g = ground(x, z);
      // seen from kilometres away, landmarks are drawn larger than life
      const big = Math.min(1.8, 1 + Math.hypot(Math.max(near.x0 - x, 0, x - near.x1), Math.max(near.z0 - z, 0, z - near.z1)) / 2500);
      if (m.kind === 'galata') galataTower(plain, x, g, z, big);
      else if (m.kind === 'maiden') maidenTower(plain, x, 0, z, big);
      else if (m.kind === 'mosque') {
        const mr = m.r * big, mtop = m.top * big, mmh = m.mh * big;
        const wall = m.wall ? rgb(m.wall) : STONE;
        const base = mtop - mr * 1.35;
        plain.add(BOX, mat(x, g + base / 2, z, mr * 4.2, base, mr * 4.2), wall);
        for (const [ox, oz] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) plain.add(DOME, mat(x + ox * mr * 1.2, g + base, z + oz * mr * 1.2, mr * 0.62, mr * 0.55, mr * 0.62), LEAD);
        plain.add(CYL, mat(x, g + base + mr * 0.2, z, mr * 1.03, mr * 0.4, mr * 1.03), wall);
        plain.add(DOME, mat(x, g + base + mr * 0.38, z, mr, mr * 0.92, mr), LEAD);
        plain.add(CYL, mat(x, g + mtop + 1.5, z, 0.4, 3, 0.4), GOLD);
        for (let k = 0; k < m.minarets; k++) {
          const a = (k / m.minarets) * Math.PI * 2 + Math.PI / 4;
          const d = mr * (m.minarets > 4 && k % 3 === 1 ? 3.6 : 2.6);
          const mx = x + Math.cos(a) * d, mz = z + Math.sin(a) * d;
          plain.add(CYL, mat(mx, g + mmh / 2, mz, 1.6, mmh, 1.6), STONE);
          plain.add(CYL, mat(mx, g + mmh * 0.8, mz, 2.3, 0.8, 2.3), STONE);
          plain.add(CONE, mat(mx, g + mmh + 4, mz, 1.75, 8, 1.75), LEAD);
        }
      } else if (m.kind === 'tower') {
        plain.add(CYL, mat(x, g + m.h / 2, z, m.r, m.h, m.r), rgb(m.color));
        plain.add(CONE, mat(x, g + m.h + m.cone / 2, z, m.r * 1.1, m.cone, m.r * 1.1), LEAD);
      } else if (m.kind === 'mast') {
        plain.add(CYL, mat(x, g + m.h / 2, z, 5, m.h, 5), rgb('#dcdcdc'));
        plain.add(CYL, mat(x, g + m.h * 0.75, z, 11, 14, 11), rgb('#b8c0c8'));
        plain.add(CYL, mat(x, g + m.h + 20, z, 1.2, 40, 1.2), rgb('#c94b3a'));
      } else {
        const tr = mulberry(Math.round(x));
        for (let k = 0; k < m.n; k++) {
          const tx = x + (tr() - 0.5) * m.spread, tz = z + (tr() - 0.5) * m.spread;
          const h = m.lo + tr() * (m.hi - m.lo), w = 20 + tr() * 18;
          plain.add(BOX, mat(tx, ground(tx, tz) + h / 2, tz, w, h, w * (0.7 + tr() * 0.5), tr() * 1.5), mixRGB(rgb('#7f97ad'), rgb('#cfd8de'), tr()));
        }
      }
    } else if (m.kind === 'bridge' || m.kind === 'deck') {
      const [ax, az] = at(m.a[0], m.a[1]), [bx, bz] = at(m.b[0], m.b[1]);
      const len = Math.hypot(bx - ax, bz - az), ux = (bx - ax) / len, uz = (bz - az) / len, nx = -uz, nz = ux;
      const ry = -Math.atan2(uz, ux);
      if (m.kind === 'deck') {
        plain.add(BOX, mat((ax + bx) / 2, 4, (az + bz) / 2, len, 1.6, 26, ry), rgb('#8c8f93'));
        continue;
      }
      const deckC = rgb('#c9ccd0'), towerC = rgb('#e7e3da'), cableC = rgb('#5a5e63');
      // the deck runs on past the towers until it meets the land on each side
      const reach = (sx: number, sz: number, dir: number) => {
        let s = 0;
        while (s < 900 && ground(sx + ux * dir * s, sz + uz * dir * s) < m.deck - 6) s += 20;
        return s;
      };
      const ea = reach(ax, az, -1), eb = reach(bx, bz, 1);
      const sx = ax - ux * ea, sz = az - uz * ea, total = len + ea + eb;
      plain.add(BOX, mat(sx + ux * total / 2, m.deck, sz + uz * total / 2, total, 5, 33, ry), deckC);
      for (const [tx, tz] of [[ax, az], [bx, bz]]) {
        for (const s of [1, -1]) plain.add(BOX, mat(tx + nx * 15 * s, m.towers / 2, tz + nz * 15 * s, 10, m.towers, 7, ry), towerC);
        for (const f of [0.45, 0.75, 0.98]) plain.add(BOX, mat(tx, m.towers * f, tz, 6, 6, 36, ry), towerC);
      }
      // the main cables sag between the towers and run down to the anchors
      const seg = 24;
      for (const s of [1, -1]) {
        const cable = (x0: number, z0: number, y0: number, x1: number, z1: number, y1: number, sag: number) => {
          for (let k = 0; k < seg; k++) {
            const t0 = k / seg, t1 = (k + 1) / seg;
            const yA = y0 + (y1 - y0) * t0 - sag * 4 * t0 * (1 - t0), yB = y0 + (y1 - y0) * t1 - sag * 4 * t1 * (1 - t1);
            const pA = [x0 + (x1 - x0) * t0, yA, z0 + (z1 - z0) * t0], pB = [x0 + (x1 - x0) * t1, yB, z0 + (z1 - z0) * t1];
            const L = Math.hypot(pB[0] - pA[0], pB[1] - pA[1], pB[2] - pA[2]);
            const m4 = new THREE.Matrix4().lookAt(new THREE.Vector3(...pA), new THREE.Vector3(...pB), new THREE.Vector3(0, 1, 0));
            m4.multiply(new THREE.Matrix4().makeScale(3, 3, L));
            m4.setPosition((pA[0] + pB[0]) / 2, (pA[1] + pB[1]) / 2, (pA[2] + pB[2]) / 2);
            plain.add(BOX, m4, cableC);
          }
        };
        const oxs = nx * 15 * s, ozs = nz * 15 * s;
        cable(ax + oxs, az + ozs, m.towers, bx + oxs, bz + ozs, m.towers, m.towers - m.deck - 4);
        // hangers from the main cable down to the deck
        const sag = m.towers - m.deck - 4;
        for (let k = 1; k < 24; k++) {
          const t = k / 24, top = m.towers - sag * 4 * t * (1 - t);
          if (top - m.deck < 4) continue;
          plain.add(BOX, mat(ax + (bx - ax) * t + oxs, (top + m.deck) / 2, az + (bz - az) * t + ozs, 1.2, top - m.deck, 1.2, ry), cableC);
        }
        cable(sx + oxs, sz + ozs, m.deck + 2, ax + oxs, az + ozs, m.towers, 8);
        cable(bx + oxs, bz + ozs, m.towers, bx + ux * eb + oxs, bz + uz * eb + ozs, m.deck + 2, 8);
      }
    }
  }
  if (!plain.empty) group.add(new THREE.Mesh(plain.geometry(), M.plain));
  void scale;
  return group;
}
