import * as THREE from 'three';

// Soft "clay" modelling: shapes are signed distance fields blended with a smooth union,
// so arms grow out of shoulders and noses out of faces without seams, the way characters
// in animated films look. The field is turned into a smooth mesh with surface nets, with
// normals from the field's gradient and a colour per vertex from the nearest shape.

type V3 = [number, number, number];
type Rgb = [number, number, number];

interface Shape {
  d: (x: number, y: number, z: number) => number; // signed distance
  lo: V3; hi: V3; // bounds, already grown by the blend radius
  col: Rgb;
  k: number; // how softly it melts into what came before (metres)
  bias: number; // wins the colour where shapes touch
  paint?: number; // colour only: no shape, tints what lies inside by this much
}

function rgbOf(hex: string): Rgb {
  const c = new THREE.Color(hex).convertSRGBToLinear();
  return [c.r, c.g, c.b];
}

// smooth minimum and maximum (polynomial, Inigo Quilez)
function smin(a: number, b: number, k: number) {
  if (k <= 0) return Math.min(a, b);
  const h = Math.max(k - Math.abs(a - b), 0) / k;
  return Math.min(a, b) - h * h * k * 0.25;
}
function smax(a: number, b: number, k: number) {
  return -smin(-a, -b, k);
}

function ellipsoidD(cx: number, cy: number, cz: number, rx: number, ry: number, rz: number) {
  return (x: number, y: number, z: number) => {
    const px = (x - cx) / rx, py = (y - cy) / ry, pz = (z - cz) / rz;
    const k0 = Math.sqrt(px * px + py * py + pz * pz);
    const qx = px / rx, qy = py / ry, qz = pz / rz;
    const k1 = Math.sqrt(qx * qx + qy * qy + qz * qz) || 1e-9;
    return (k0 * (k0 - 1)) / k1;
  };
}

// a limb: a cone with round ends, radius r1 at a and r2 at b
function roundConeD(a: V3, b: V3, r1: number, r2: number) {
  const bax = b[0] - a[0], bay = b[1] - a[1], baz = b[2] - a[2];
  const l2 = bax * bax + bay * bay + baz * baz;
  const rr = r1 - r2;
  const a2 = l2 - rr * rr;
  const il2 = 1 / l2;
  return (x: number, y: number, z: number) => {
    const pax = x - a[0], pay = y - a[1], paz = z - a[2];
    const yy = pax * bax + pay * bay + paz * baz;
    const zz = yy - l2;
    const xx = pax * l2 - bax * yy, xy = pay * l2 - bay * yy, xz = paz * l2 - baz * yy;
    const x2 = xx * xx + xy * xy + xz * xz;
    const y2 = yy * yy * l2;
    const z2 = zz * zz * l2;
    const k = Math.sign(rr) * rr * rr * x2;
    if (Math.sign(zz) * a2 * z2 > k) return Math.sqrt(x2 + z2) * il2 - r2;
    if (Math.sign(yy) * a2 * y2 < k) return Math.sqrt(x2 + y2) * il2 - r1;
    return (Math.sqrt(x2 * a2 * il2) + yy * rr) * il2 - r1;
  };
}

// a box with rounded edges, turned by ry about y then rz about z
function roundBoxD(c: V3, h: V3, r: number, ry = 0, rz = 0) {
  const cy = Math.cos(-ry), sy = Math.sin(-ry), cz = Math.cos(-rz), sz = Math.sin(-rz);
  return (x: number, y: number, z: number) => {
    let px = x - c[0], py = y - c[1], pz = z - c[2];
    // undo z then y rotation
    let t = px * cz - py * sz;
    py = px * sz + py * cz;
    px = t;
    t = px * cy + pz * sy;
    pz = -px * sy + pz * cy;
    px = t;
    const qx = Math.abs(px) - h[0] + r, qy = Math.abs(py) - h[1] + r, qz = Math.abs(pz) - h[2] + r;
    const ox = Math.max(qx, 0), oy = Math.max(qy, 0), oz = Math.max(qz, 0);
    return Math.sqrt(ox * ox + oy * oy + oz * oz) + Math.min(Math.max(qx, qy, qz), 0) - r;
  };
}

export class Sculpt {
  shapes: Shape[] = [];

  private add(d: Shape['d'], lo: V3, hi: V3, color: string, k: number, bias: number, paint?: number) {
    const g = k + 0.01;
    this.shapes.push({ d, lo: [lo[0] - g, lo[1] - g, lo[2] - g], hi: [hi[0] + g, hi[1] + g, hi[2] + g], col: rgbOf(color), k, bias, paint });
    return this;
  }

  ellipsoid(c: V3, r: V3, color: string, k = 0.02, bias = 0) {
    return this.add(ellipsoidD(c[0], c[1], c[2], r[0], r[1], r[2]), [c[0] - r[0], c[1] - r[1], c[2] - r[2]], [c[0] + r[0], c[1] + r[1], c[2] + r[2]], color, k, bias);
  }

  /** an ellipsoid with another ellipsoid cut out of it (a headscarf around the face, a cap) */
  shell(c: V3, r: V3, cut: { c: V3; r: V3 } | { n: V3; h: number }, color: string, k = 0.02, bias = 0) {
    const outer = ellipsoidD(c[0], c[1], c[2], r[0], r[1], r[2]);
    const inner = 'r' in cut
      ? ellipsoidD(cut.c[0], cut.c[1], cut.c[2], cut.r[0], cut.r[1], cut.r[2])
      : (x: number, y: number, z: number) => cut.h - (x * cut.n[0] + y * cut.n[1] + z * cut.n[2]); // keep n·p > h
    const d = 'r' in cut ? (x: number, y: number, z: number) => smax(outer(x, y, z), -inner(x, y, z), 0.008) : (x: number, y: number, z: number) => smax(outer(x, y, z), inner(x, y, z), 0.008);
    return this.add(d, [c[0] - r[0], c[1] - r[1], c[2] - r[2]], [c[0] + r[0], c[1] + r[1], c[2] + r[2]], color, k, bias);
  }

  limb(a: V3, b: V3, r1: number, r2: number, color: string, k = 0.02, bias = 0) {
    const m = Math.max(r1, r2);
    return this.add(roundConeD(a, b, r1, r2),
      [Math.min(a[0], b[0]) - m, Math.min(a[1], b[1]) - m, Math.min(a[2], b[2]) - m],
      [Math.max(a[0], b[0]) + m, Math.max(a[1], b[1]) + m, Math.max(a[2], b[2]) + m], color, k, bias);
  }

  box(c: V3, h: V3, r: number, color: string, k = 0.01, bias = 0, ry = 0, rz = 0) {
    const m = Math.hypot(h[0], h[1], h[2]);
    return this.add(roundBoxD(c, h, r, ry, rz), [c[0] - m, c[1] - m, c[2] - m], [c[0] + m, c[1] + m, c[2] + m], color, k, bias);
  }

  /** colour only: tints the surface inside the ellipsoid (cheeks, a hairline, lips) */
  paint(c: V3, r: V3, color: string, amount = 1) {
    return this.add(ellipsoidD(c[0], c[1], c[2], r[0], r[1], r[2]), [c[0] - r[0], c[1] - r[1], c[2] - r[2]], [c[0] + r[0], c[1] + r[1], c[2] + r[2]], color, 0, 0, amount);
  }

  dist(x: number, y: number, z: number) {
    let d = 1e9;
    for (const s of this.shapes) {
      if (s.paint !== undefined) continue;
      if (x < s.lo[0] || y < s.lo[1] || z < s.lo[2] || x > s.hi[0] || y > s.hi[1] || z > s.hi[2]) continue;
      d = smin(d, s.d(x, y, z), s.k);
    }
    return d;
  }

  /** where a ray along -x from in front first meets the surface at height y, side z */
  front(y: number, z: number, from = 0.4) {
    let x = from;
    for (let i = 0; i < 400 && x > -from; i++) {
      const d = this.dist(x, y, z);
      if (d < 0.0004) return x;
      x -= Math.min(0.01, Math.max(0.0005, d * 0.9));
    }
    return x;
  }

  color(x: number, y: number, z: number, out: number[]) {
    // the nearest shape gives the colour, blended softly over a few millimetres where shapes
    // meet; shapes with a bias win there
    const ds: number[] = [], cs: Rgb[] = [];
    let best = 1e9;
    for (const s of this.shapes) {
      if (s.paint !== undefined) continue;
      if (x < s.lo[0] || y < s.lo[1] || z < s.lo[2] || x > s.hi[0] || y > s.hi[1] || z > s.hi[2]) continue;
      const d = s.d(x, y, z) - s.bias;
      ds.push(d);
      cs.push(s.col);
      if (d < best) best = d;
    }
    let r = 0, g = 0, b = 0, sum = 0;
    for (let i = 0; i < ds.length; i++) {
      const w = Math.exp(-(ds[i] - best) / 0.0022);
      if (w < 1e-3) continue;
      r += cs[i][0] * w;
      g += cs[i][1] * w;
      b += cs[i][2] * w;
      sum += w;
    }
    if (sum > 0) {
      r /= sum;
      g /= sum;
      b /= sum;
    } else r = g = b = 0.8;
    for (const s of this.shapes) {
      if (s.paint === undefined) continue;
      if (x < s.lo[0] || y < s.lo[1] || z < s.lo[2] || x > s.hi[0] || y > s.hi[1] || z > s.hi[2]) continue;
      const d = s.d(x, y, z);
      if (d >= 0) continue;
      let w = Math.min(1, -d / 0.012);
      w = w * w * (3 - 2 * w) * s.paint;
      r += (s.col[0] - r) * w;
      g += (s.col[1] - g) * w;
      b += (s.col[2] - b) * w;
    }
    out[0] = r;
    out[1] = g;
    out[2] = b;
  }

  /** Mesh the surface with cells of size `cell` (metres). */
  build(cell: number): THREE.BufferGeometry {
    const lo: V3 = [1e9, 1e9, 1e9], hi: V3 = [-1e9, -1e9, -1e9];
    for (const s of this.shapes) {
      if (s.paint !== undefined) continue;
      for (let i = 0; i < 3; i++) {
        lo[i] = Math.min(lo[i], s.lo[i]);
        hi[i] = Math.max(hi[i], s.hi[i]);
      }
    }
    const nx = Math.ceil((hi[0] - lo[0]) / cell) + 2, ny = Math.ceil((hi[1] - lo[1]) / cell) + 2, nz = Math.ceil((hi[2] - lo[2]) / cell) + 2;
    const ox = lo[0] - cell, oy = lo[1] - cell, oz = lo[2] - cell;
    const f = new Float32Array(nx * ny * nz);
    const at = (i: number, j: number, k: number) => i + nx * (j + ny * k);
    for (let k = 0; k < nz; k++) for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) f[at(i, j, k)] = this.dist(ox + i * cell, oy + j * cell, oz + k * cell);

    // one vertex per cell that the surface crosses, at the mean of its edge crossings
    const vid = new Int32Array(nx * ny * nz).fill(-1);
    const pos: number[] = [];
    const corners = [[0, 0, 0], [1, 0, 0], [0, 1, 0], [1, 1, 0], [0, 0, 1], [1, 0, 1], [0, 1, 1], [1, 1, 1]];
    const edges = [[0, 1], [2, 3], [4, 5], [6, 7], [0, 2], [1, 3], [4, 6], [5, 7], [0, 4], [1, 5], [2, 6], [3, 7]];
    const v = new Float32Array(8);
    for (let k = 0; k < nz - 1; k++) for (let j = 0; j < ny - 1; j++) for (let i = 0; i < nx - 1; i++) {
      let inside = 0;
      for (let c = 0; c < 8; c++) {
        v[c] = f[at(i + corners[c][0], j + corners[c][1], k + corners[c][2])];
        if (v[c] < 0) inside++;
      }
      if (inside === 0 || inside === 8) continue;
      let sx = 0, sy = 0, sz = 0, n = 0;
      for (const [a, b] of edges) {
        if (v[a] < 0 === v[b] < 0) continue;
        const t = v[a] / (v[a] - v[b]);
        sx += corners[a][0] + (corners[b][0] - corners[a][0]) * t;
        sy += corners[a][1] + (corners[b][1] - corners[a][1]) * t;
        sz += corners[a][2] + (corners[b][2] - corners[a][2]) * t;
        n++;
      }
      vid[at(i, j, k)] = pos.length / 3;
      pos.push(ox + (i + sx / n) * cell, oy + (j + sy / n) * cell, oz + (k + sz / n) * cell);
    }

    // a quad around every grid edge that the surface crosses
    const idx: number[] = [];
    const quad = (a: number, b: number, c: number, d: number, flip: boolean) => {
      if (a < 0 || b < 0 || c < 0 || d < 0) return;
      if (flip) idx.push(a, c, b, a, d, c);
      else idx.push(a, b, c, a, c, d);
    };
    for (let k = 1; k < nz - 1; k++) for (let j = 1; j < ny - 1; j++) for (let i = 1; i < nx - 1; i++) {
      const a = f[at(i, j, k)] < 0;
      if (a !== f[at(i + 1, j, k)] < 0) // edge along x: cells around it in y and z
        quad(vid[at(i, j - 1, k - 1)], vid[at(i, j, k - 1)], vid[at(i, j, k)], vid[at(i, j - 1, k)], !a);
      if (a !== f[at(i, j + 1, k)] < 0)
        quad(vid[at(i - 1, j, k - 1)], vid[at(i - 1, j, k)], vid[at(i, j, k)], vid[at(i, j, k - 1)], !a);
      if (a !== f[at(i, j, k + 1)] < 0)
        quad(vid[at(i - 1, j - 1, k)], vid[at(i, j - 1, k)], vid[at(i, j, k)], vid[at(i - 1, j, k)], !a);
    }

    // normals from the field, colours from the shapes
    const nv = pos.length / 3;
    const nrm = new Float32Array(nv * 3), col = new Float32Array(nv * 3);
    const e = cell * 0.5, rgb = [0, 0, 0];
    for (let q = 0; q < nv; q++) {
      const x = pos[q * 3], y = pos[q * 3 + 1], z = pos[q * 3 + 2];
      const gx = this.dist(x + e, y, z) - this.dist(x - e, y, z);
      const gy = this.dist(x, y + e, z) - this.dist(x, y - e, z);
      const gz = this.dist(x, y, z + e) - this.dist(x, y, z - e);
      const l = Math.hypot(gx, gy, gz) || 1;
      nrm[q * 3] = gx / l;
      nrm[q * 3 + 1] = gy / l;
      nrm[q * 3 + 2] = gz / l;
      this.color(x, y, z, rgb);
      col[q * 3] = rgb[0];
      col[q * 3 + 1] = rgb[1];
      col[q * 3 + 2] = rgb[2];
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    g.setAttribute('normal', new THREE.BufferAttribute(nrm, 3));
    g.setAttribute('color', new THREE.BufferAttribute(col, 3));
    g.setIndex(idx);
    g.computeBoundingSphere();
    return g;
  }
}
