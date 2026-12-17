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

// Smooth value noise that wraps around an n-pixel tile, for soft patches.
function wrapNoise(n: number, cells: number, seed: number) {
  const rnd = mulberry(seed);
  const g = Array.from({ length: cells * cells }, () => rnd());
  const at = (i: number, j: number) => g[((j + cells) % cells) * cells + ((i + cells) % cells)];
  return (x: number, y: number) => {
    const fx = (x / n) * cells, fy = (y / n) * cells;
    const i = Math.floor(fx), j = Math.floor(fy);
    const u = fx - i, v = fy - j, su = u * u * (3 - 2 * u), sv = v * v * (3 - 2 * v);
    return (at(i, j) * (1 - su) + at(i + 1, j) * su) * (1 - sv) + (at(i, j + 1) * (1 - su) + at(i + 1, j + 1) * su) * sv;
  };
}

// Asphalt, 4 m square: fine grit, worn lighter patches, a darker repair patch and a thin crack.
export function asphaltTexture() {
  const N = 128;
  const img = new Img(N, N);
  const rnd = mulberry(51);
  const wear = wrapNoise(N, 4, 52), wear2 = wrapNoise(N, 9, 53);
  for (let y = 0; y < N; y++) {
    for (let x = 0; x < N; x++) {
      const w = 0.6 * wear(x, y) + 0.4 * wear2(x, y);
      let v = 0.88 + (w - 0.5) * 0.16 + (rnd() - 0.5) * 0.12;
      if (rnd() < 0.03) v += 0.12; // light stones in the mix
      img.set(x, y, grey(v), 0);
    }
  }
  // a patched rectangle where the road was dug up
  img.rect(70, 18, 112, 44, () => grey(0.8 + rnd() * 0.06), 0);
  // a crack wandering across
  let cx = 10, cy = 90;
  for (let k = 0; k < 70; k++) {
    img.set(((cx % N) + N) % N, ((cy % N) + N) % N, grey(0.62), 0);
    cx += 1;
    cy += rnd() < 0.5 ? (rnd() < 0.5 ? -1 : 1) : 0;
  }
  return img.texture();
}

// Sea water, 32 m square: turquoise with deeper patches, the light lines of ripples and sun glints.
// The stage slides it slowly so the water seems to move.
export function waterTexture() {
  const N = 256;
  const img = new Img(N, N);
  const rnd = mulberry(91);
  const a = wrapNoise(N, 3, 92), b = wrapNoise(N, 8, 93), c = wrapNoise(N, 17, 94);
  const DEEP = hex('#1b6f8f'), MID = hex('#2a9db6'), LIGHT = hex('#9fe0e2');
  for (let y = 0; y < N; y++) {
    for (let x = 0; x < N; x++) {
      const n = 0.55 * a(x, y) + 0.3 * b(x, y) + 0.15 * c(x, y);
      let col = mix(DEEP, MID, Math.max(0, Math.min(1, (n - 0.25) * 2)));
      // ripples: thin bright lines along the contours of the finer noise
      const r1 = Math.abs(b(x, y) - 0.5), r2 = Math.abs(c(x, y) - 0.45);
      if (r1 < 0.014) col = mix(col, LIGHT, 0.55 * (1 - r1 / 0.014));
      if (r2 < 0.01) col = mix(col, LIGHT, 0.35 * (1 - r2 / 0.01));
      if (rnd() < 0.0025) col = mix(col, [255, 255, 255], 0.85); // glints
      img.set(x, y, col);
    }
  }
  return img.texture();
}

// The foam a boat leaves behind: a white V that fades out towards the back (u across, v along).
export function wakeTexture() {
  const W = 64, H = 128;
  const img = new Img(W, H);
  const rnd = mulberry(95);
  for (let y = 0; y < H; y++) {
    const t = y / (H - 1); // 1 at the boat, 0 far behind
    const spread = 0.12 + (1 - t) * 0.38;
    for (let x = 0; x < W; x++) {
      const u = Math.abs(x / (W - 1) - 0.5);
      const arm = Math.exp(-(((u - spread) / 0.05) ** 2)); // the two arms of the V
      const middle = Math.exp(-((u / (0.06 + (1 - t) * 0.1)) ** 2)) * t; // churned water right behind
      const v = Math.min(1, arm * 0.9 + middle) * t ** 0.8 * (0.75 + rnd() * 0.25);
      img.set(x, y, [255, 255, 255], Math.round(v * 230));
    }
  }
  return img.texture(false);
}

// Open ground between the houses, 6 m square: packed earth and old concrete, with grit.
export function yardTexture() {
  const N = 128;
  const img = new Img(N, N);
  const rnd = mulberry(71);
  const big = wrapNoise(N, 3, 72), mid = wrapNoise(N, 8, 73);
  for (let y = 0; y < N; y++) {
    for (let x = 0; x < N; x++) {
      const v = 0.92 + (big(x, y) - 0.5) * 0.08 + (mid(x, y) - 0.5) * 0.06 + (rnd() - 0.5) * 0.05;
      img.set(x, y, grey(v), 0);
    }
  }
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

// ---- faces

export interface FaceLook {
  skin: string; iris: string; brow: string; lips: string;
  lashes?: boolean; // longer lashes and a darker lid line
  blush?: number; // 0..1
  child?: boolean; // bigger eyes
  lines?: boolean; // a few soft lines for older people
}

// A face painted for the front of the egg-shaped head in props.ts.
// u runs across the face from the person's right to left as seen from the front, v from chin (0) to crown (1).
export function faceTexture(f: FaceLook) {
  const N = 128;
  const img = new Img(N, N);
  const skin = hex(f.skin);
  const shadowC = mix(skin, [96, 52, 40], 0.3);
  // u, v in 0..1; features placed in face proportions (see props.ts for the mapping)
  type Layer = { col: RGB; a: number; inside: (u: number, v: number) => boolean };
  const layers: Layer[] = [];
  const ell = (cu: number, cv: number, ru: number, rv: number) => (u: number, v: number) => ((u - cu) / ru) ** 2 + ((v - cv) / rv) ** 2 < 1;
  const add = (col: RGB, a: number, inside: Layer['inside']) => layers.push({ col, a, inside });
  const eyeV = 0.545, eyeDU = 0.135;
  const eW = f.child ? 0.07 : 0.064, eH = f.child ? 0.046 : 0.038; // big, round cartoon eyes
  // soft shading at the temples and under the cheekbones
  for (const s of [-1, 1]) {
    add(shadowC, 0.18, ell(0.5 + s * 0.42, 0.5, 0.12, 0.3));
    add(shadowC, 0.1, ell(0.5 + s * 0.2, 0.3, 0.09, 0.06));
  }
  if (f.blush) for (const s of [-1, 1]) add([232, 120, 120], 0.22 * f.blush, ell(0.5 + s * 0.16, 0.42, 0.065, 0.045));
  for (const s of [-1, 1]) {
    const cu = 0.5 + s * eyeDU;
    // almond eye: white, iris, pupil, highlight
    const almond = (u: number, v: number) => {
      const x = (u - cu) / eW;
      if (Math.abs(x) >= 1) return false;
      const top = eH * (1 - x * x) * (1 + 0.25 * x * s); // a little higher toward the outer corner
      const bot = eH * 0.9 * (1 - x * x);
      return v < eyeV + top && v > eyeV - bot;
    };
    add([246, 244, 240], 1, almond);
    const ir = f.child ? 0.033 : 0.028;
    add(hex(f.iris), 1, (u, v) => almond(u, v) && (u - cu) ** 2 + ((v - eyeV) * 1.1) ** 2 < ir * ir);
    add([18, 12, 10], 1, (u, v) => almond(u, v) && (u - cu) ** 2 + (v - eyeV) ** 2 < (ir * 0.45) ** 2);
    add([255, 255, 255], 0.95, ell(cu + 0.01, eyeV + 0.011, 0.008, 0.009));
    // upper lid line
    const lidW = f.lashes ? 0.009 : 0.005;
    add(f.lashes ? [30, 20, 18] : mix(skin, [40, 25, 20], 0.7), 1, (u, v) => {
      const x = (u - cu) / eW;
      if (Math.abs(x) > (f.lashes ? 1.12 : 1)) return false;
      const top = eyeV + eH * (1 - Math.min(1, x * x)) * (1 + 0.25 * x * s);
      return v >= top - 0.002 && v < top + lidW + (f.lashes ? 0.006 * Math.max(0, x * s) : 0);
    });
    if (f.lashes) {
      // a few lashes sweeping up at the outer corner
      for (let k = 0; k < 4; k++) {
        const x0 = cu + s * eW * (0.35 + k * 0.2);
        add([30, 20, 18], 1, (u, v) => {
          const t = (v - (eyeV + eH * 0.55)) / 0.022;
          if (t < 0 || t > 1) return false;
          return Math.abs(u - (x0 + s * t * 0.012)) < 0.0035 * (1 - t * 0.6);
        });
      }
    }
    // a soft crease above the eye
    add(shadowC, 0.35, (u, v) => {
      const x = (u - cu) / (eW * 1.05);
      if (Math.abs(x) > 1) return false;
      const y = eyeV + eH * 1.9 * (1 - x * x * 0.8);
      return Math.abs(v - y) < 0.004;
    });
    // eyebrows: thinner and more arched for women
    const bw = f.lashes ? 0.008 : 0.013;
    add(hex(f.brow), 0.95, (u, v) => {
      const x = (u - cu) / 0.072;
      if (x * s < -0.9 || x * s > 1.05) return false;
      const y = eyeV + 0.085 + (f.lashes ? 0.022 : 0.012) * (1 - (x * s - 0.1) ** 2) - 0.012 * x * s;
      return Math.abs(v - y) < bw * (1 - 0.4 * Math.max(0, x * s));
    });
    if (f.lines) add(shadowC, 0.4, (u, v) => {
      const x = (u - (cu + s * eW * 1.25)) / 0.03;
      return Math.abs(x) < 1 && Math.abs(v - (eyeV - 0.005 + x * 0.012 * s)) < 0.003;
    });
  }
  // nose: shading down one side, a tip and two nostrils
  add(shadowC, 0.22, (u, v) => v > 0.38 && v < 0.53 && u > 0.47 && u < 0.485);
  add(shadowC, 0.35, ell(0.5, 0.37, 0.028, 0.012));
  for (const s of [-1, 1]) add([90, 50, 45], 0.55, ell(0.5 + s * 0.016, 0.37, 0.007, 0.0045));
  // lips: a bow-shaped upper lip and a fuller lower lip with a slight smile
  const mV = 0.265, mW = f.lashes ? 0.06 : 0.065;
  const lipC = hex(f.lips);
  add(mix(lipC, [255, 255, 255], 0.0), 1, (u, v) => {
    const x = (u - 0.5) / mW;
    if (Math.abs(x) >= 1) return false;
    const smile = 0.012 * x * x;
    const top = mV + smile + 0.014 * (1 - x * x) * (1 - 0.35 * Math.exp(-((x / 0.18) ** 2)));
    const bot = mV + smile - 0.02 * (1 - x * x);
    return v < top && v > bot;
  });
  add(mix(lipC, [40, 10, 10], 0.55), 1, (u, v) => {
    const x = (u - 0.5) / mW;
    if (Math.abs(x) >= 1) return false;
    return Math.abs(v - (mV + 0.012 * x * x)) < 0.0028;
  });
  add([255, 255, 255], 0.25, ell(0.51, mV - 0.011, 0.016, 0.0035));
  if (f.lines) for (const s of [-1, 1]) add(shadowC, 0.35, (u, v) => {
    const t = (v - 0.24) / 0.1;
    return t > 0 && t < 1 && Math.abs(u - (0.5 + s * (0.085 + t * 0.03))) < 0.003;
  });

  const SS = [0.25, 0.75];
  for (let y = 0; y < N; y++) {
    for (let x = 0; x < N; x++) {
      let c: RGB = [skin[0], skin[1], skin[2]];
      for (const L of layers) {
        let cov = 0;
        for (const sy of SS) for (const sx of SS) if (L.inside((x + sx) / N, (y + sy) / N)) cov++;
        if (cov) c = mix(c, L.col, (cov / 4) * L.a);
      }
      img.set(x, y, c);
    }
  }
  const t = img.texture(false);
  t.wrapS = t.wrapT = THREE.ClampToEdgeWrapping;
  return t;
}

// ---------------------------------------------------------------- graffiti
// An atlas of 8 pieces, 4 across and 2 down, each 256 x 128: bubble letters, tags, a cat stencil,
// a heart, a mural sun. Shapes are distance fields: inside < 0, so outlines come for free.
export const GRAFFITI_CELLS = 8;
type Shape = (x: number, y: number) => number;
const ell = (cx: number, cy: number, rx: number, ry: number, rot = 0): Shape => (x, y) => {
  const c = Math.cos(rot), s = Math.sin(rot);
  const u = ((x - cx) * c + (y - cy) * s) / rx, v = (-(x - cx) * s + (y - cy) * c) / ry;
  return (Math.hypot(u, v) - 1) * Math.min(rx, ry);
};
const seg = (ax: number, ay: number, bx: number, by: number, r: number): Shape => (x, y) => {
  const dx = bx - ax, dy = by - ay, l2 = dx * dx + dy * dy || 1;
  const t = Math.max(0, Math.min(1, ((x - ax) * dx + (y - ay) * dy) / l2));
  return Math.hypot(x - ax - dx * t, y - ay - dy * t) - r;
};
const union = (...s: Shape[]): Shape => (x, y) => Math.min(...s.map((f) => f(x, y)));
const minus = (a: Shape, b: Shape): Shape => (x, y) => Math.max(a(x, y), -b(x, y));

export function graffitiTexture() {
  const W = 1024, H = 256, CW = 256, CH = 128;
  const img = new Img(W, H);
  const rnd = mulberry(4242);
  const PAL: RGB[] = [hex('#ff4f8b'), hex('#ffd23f'), hex('#3ec1d3'), hex('#7bd389'), hex('#ff7a3d'), hex('#a77bff'), hex('#f6f3ec'), hex('#ff5a5a')];
  const BLACK: RGB = [24, 22, 26];
  const paint = (cell: number, layers: { s: Shape; fill: RGB | ((x: number, y: number) => RGB); line?: number; lineC?: RGB }[], wear = 0.12) => {
    const ox = (cell % 4) * CW, oy = Math.floor(cell / 4) * CH;
    for (let y = 2; y < CH - 2; y++) {
      for (let x = 2; x < CW - 2; x++) {
        let c: RGB | null = null;
        for (const L of layers) {
          const d = L.s(x, y);
          if (d < 0) c = typeof L.fill === 'function' ? L.fill(x, y) : L.fill;
          else if (L.line && d < L.line) c = L.lineC ?? BLACK;
        }
        if (!c) continue;
        // sprayed paint wears off the plaster in places
        const n = Math.sin(x * 0.37 + y * 0.11) * Math.sin(y * 0.29 - x * 0.07) * 0.5 + 0.5;
        if (rnd() < wear * n * n) continue;
        img.set(ox + x, oy + (CH - 1 - y), c, 255);
      }
    }
  };
  // 0, 4: bubble letters, a few fat blobs leaning on each other, with drips
  for (const cell of [0, 4]) {
    const fill = PAL[Math.floor(rnd() * 6)], fill2 = PAL[Math.floor(rnd() * 6)];
    const letters: Shape[] = [];
    const n = 4 + Math.floor(rnd() * 2);
    for (let i = 0; i < n; i++) {
      const cx = 40 + i * (176 / (n - 1)), cy = 62 + (rnd() - 0.5) * 12, h = 34 + rnd() * 8;
      const kind = Math.floor(rnd() * 3);
      if (kind === 0) letters.push(minus(ell(cx, cy, 24, h, (rnd() - 0.5) * 0.4), ell(cx, cy, 8, h * 0.35)));
      else if (kind === 1) letters.push(union(seg(cx - 12, cy - h + 10, cx - 12, cy + h - 10, 13), ell(cx + 6, cy - h * 0.4, 18, h * 0.45), ell(cx + 8, cy + h * 0.4, 18, h * 0.45)));
      else letters.push(union(seg(cx - 14, cy + h - 12, cx, cy - h + 10, 13), seg(cx, cy - h + 10, cx + 14, cy + h - 12, 13), seg(cx - 8, cy + 6, cx + 8, cy + 6, 9)));
    }
    const body = union(...letters);
    const drips = union(...Array.from({ length: 5 }, () => {
      const x = 30 + rnd() * 196;
      return seg(x, 80, x, 96 + rnd() * 22, 2.2);
    }));
    const shine = union(...Array.from({ length: n }, (_, i) => ell(34 + i * (176 / (n - 1)), 44, 6, 3, -0.4)));
    paint(cell, [
      { s: (x, y) => body(x + 4, y - 5), fill: BLACK }, // a dark shadow behind
      { s: body, fill: (x, y) => (y < 64 ? fill : fill2), line: 4 },
      { s: (x, y) => Math.max(drips(x, y), -body(x, y) - 30) , fill },
      { s: (x, y) => Math.max(shine(x, y), body(x, y)), fill: hex('#ffffff') },
    ]);
  }
  // 1, 5: tags, fast loops of a marker
  for (const cell of [1, 5]) {
    const pts: [number, number][] = [];
    let x = 30, y = 64;
    for (let i = 0; i < 26; i++) {
      x += 6 + rnd() * 3;
      y = 64 + Math.sin(i * 1.7 + rnd()) * (18 + rnd() * 14);
      pts.push([x, y]);
    }
    const strokes = pts.slice(1).map(([bx, by], i) => seg(pts[i][0], pts[i][1], bx, by, 3.2));
    strokes.push(seg(28, 96, 220, 88, 2.6));
    const c = [BLACK, hex('#2b4bd6'), hex('#d62b4b')][Math.floor(rnd() * 3)];
    paint(cell, [{ s: union(...strokes), fill: c }], 0.05);
  }
  // 2: a sitting cat, sprayed through a stencil
  {
    const cat = union(
      ell(128, 82, 30, 34), ell(128, 42, 20, 18),
      seg(112, 30, 108, 14, 6), seg(144, 30, 148, 14, 6),
      seg(156, 104, 190, 96, 7), seg(190, 96, 196, 76, 7),
    );
    const eyes = union(ell(121, 42, 3, 4), ell(135, 42, 3, 4));
    paint(2, [
      { s: ell(128, 64, 70, 56), fill: hex('#3ec1d3') },
      { s: cat, fill: BLACK },
      { s: (x, y) => Math.max(eyes(x, y), cat(x, y)), fill: hex('#ffd23f') },
    ], 0.06);
  }
  // 3: a heart with a ribbon
  {
    const heart = union(ell(108, 56, 28, 26), ell(148, 56, 28, 26), seg(84, 66, 128, 108, 10), seg(172, 66, 128, 108, 10), ell(128, 76, 40, 24));
    paint(3, [{ s: heart, fill: hex('#ff4f8b'), line: 4 }, { s: seg(60, 70, 196, 54, 6), fill: hex('#ffd23f'), line: 3 }]);
  }
  // 6: a mural sun with rays over a line of sea
  {
    const rays = union(...Array.from({ length: 12 }, (_, i) => {
      const a = (i / 12) * Math.PI * 2;
      return seg(128 + Math.cos(a) * 34, 60 + Math.sin(a) * 34, 128 + Math.cos(a) * 52, 60 + Math.sin(a) * 52, 5);
    }));
    paint(6, [
      { s: (x, y) => Math.max(Math.abs(y - 100) - 10, Math.abs(x - 128) - 110), fill: (x, y) => (Math.sin(x * 0.2) * 3 + y < 100 ? hex('#3ec1d3') : hex('#2b7bb8')) },
      { s: rays, fill: hex('#ffd23f') },
      { s: ell(128, 60, 28, 28), fill: hex('#ff7a3d'), line: 3 },
    ], 0.06);
  }
  // 7: big letters on a block of colour
  {
    const col = PAL[Math.floor(rnd() * 6)];
    const box = (x: number, y: number) => Math.max(Math.abs(x - 128) - 112, Math.abs(y - 64) - 40);
    const bars = union(
      seg(40, 40, 40, 88, 7), seg(40, 40, 64, 40, 7), seg(40, 64, 60, 64, 7), seg(40, 88, 64, 88, 7),
      seg(84, 40, 84, 88, 7), seg(108, 40, 108, 88, 7), seg(84, 40, 108, 88, 7),
      seg(130, 40, 130, 88, 7), seg(130, 40, 154, 40, 7), seg(130, 64, 150, 64, 7),
      seg(176, 40, 176, 88, 7), seg(176, 88, 206, 88, 7),
    );
    paint(7, [{ s: box, fill: col }, { s: bars, fill: hex('#f6f3ec'), line: 3 }], 0.08);
  }
  return img.texture(false);
}

// Pavement: square stone slabs in a running bond, four to a tile.
export function pavingTexture() {
  const img = new Img(64, 64);
  const rnd = mulberry(77);
  const shade = Array.from({ length: 16 }, () => 0.86 + rnd() * 0.16);
  for (let y = 0; y < 64; y++) {
    const row = Math.floor(y / 16);
    for (let x = 0; x < 64; x++) {
      const xx = (x + (row % 2) * 8) % 64;
      const col = Math.floor(xx / 16);
      const ex = Math.min(xx % 16, 15 - (xx % 16)), ey = Math.min(y % 16, 15 - (y % 16));
      const e = Math.min(ex, ey);
      const g = e < 1 ? 0.62 : e < 2 ? 0.86 : 1;
      img.set(x, y, grey(shade[row * 4 + col] * g * (0.97 + rnd() * 0.05)), 0);
    }
  }
  return img.texture();
}

// The city seen from far away: a carpet of small roofs and the streets between them.
export function carpetTexture() {
  const img = new Img(128, 128);
  const rnd = mulberry(9);
  img.rect(0, 0, 128, 128, (x, y) => grey(Math.round(226 + (x * 7 + y * 13) % 9)));
  const roofs: RGB[] = [hex('#c76a45'), hex('#b9573a'), hex('#d0805a'), hex('#e9e2d6'), hex('#d8d2c6'), hex('#a95238')];
  for (let i = 0; i < 260; i++) {
    const w = 5 + Math.floor(rnd() * 7), h = 4 + Math.floor(rnd() * 6);
    const x0 = Math.floor(rnd() * 128), y0 = Math.floor(rnd() * 128);
    const c = roofs[Math.floor(rnd() * roofs.length)];
    for (let y = 0; y < h; y++) {
      for (let x = 0; x < w; x++) {
        const shade = y < h / 2 ? 1 : 0.86; // the two slopes of a roof
        img.set((x0 + x) % 128, (y0 + y) % 128, [Math.round(c[0] * shade), Math.round(c[1] * shade), Math.round(c[2] * shade)]);
      }
    }
  }
  // a few straight streets
  for (const y of [20, 61, 103]) img.rect(0, y, 128, y + 2, grey(205));
  for (const x of [37, 90]) img.rect(x, 0, x + 2, 128, grey(205));
  return img.texture();
}

// ---- landmark textures

// Rough coursed stone: rows of blocks of uneven length, each a slightly different shade, in pale mortar.
function masonry(img: Img, rnd: () => number, x0: number, y0: number, x1: number, y1: number, rowH: number, shades: RGB[], mortar: RGB, vary = 0.12) {
  for (let y = y0; y < y1; ) {
    const h = Math.max(2, Math.round(rowH * (0.8 + rnd() * 0.4)));
    for (let x = x0 - Math.floor(rnd() * rowH * 2); x < x1; ) {
      const w = Math.max(3, Math.round(rowH * (1.2 + rnd() * 1.6)));
      const base = shades[Math.floor(rnd() * shades.length)];
      const k = 1 + (rnd() - 0.5) * vary * 2;
      for (let yy = y; yy < Math.min(y + h, y1); yy++) {
        for (let xx = Math.max(x, x0); xx < Math.min(x + w, x1); xx++) {
          const edge = yy === y || xx === x;
          const n = 1 + (rnd() - 0.5) * 0.08;
          img.set(xx, yy, edge ? mortar : (base.map((c) => Math.min(255, c * k * n)) as RGB));
        }
      }
      x += w;
    }
    y += h;
  }
}

// A window with a round arch on top: a frame of lighter stone around dark glass or an opening.
function archWindow(img: Img, cx: number, y0: number, w: number, h: number, inner: RGB, frame: RGB, f = 1) {
  const r = w / 2;
  const inside = (x: number, y: number, rr: number, hh: number) => {
    const dx = x - cx;
    if (Math.abs(dx) > rr) return false;
    const top = y0 + hh - rr;
    if (y < y0 || y > y0 + hh) return false;
    return y <= top || dx * dx + (y - top) ** 2 <= rr * rr;
  };
  for (let y = Math.floor(y0 - f); y <= y0 + h + f; y++) {
    for (let x = Math.floor(cx - r - f); x <= cx + r + f; x++) {
      if (inside(x, y, r, h)) {
        const t = (y - y0) / h; // a little lighter towards the top, as glass catches the sky
        img.set(((x % img.w) + img.w) % img.w, y, mix(inner, mix(inner, [200, 215, 225], 0.35), t * 0.6));
      } else if (inside(x, y + f, r + f, h + 2 * f)) img.set(((x % img.w) + img.w) % img.w, y, frame);
    }
  }
}

const GALATA_STONE: RGB[] = [hex('#a99b84'), hex('#b3a68f'), hex('#9d927f'), hex('#b8a98c'), hex('#a39785')];
const GALATA_MORTAR = hex('#cfc5b2');

// The body of Galata Tower, 44 m high and once round it: rubble stone, darker and greener near the
// ground, with small arched windows in staggered rows, a door, and the band of corbels under the gallery.
export function galataBodyTexture() {
  const W = 512, H = 512, pm = H / 44; // pixels per metre up the tower
  const img = new Img(W, H);
  const rnd = mulberry(301);
  masonry(img, rnd, 0, 0, W, H, 5, GALATA_STONE, GALATA_MORTAR);
  // weathering: darker at the foot, streaks running down
  for (let y = 0; y < H; y++) {
    for (let x = 0; x < W; x++) {
      const i = (y * W + x) * 4;
      const foot = Math.max(0, 1 - y / (pm * 5)) * 0.18;
      const streak = (Math.sin(x * 0.37) * Math.sin(x * 0.11 + 1.3) > 0.6 ? 0.06 : 0) * (y / H);
      const k = 1 - foot - streak;
      img.d[i] *= k; img.d[i + 1] *= k * 1.01; img.d[i + 2] *= k;
    }
  }
  const GLASS = hex('#23292f'), FRAME = hex('#d6ccb8');
  [8, 14.5, 21, 27.5, 34, 39].forEach((m, row) => {
    for (let c = 0; c < 8; c++) {
      const cx = ((c + (row % 2) * 0.5) / 8) * W + 20;
      archWindow(img, cx, Math.round(m * pm), 9, 20, GLASS, FRAME, 2);
    }
  });
  archWindow(img, W / 2, 0, 18, 40, hex('#3b2a20'), FRAME, 3); // the door
  // corbels under the gallery: light stone brackets with dark gaps between
  const cy = Math.round(42.4 * pm);
  img.rect(0, cy, W, H, hex('#c2b59c'));
  for (let x = 0; x < W; x += 8) img.rect(x + 5, cy, x + 8, cy + Math.round(1.2 * pm), hex('#5e5446'));
  return img.texture();
}

// The top floor of the tower: tall arched windows all the way round.
export function galataTopTexture() {
  const W = 512, H = 80;
  const img = new Img(W, H);
  const rnd = mulberry(302);
  masonry(img, rnd, 0, 0, W, H, 5, GALATA_STONE.map((c) => mix(c, [235, 228, 212], 0.15)), GALATA_MORTAR);
  for (let c = 0; c < 12; c++) archWindow(img, ((c + 0.5) / 12) * W, 12, 20, 50, hex('#2c3a47'), hex('#e3dac8'), 3);
  img.rect(0, H - 5, W, H, hex('#d8cdb7'));
  return img.texture();
}

// Iron railing: thin bars between two rails, see-through between them.
export function railingTexture() {
  const W = 32, H = 32;
  const img = new Img(W, H);
  const IRON = hex('#2b2c2e');
  img.rect(0, 0, W, H, IRON, 0);
  img.rect(0, 0, W, 3, IRON);
  img.rect(0, H - 4, W, H, IRON);
  for (let x = 0; x < W; x += 8) img.rect(x, 0, x + 2, H, IRON);
  const t = img.texture();
  t.minFilter = THREE.LinearFilter;
  t.generateMipmaps = false;
  return t;
}

// Lead roofing: grey sheets with lighter seams running up to the top.
export function leadTexture() {
  const W = 256, H = 64;
  const img = new Img(W, H);
  const rnd = mulberry(303);
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) img.set(x, y, grey(0.4 + rnd() * 0.04 + (x % 16 < 1 ? 0.1 : 0)));
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
    const i = (y * W + x) * 4;
    img.d[i] *= 0.95; img.d[i + 1] *= 1.0; img.d[i + 2] *= 1.08; // a cool blue-grey
  }
  return img.texture();
}

// One bay of the Maiden's Tower, 3 m wide and 4 m high: whitewashed stone and an arched window.
export function maidenWallTexture() {
  const W = 72, H = 96;
  const img = new Img(W, H);
  const rnd = mulberry(304);
  masonry(img, rnd, 0, 0, W, H, 5, [hex('#efe9dd'), hex('#e9e2d3'), hex('#f3eee4')], hex('#d9d1c1'), 0.04);
  archWindow(img, W / 2, 24, 22, 50, hex('#2e4153'), hex('#faf7f0'), 3);
  img.rect(0, 0, W, 3, hex('#cfc6b5')); // a plinth line at the foot of each storey
  return img.texture();
}
