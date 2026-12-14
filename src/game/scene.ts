import { Skia, FillType } from '@shopify/react-native-skia';
import type { SkPath, SkColor } from '@shopify/react-native-skia';
import type { LevelDef } from './levels';
import { World, latLonToWorld } from './world';
import { isoX, isoY } from './iso';

export type Layer = 'water' | 'green' | 'pitch' | 'plaza' | 'street' | 'path' | 'steps' | 'main';
export const LAYERS: Layer[] = ['water', 'green', 'pitch', 'plaza', 'street', 'path', 'steps', 'main'];

export interface Bounds { minX: number; maxX: number; minY: number; maxY: number }
export interface Chunk extends Bounds { layers: Partial<Record<Layer, SkPath>>; blds: number[]; trees: number[] }
export interface Bld extends Bounds {
  d: number; h: number; kind: string; name: string;
  roof: SkPath; light: SkPath; dark: SkPath; win: SkPath | null; edge: SkPath;
  wall: SkColor; wallDark: SkColor; roofC: SkColor;
  domes: { X: number; Y: number; r: number }[];
  minarets: { X: number; Y: number; h: number }[];
  cone: { X: number; Y: number; rx: number; ry: number; top: number } | null;
}
export interface Scene extends Bounds { chunks: Chunk[]; blds: Bld[]; trees: number[]; lanes: SkPath | null; land: SkPath; size: number; cols: number }

const scenes = new Map<string, Scene>();

const shade = (hex: string, k: number) => {
  const n = parseInt(hex.slice(1), 16);
  const f = (v: number) => Math.max(0, Math.min(255, Math.round(v * k)));
  return `rgb(${f(n >> 16)},${f((n >> 8) & 255)},${f(n & 255)})`;
};

function ringPath(rings: number[][]) {
  const b = Skia.PathBuilder.Make();
  for (const r of rings) {
    for (let i = 0; i < r.length; i += 2) {
      const X = isoX(r[i], r[i + 1]), Y = isoY(r[i], r[i + 1]);
      if (i === 0) b.moveTo(X, Y);
      else b.lineTo(X, Y);
    }
    b.close();
  }
  b.setFillType(FillType.EvenOdd);
  return b;
}

function circleRing(cx: number, cy: number, r: number, n = 14) {
  const out: number[] = [];
  for (let i = 0; i < n; i++) out.push(cx + Math.cos((i / n) * Math.PI * 2) * r, cy + Math.sin((i / n) * Math.PI * 2) * r);
  return out;
}

function inside(x: number, y: number, r: number[]) {
  let c = false;
  for (let i = 0, j = r.length - 2; i < r.length; j = i, i += 2) {
    const yi = r[i + 1], yj = r[j + 1];
    if (yi > y !== yj > y && x < ((r[j] - r[i]) * (y - yi)) / (yj - yi) + r[i]) c = !c;
  }
  return c;
}

const hash = (i: number) => ((i * 2654435761) >>> 0) % 9973;

export function getScene(level: LevelDef, world: World): Scene {
  const cached = scenes.get(level.id);
  if (cached) return cached;
  const data = world.data;
  const { size, cols, rows, cells } = data.ground;

  const chunks: Chunk[] = cells.map((cell, i) => {
    const x0 = (i % cols) * size, y0 = Math.floor(i / cols) * size, x1 = x0 + size, y1 = y0 + size;
    const layers: Partial<Record<Layer, SkPath>> = {};
    for (const k of LAYERS) {
      if (cell[k]) {
        const b = Skia.PathBuilder.Make();
        for (const poly of cell[k]) b.addPath(ringPath(poly).build());
        b.setFillType(FillType.EvenOdd);
        layers[k] = b.build();
      }
    }
    return { layers, blds: [], trees: [], minX: isoX(x0, y1), maxX: isoX(x1, y0), minY: isoY(x0, y0), maxY: isoY(x1, y1) };
  });
  const chunkAt = (x: number, y: number) => {
    const c = Math.max(0, Math.min(cols - 1, Math.floor(x / size)));
    const r = Math.max(0, Math.min(rows - 1, Math.floor(y / size)));
    return chunks[r * cols + c];
  };

  // A few places get their own look.
  const red = data.pois.find((p) => p.n.includes('Fener Rum Lisesi'));
  const list = data.buildings.map((b) => ({ h: b[0], kind: b[1], ring: b[2], name: b[3] ?? '', wall: '' }));
  if (level.id === 'uskudar') {
    const [kx, ky] = latLonToWorld(world, 41.02111, 29.00408);
    list.push({ h: 7, kind: 'house', ring: [kx - 9, ky - 5, kx + 7, ky - 5, kx + 7, ky + 5, kx - 9, ky + 5], name: '', wall: '#f3efe6' });
    list.push({ h: 24, kind: 'tower', ring: circleRing(kx + 3, ky, 3.4), name: 'Kız Kulesi', wall: '#f6f2ea' });
  }

  const blds: Bld[] = [];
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
    let { h, kind } = b;
    let wall = b.wall || level.walls[hash(idx) % level.walls.length];
    let roofC = level.roofs[hash(idx + 7) % level.roofs.length];
    if (kind === 'mosque') {
      wall = '#e9e2d2';
      roofC = '#d8cfbd';
      h = Math.max(h, area > 1500 ? 16 : 9);
    } else if (kind === 'church' || kind === 'synagogue') {
      wall = '#dccab0';
      roofC = '#a8472f';
    } else if (kind === 'tower') {
      wall = b.wall || '#c9b18a';
      roofC = '#5b6470';
    } else if (kind === 'school') wall = '#d8c3a5';
    if (red && inside(red.x, red.y, r)) {
      wall = '#b5462f';
      roofC = '#7d2a1d';
      h = Math.max(h, 18);
    }

    const roof = Skia.PathBuilder.Make();
    const light = Skia.PathBuilder.Make();
    const dark = Skia.PathBuilder.Make();
    const win = Skia.PathBuilder.Make();
    let wins = 0;
    let minX = Infinity, maxX = -Infinity, minY = Infinity, maxY = -Infinity;
    const sgn = area2 > 0 ? 1 : -1;
    for (let i = 0; i < n; i++) {
      const ax = r[i * 2], ay = r[i * 2 + 1];
      const j = (i + 1) % n;
      const bx = r[j * 2], by = r[j * 2 + 1];
      const X = isoX(ax, ay);
      if (i === 0) roof.moveTo(X, isoY(ax, ay, h));
      else roof.lineTo(X, isoY(ax, ay, h));
      minX = Math.min(minX, X);
      maxX = Math.max(maxX, X);
      minY = Math.min(minY, isoY(ax, ay, h));
      maxY = Math.max(maxY, isoY(ax, ay));
      const ex = bx - ax, ey = by - ay;
      const len = Math.hypot(ex, ey) || 1;
      const nx = (sgn * ey) / len, ny = (-sgn * ex) / len; // outward normal
      if (nx + ny <= 0.02) continue; // faces away from the camera
      const target = nx - ny > 0 ? light : dark;
      target.moveTo(isoX(ax, ay), isoY(ax, ay)).lineTo(isoX(bx, by), isoY(bx, by))
        .lineTo(isoX(bx, by), isoY(bx, by, h)).lineTo(isoX(ax, ay), isoY(ax, ay, h)).close();
      if ((kind === 'house' || kind === 'school') && len >= 2.6 && h >= 4 && wins < 140) {
        const floors = Math.floor((h - 0.8) / 3.2);
        const count = Math.floor(len / 2.8);
        for (let f = 0; f < floors; f++) {
          const z0 = f * 3.2 + 1.2, z1 = z0 + 1.35;
          for (let k = 0; k < count; k++) {
            const t = (k + 0.5) / count, hw = 0.45 / len;
            const px0 = ax + ex * (t - hw), py0 = ay + ey * (t - hw);
            const px1 = ax + ex * (t + hw), py1 = ay + ey * (t + hw);
            win.moveTo(isoX(px0, py0), isoY(px0, py0, z0)).lineTo(isoX(px1, py1), isoY(px1, py1, z0))
              .lineTo(isoX(px1, py1), isoY(px1, py1, z1)).lineTo(isoX(px0, py0), isoY(px0, py0, z1)).close();
            wins++;
          }
        }
      }
    }
    roof.close();
    const roofPath = roof.build();

    const domes: Bld['domes'] = [];
    const minarets: Bld['minarets'] = [];
    let cone: Bld['cone'] = null;
    if (kind === 'mosque' && area > 60) {
      const rd = Math.min(Math.sqrt(area) * 0.3, 17);
      if (area > 2000) {
        for (const [ox, oy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
          const x = cx + ox * rd * 1.05, y = cy + oy * rd * 1.05;
          domes.push({ X: isoX(x, y), Y: isoY(x, y, h), r: rd * 0.55 });
        }
      }
      domes.push({ X: isoX(cx, cy), Y: isoY(cx, cy, h), r: rd });
      minY = Math.min(minY, isoY(cx, cy, h) - rd);
      const count = b.name === 'Sultan Ahmet Camii' ? 6 : b.name === 'Ayasofya' ? 4 : area > 1500 ? 2 : area > 150 ? 1 : 0;
      const mh = area > 3000 ? 48 : area > 800 ? 34 : 24;
      for (let s = 0; s < count; s++) {
        let best = -1, bd = -1;
        for (let i = 0; i < n; i++) {
          const a = (Math.atan2(r[i * 2 + 1] - cy, r[i * 2] - cx) + Math.PI * 2) % (Math.PI * 2);
          if (Math.floor((a / (Math.PI * 2)) * count) !== s) continue;
          const d = Math.hypot(r[i * 2] - cx, r[i * 2 + 1] - cy);
          if (d > bd) {
            bd = d;
            best = i;
          }
        }
        if (best >= 0) {
          const x = r[best * 2], y = r[best * 2 + 1];
          minarets.push({ X: isoX(x, y), Y: isoY(x, y), h: mh });
          minY = Math.min(minY, isoY(x, y, mh + 6));
        }
      }
    }
    if (kind === 'tower') {
      const rr = Math.sqrt(area / Math.PI);
      cone = { X: isoX(cx, cy), Y: isoY(cx, cy, h), rx: rr * 1.22, ry: rr * 0.71, top: rr * 1.7 };
      minY = Math.min(minY, isoY(cx, cy, h) - rr * 1.7);
    }

    const bld: Bld = {
      d: cx + cy, h, kind, name: b.name, roof: roofPath, light: light.build(), dark: dark.build(),
      win: wins ? win.build() : null, edge: roofPath,
      wall: Skia.Color(wall), wallDark: Skia.Color(shade(wall.startsWith('#') ? wall : '#cccccc', 0.72)),
      roofC: Skia.Color(roofC), domes, minarets, cone, minX, maxX, minY, maxY,
    };
    chunkAt(cx, cy).blds.push(blds.length);
    blds.push(bld);
  });

  const trees = data.trees;
  for (let i = 0; i < trees.length; i += 2) chunkAt(trees[i], trees[i + 1]).trees.push(i);

  let lanes: SkPath | null = null;
  const lb = Skia.PathBuilder.Make();
  let any = false;
  for (const [cls, pts] of data.roads) {
    if (cls !== 'main') continue;
    for (let i = 0; i < pts.length; i += 2) {
      const X = isoX(pts[i], pts[i + 1]), Y = isoY(pts[i], pts[i + 1]);
      if (i === 0) lb.moveTo(X, Y);
      else lb.lineTo(X, Y);
    }
    any = true;
  }
  if (any) lanes = Skia.Path.Dash(lb.build(), 1.6, 2.2, 0);

  const W = world.w, H = world.h;
  const land = Skia.PathBuilder.Make().moveTo(isoX(0, 0), isoY(0, 0)).lineTo(isoX(W, 0), isoY(W, 0))
    .lineTo(isoX(W, H), isoY(W, H)).lineTo(isoX(0, H), isoY(0, H)).close().build();

  const scene: Scene = {
    chunks, blds, trees, lanes, land, size, cols,
    minX: isoX(0, H), maxX: isoX(W, 0), minY: isoY(0, 0), maxY: isoY(W, H),
  };
  scenes.set(level.id, scene);
  return scene;
}
