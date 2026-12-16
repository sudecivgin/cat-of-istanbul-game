import * as THREE from 'three';

// A growing triangle soup with positions, normals, vertex colours and texture coordinates.
// World axes: x east, y up, z south (the map's y). Faces are wound so their front side
// faces the normal that is passed in, whatever order the corners come in.

export type V3 = [number, number, number];
export type RGB = [number, number, number];

const tmpA = new THREE.Vector3();
const tmpB = new THREE.Vector3();
const tmpN = new THREE.Matrix3();
const tmpC = new THREE.Color();

export function rgb(hex: string, k = 1): RGB {
  tmpC.set(hex); // converted to the linear working colour space
  return [tmpC.r * k, tmpC.g * k, tmpC.b * k];
}
export const scale = (c: RGB, k: number): RGB => [c[0] * k, c[1] * k, c[2] * k];
export const mixRGB = (a: RGB, b: RGB, t: number): RGB => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];

export class Buf {
  // added to the height of everything written while it is set: the ground level under a building
  static lift = 0;
  p: number[] = [];
  n: number[] = [];
  c: number[] = [];
  uv: number[] = [];

  get empty() {
    return this.p.length === 0;
  }

  private v(p: V3, n: V3, c: RGB, uv: [number, number]) {
    this.p.push(p[0], p[1] + Buf.lift, p[2]);
    this.n.push(n[0], n[1], n[2]);
    this.c.push(c[0], c[1], c[2]);
    this.uv.push(uv[0], uv[1]);
  }

  private facing(a: V3, b: V3, c: V3, n: V3) {
    const ux = b[0] - a[0], uy = b[1] - a[1], uz = b[2] - a[2];
    const vx = c[0] - a[0], vy = c[1] - a[1], vz = c[2] - a[2];
    const cx = uy * vz - uz * vy, cy = uz * vx - ux * vz, cz = ux * vy - uy * vx;
    return cx * n[0] + cy * n[1] + cz * n[2] >= 0;
  }

  tri(a: V3, b: V3, c: V3, n: V3, col: RGB | [RGB, RGB, RGB], uv: [number, number][] = [[0, 0], [0, 0], [0, 0]]) {
    const cs = (Array.isArray(col[0]) ? col : [col, col, col]) as [RGB, RGB, RGB];
    if (this.facing(a, b, c, n)) {
      this.v(a, n, cs[0], uv[0]);
      this.v(b, n, cs[1], uv[1]);
      this.v(c, n, cs[2], uv[2]);
    } else {
      this.v(a, n, cs[0], uv[0]);
      this.v(c, n, cs[2], uv[2]);
      this.v(b, n, cs[1], uv[1]);
    }
  }

  // a, b, c, d go round the quad
  quad(a: V3, b: V3, c: V3, d: V3, n: V3, col: RGB | [RGB, RGB, RGB, RGB], uv: [number, number][] = [[0, 0], [1, 0], [1, 1], [0, 1]]) {
    const cs = (Array.isArray(col[0]) ? col : [col, col, col, col]) as [RGB, RGB, RGB, RGB];
    this.tri(a, b, c, n, [cs[0], cs[1], cs[2]], [uv[0], uv[1], uv[2]]);
    this.tri(a, c, d, n, [cs[0], cs[2], cs[3]], [uv[0], uv[2], uv[3]]);
  }

  // Appends a ready-made geometry, moved by m and painted one colour.
  add(geo: THREE.BufferGeometry, m: THREE.Matrix4, col: RGB) {
    const g = geo.index ? geo.toNonIndexed() : geo;
    const pos = g.getAttribute('position');
    const nor = g.getAttribute('normal');
    const uv = g.getAttribute('uv');
    tmpN.getNormalMatrix(m);
    for (let i = 0; i < pos.count; i++) {
      tmpA.fromBufferAttribute(pos, i).applyMatrix4(m);
      tmpB.fromBufferAttribute(nor, i).applyMatrix3(tmpN).normalize();
      this.p.push(tmpA.x, tmpA.y + Buf.lift, tmpA.z);
      this.n.push(tmpB.x, tmpB.y, tmpB.z);
      this.c.push(col[0], col[1], col[2]);
      if (uv) this.uv.push(uv.getX(i), uv.getY(i));
      else this.uv.push(0, 0);
    }
  }

  geometry() {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(this.p, 3));
    g.setAttribute('normal', new THREE.Float32BufferAttribute(this.n, 3));
    g.setAttribute('color', new THREE.Float32BufferAttribute(this.c, 3));
    g.setAttribute('uv', new THREE.Float32BufferAttribute(this.uv, 2));
    g.computeBoundingSphere();
    return g;
  }
}

// Prototype shapes, made once and reused.
const protos = new Map<string, THREE.BufferGeometry>();
export function proto(key: string, make: () => THREE.BufferGeometry) {
  let g = protos.get(key);
  if (!g) {
    const m = make();
    g = m.index ? m.toNonIndexed() : m;
    protos.set(key, g);
  }
  return g;
}

const M = new THREE.Matrix4();
const Q = new THREE.Quaternion();
const E = new THREE.Euler();
const S = new THREE.Vector3();
const P = new THREE.Vector3();
export function mat(x: number, y: number, z: number, sx = 1, sy = 1, sz = 1, ry = 0, rx = 0, rz = 0) {
  E.set(rx, ry, rz);
  Q.setFromEuler(E);
  return M.compose(P.set(x, y, z), Q, S.set(sx, sy, sz));
}
