import * as THREE from 'three';

// A cartoon car, shared by the moving traffic and the cars parked along the kerbs: a soft,
// rounded body, a bubble cabin with a coloured roof, fat wheels with bright hubs and round
// headlamps. About 4 m long, facing +x, standing on y = 0. Every part is non-indexed with smooth
// normals so it can be merged straight into a block buffer.

export type CarPart = 'paint' | 'glass' | 'tyre' | 'hub' | 'lamp' | 'tail';
export interface CarGeo { part: CarPart; geo: THREE.BufferGeometry }

const sgnPow = (v: number, e: number) => Math.sign(v) * Math.abs(v) ** e;

// A sphere pulled out towards a box with soft corners (a superellipsoid). shape() can bend it
// further; theta0/theta1 take only a band of it, so a cabin can be split into glass and roof.
function blob(
  hx: number, hy: number, hz: number, ex: number, ey: number,
  cx: number, cy: number, w: number, h: number,
  shape?: (p: THREE.Vector3, yn: number) => void, theta0 = 0, theta1 = Math.PI,
) {
  const g = new THREE.SphereGeometry(1, w, h, 0, Math.PI * 2, theta0, theta1 - theta0);
  const pos = g.getAttribute('position');
  const p = new THREE.Vector3();
  for (let i = 0; i < pos.count; i++) {
    p.fromBufferAttribute(pos, i);
    const yn = p.y;
    p.set(sgnPow(p.x, ex) * hx, sgnPow(p.y, ey) * hy, sgnPow(p.z, ex) * hz);
    shape?.(p, yn);
    pos.setXYZ(i, p.x + cx, p.y + cy, p.z);
  }
  g.computeVertexNormals();
  return g.toNonIndexed();
}

let cache: CarGeo[] | null = null;
let rich: CarGeo[] | null = null;

// The cabin narrows towards the roof and leans back, so the windscreen slopes.
const cabinShape = (p: THREE.Vector3, yn: number) => {
  const t = (yn + 1) / 2;
  p.x = p.x * (1 - 0.22 * t) - 0.18 * t;
  p.z *= 1 - 0.12 * t;
};

function build(detail: number): CarGeo[] {
  const out: CarGeo[] = [];
  const W = Math.round(10 * detail), Hs = Math.round(7 * detail);
  // the body: low and rounded, a little higher at the back
  out.push({ part: 'paint', geo: blob(2.0, 0.36, 0.86, 0.38, 0.55, 0, 0.64, W + 2, Hs, (p) => {
    p.y += 0.05 * (-p.x / 2);
  }) });
  // the cabin: glass all round, with the roof in the car's colour
  const cut = Math.PI * 0.3;
  out.push({ part: 'paint', geo: blob(1.18, 0.4, 0.76, 0.45, 0.6, -0.25, 0.98, W + 2, Math.max(3, Math.round(3 * detail)), cabinShape, 0, cut) });
  out.push({ part: 'glass', geo: blob(1.18, 0.4, 0.76, 0.45, 0.6, -0.25, 0.98, W + 2, Math.max(4, Math.round(5 * detail)), cabinShape, cut, Math.PI * 0.75) });
  // fat wheels and bright hubs
  const seg = Math.round(10 * detail);
  const tyre = new THREE.CylinderGeometry(0.36, 0.36, 0.3, seg).rotateX(Math.PI / 2).toNonIndexed();
  const hub = new THREE.CircleGeometry(0.17, Math.round(8 * detail)).toNonIndexed(); // a disc facing +z
  for (const x of [1.3, -1.3]) {
    for (const z of [0.76, -0.76]) {
      out.push({ part: 'tyre', geo: tyre.clone().translate(x, 0.36, z) });
      const h = hub.clone();
      if (z < 0) h.rotateY(Math.PI);
      out.push({ part: 'hub', geo: h.translate(x, 0.36, z + Math.sign(z) * 0.155) });
    }
  }
  // round headlamps like eyes, small red lamps at the back
  const eye = new THREE.SphereGeometry(1, Math.round(6 * detail), Math.round(4 * detail)).toNonIndexed();
  const tail = new THREE.SphereGeometry(1, 5, 3).toNonIndexed();
  for (const z of [0.52, -0.52]) {
    out.push({ part: 'lamp', geo: eye.clone().scale(0.09, 0.13, 0.15).translate(1.92, 0.74, z) });
    out.push({ part: 'tail', geo: tail.clone().scale(0.06, 0.08, 0.14).translate(-1.98, 0.82, z) });
  }
  return out;
}

// The parked cars use a lighter version, the moving ones (seen close up) a smoother one.
export function carGeos(smooth = false) {
  if (smooth) return (rich ??= build(1.6));
  return (cache ??= build(1));
}

export const CAR_PART_COLORS: Record<Exclude<CarPart, 'paint'>, string> = {
  glass: '#33485c',
  tyre: '#26272a',
  hub: '#e8e4da',
  lamp: '#fff4cf',
  tail: '#d0372c',
};
