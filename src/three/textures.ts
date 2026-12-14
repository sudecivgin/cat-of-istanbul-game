import * as THREE from 'three';
import { mulberry } from '../game/iso';

// Every texture is painted here in code: the native GL context has no canvas to draw images on.
// Convention for the tinted textures: alpha 0 means "plaster / tiles / stones", whose grey level is
// multiplied by the vertex colour of the face; alpha 1 means a detail painted in its own colour
// (window frames, glass, doors). See tintMaterial in materials.ts.

type RGB = [number, number, number];

class Img {
  d: Uint8Array;
  constructor(public w: number, public h: number) {
    this.d = new Uint8Array(w * h * 4);
  }
  // y grows upward: row 0 is the bottom of the texture, which is where v = 0 samples.
  set(x: number, y: number, c: RGB, a = 255) {
    if (x < 0 || y < 0 || x >= this.w || y >= this.h) return;
    const i = (y * this.w + x) * 4;
    this.d[i] = c[0];
    this.d[i + 1] = c[1];
    this.d[i + 2] = c[2];
    this.d[i + 3] = a;
  }
  rect(x0: number, y0: number, x1: number, y1: number, c: RGB | ((x: number, y: number) => RGB), a = 255) {
    for (let y = y0; y < y1; y++) for (let x = x0; x < x1; x++) this.set(x, y, typeof c === 'function' ? c(x, y) : c, a);
  }
  texture(repeat = true) {
    const t = new THREE.DataTexture(this.d, this.w, this.h, THREE.RGBAFormat);
    t.colorSpace = THREE.SRGBColorSpace;
    if (repeat) t.wrapS = t.wrapT = THREE.RepeatWrapping;
    t.magFilter = THREE.LinearFilter;
    t.minFilter = THREE.LinearMipmapLinearFilter;
    t.generateMipmaps = true;
    t.anisotropy = 4;
    t.needsUpdate = true;
    return t;
  }
}

const grey = (v: number): RGB => {
  const c = Math.max(0, Math.min(255, Math.round(v * 255)));
  return [c, c, c];
};
const hex = (h: string): RGB => {
  const n = parseInt(h.slice(1), 16);
  return [n >> 16, (n >> 8) & 255, n & 255];
};
const mix = (a: RGB, b: RGB, t: number): RGB => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t].map(Math.round) as RGB;

const FRAME = hex('#f6f3ec');
const GLASS_TOP = hex('#1f3550');
const GLASS_LOW = hex('#5b8db8');

function plaster(img: Img, seed: number) {
  const rnd = mulberry(seed);
  img.rect(0, 0, img.w, img.h, () => grey(0.9 + rnd() * 0.06), 0);
}

function glass(img: Img, x0: number, y0: number, x1: number, y1: number) {
  img.rect(x0, y0, x1, y1, (x, y) => {
    const t = (y - y0) / Math.max(1, y1 - y0);
    let c = mix(GLASS_LOW, GLASS_TOP, t);
    // a soft diagonal reflection of the evening sky
    const k = (x - x0) - (y - y0) * 0.6;
    if (k > 2 && k < 7) c = mix(c, hex('#ffd2a6'), 0.35);
    return c;
  });
}

// One bay of an upper floor: 2.6 m wide, 3 m tall, a white framed window with a sill and a lintel.
export function facadeTexture() {
  const img = new Img(64, 64);
  plaster(img, 11);
  img.rect(0, 61, 64, 64, grey(1), 0); // floor ledge
  img.rect(0, 60, 64, 61, grey(0.74), 0);
  img.rect(17, 11, 47, 14, FRAME); // sill
  img.rect(18, 10, 46, 11, hex('#b9b2a5'));
  img.rect(17, 50, 47, 54, FRAME); // lintel
  img.rect(19, 14, 45, 50, FRAME);
  glass(img, 22, 17, 42, 47);
  img.rect(31, 17, 33, 47, FRAME); // mullion
  img.rect(22, 36, 42, 38, FRAME); // transom
  return img.texture();
}

// Two bays of a ground floor, 5.2 m by 3.6 m: a barred window, then a wooden door, on a stone plinth.
export function groundTexture() {
  const img = new Img(128, 64);
  plaster(img, 12);
  const rnd = mulberry(5);
  img.rect(0, 0, 128, 8, () => mix(hex('#8f877b'), hex('#a39b8e'), rnd()));
  img.rect(0, 8, 128, 9, hex('#7a7268'));
  img.rect(0, 61, 128, 64, grey(1), 0);
  img.rect(0, 60, 128, 61, grey(0.74), 0);
  // window with an iron grille
  img.rect(18, 16, 46, 50, FRAME);
  glass(img, 21, 19, 43, 47);
  for (let x = 23; x < 43; x += 4) img.rect(x, 19, x + 1, 47, hex('#2b2b2e'));
  img.rect(21, 32, 43, 33, hex('#2b2b2e'));
  img.rect(16, 14, 48, 16, FRAME);
  // door
  img.rect(77, 9, 111, 56, FRAME);
  img.rect(80, 9, 108, 45, (x, y) => mix(hex('#5c3b26'), hex('#74503a'), ((x * 7 + y * 3) % 11) / 22));
  img.rect(83, 14, 92, 27, hex('#80583f'));
  img.rect(96, 14, 105, 27, hex('#80583f'));
  img.rect(83, 30, 92, 42, hex('#80583f'));
  img.rect(96, 30, 105, 42, hex('#80583f'));
  img.rect(93, 9, 95, 45, hex('#4a2f1f'));
  glass(img, 80, 47, 108, 53);
  img.rect(101, 25, 103, 28, hex('#d9b25a')); // handle
  return img.texture();
}

// Cut stone with an arched window, for mosques, churches and schools: 3 m by 4 m.
export function stoneTexture() {
  const img = new Img(64, 64);
  const rnd = mulberry(21);
  img.rect(0, 0, 64, 64, () => grey(0.9 + rnd() * 0.05), 0);
  for (let y = 0; y < 64; y += 8) {
    img.rect(0, y, 64, y + 1, grey(0.76), 0);
    const off = (y / 8) % 2 ? 0 : 8;
    for (let x = off; x < 64; x += 16) img.rect(x, y, x + 1, y + 8, grey(0.8), 0);
  }
  const cx = 32, top = 42, r = 9;
  const inArch = (x: number, y: number, rr: number) =>
    x >= cx - rr && x < cx + rr && y >= 12 && (y < top || Math.hypot(x + 0.5 - cx, y + 0.5 - top) < rr);
  for (let y = 10; y < 56; y++) {
    for (let x = 18; x < 46; x++) {
      if (inArch(x, y, r - 2)) img.set(x, y, mix(GLASS_LOW, GLASS_TOP, (y - 12) / 40));
      else if (inArch(x, y, r)) img.set(x, y, hex('#efe7d6'));
    }
  }
  img.rect(31, 12, 33, 48, hex('#efe7d6'));
  return img.texture();
}

// Clay roof tiles: 1.6 m square, rows of half-round tiles that overlap downhill.
export function tileTexture() {
  const img = new Img(64, 64);
  const rnd = mulberry(31);
  const rows = 6, cols = 8;
  const rh = 64 / rows, cw = 64 / cols;
  const shade: number[] = Array.from({ length: rows * cols * 2 }, () => 0.86 + rnd() * 0.2);
  for (let y = 0; y < 64; y++) {
    const row = Math.floor(y / rh);
    const fy = (y % rh) / rh; // 0 at the lower lip of the row
    for (let x = 0; x < 64; x++) {
      const xs = x + (row % 2 ? cw / 2 : 0);
      const col = Math.floor(xs / cw) % cols;
      const fx = (xs % cw) / cw;
      let v = 0.62 + 0.42 * Math.sin(Math.PI * fx);
      v *= shade[row * cols + col];
      if (fy < 0.16) v *= 0.62 + fy * 2; // shadow under the lip of the next row
      img.set(x, y, grey(Math.min(1.1, v)), 0);
    }
  }
  return img.texture();
}

// Cobblestones: 2 m square with irregular grey-beige stones.
export function cobbleTexture() {
  const img = new Img(64, 64);
  const rnd = mulberry(41);
  const n = 7;
  const pts: [number, number, number][] = [];
  for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) pts.push([(i + 0.2 + rnd() * 0.6) * (64 / n), (j + 0.2 + rnd() * 0.6) * (64 / n), 0.82 + rnd() * 0.22]);
  for (let y = 0; y < 64; y++) {
    for (let x = 0; x < 64; x++) {
      let a = 1e9, b = 1e9, v = 1;
      for (const [px, py, pv] of pts) {
        let dx = Math.abs(x - px), dy = Math.abs(y - py);
        dx = Math.min(dx, 64 - dx);
        dy = Math.min(dy, 64 - dy);
        const d = Math.hypot(dx, dy);
        if (d < a) {
          b = a;
          a = d;
          v = pv;
        } else if (d < b) b = d;
      }
      const edge = b - a; // small near the gap between two stones
      const g = edge < 1.2 ? 0.55 : edge < 2.2 ? 0.78 : 1;
      img.set(x, y, grey(v * g * (0.96 + rnd() * 0.06)), 0);
    }
  }
  return img.texture();
}

export function asphaltTexture() {
  const img = new Img(64, 64);
  const rnd = mulberry(51);
  img.rect(0, 0, 64, 64, () => grey(0.86 + rnd() * 0.14), 0);
  return img.texture();
}

// The far side of the city, painted on a ring around the player: hazy hills, houses, domes and minarets.
export function skylineTexture() {
  const W = 1024, H = 128;
  const img = new Img(W, H);
  const rnd = mulberry(61);
  const hill = (x: number, base: number, amp: number, f: number, p: number) =>
    base + amp * (0.55 * Math.sin((x / W) * Math.PI * 2 * f + p) + 0.3 * Math.sin((x / W) * Math.PI * 2 * f * 2.7 + p * 2) + 0.15 * Math.sin((x / W) * Math.PI * 2 * 9 + p));
  const far = hex('#b58fa8'), near = hex('#8e7192');
  const farTop: number[] = [], nearTop: number[] = [];
  for (let x = 0; x < W; x++) {
    farTop[x] = Math.round(hill(x, 30, 12, 3, 1.3));
    nearTop[x] = Math.round(hill(x, 20, 9, 4, 4.1));
    for (let y = 0; y < farTop[x]; y++) img.set(x, y, far);
  }
  // little houses along the far hills
  for (let x = 0; x < W; x += 3 + Math.floor(rnd() * 4)) {
    const w = 3 + Math.floor(rnd() * 5), h = 2 + Math.floor(rnd() * 5);
    const t = farTop[x];
    img.rect(x, t - 2, x + w, t + h, mix(far, hex('#e3c3c0'), 0.3 + rnd() * 0.4));
  }
  // mosques: a dome on a block, with two minarets
  for (let k = 0; k < 9; k++) {
    const x = Math.floor(((k + 0.3 + rnd() * 0.4) / 9) * W);
    const base = Math.max(farTop[x], nearTop[x]) + 3;
    const r = 6 + Math.floor(rnd() * 6);
    const col = mix(far, hex('#6f5a7c'), 0.5);
    img.rect(x - r - 2, base - 4, x + r + 2, base + 4, col);
    for (let y = 0; y <= r; y++) {
      const hw = Math.round(Math.sqrt(r * r - y * y));
      img.rect(x - hw, base + 4 + y, x + hw, base + 5 + y, col);
    }
    for (const s of [-1, 1]) {
      const mx = x + s * (r + 5);
      img.rect(mx, base - 4, mx + 2, base + r + 22, col);
      img.rect(mx - 1, base + r + 12, mx + 3, base + r + 14, col);
      img.set(mx, base + r + 22, col);
    }
  }
  for (let x = 0; x < W; x++) for (let y = 0; y < nearTop[x]; y++) img.set(x, y, near);
  for (let x = 0; x < W; x += 2 + Math.floor(rnd() * 3)) {
    const w = 2 + Math.floor(rnd() * 4), h = 2 + Math.floor(rnd() * 4);
    img.rect(x, nearTop[x] - 2, x + w, nearTop[x] + h, mix(near, hex('#d9a9a0'), 0.25 + rnd() * 0.35));
  }
  const t = img.texture();
  t.wrapT = THREE.ClampToEdgeWrapping;
  return t;
}

// A soft round shadow for under the animals.
export function blobTexture() {
  const img = new Img(32, 32);
  for (let y = 0; y < 32; y++) {
    for (let x = 0; x < 32; x++) {
      const d = Math.hypot(x - 15.5, y - 15.5) / 15.5;
      img.set(x, y, [0, 0, 0], Math.round(Math.max(0, 1 - d * d) * 140));
    }
  }
  const t = img.texture(false);
  t.colorSpace = THREE.NoColorSpace;
  return t;
}
