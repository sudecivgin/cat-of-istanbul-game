import * as THREE from 'three';
import type { CatSkin } from '../game/levels';
import type { FriendType } from '../game/engine';
import { materials } from './materials';
import { Buf, rgb } from './geom';
import { faceTexture, FaceLook, wakeTexture } from './textures';
import { carGeos, CAR_PART_COLORS } from './carshape';

// Low-poly stand-ins for the animals, people and vehicles. Models face +x; y is up.

const matCache = new Map<string, THREE.Material>();
export function lambert(hex: string, emissive?: string) {
  const k = hex + (emissive ?? '');
  let m = matCache.get(k);
  if (!m) {
    m = new THREE.MeshLambertMaterial({ color: hex, emissive: emissive ?? '#000000' });
    matCache.set(k, m);
  }
  return m;
}

const SPHERE = new THREE.SphereGeometry(1, 14, 10);
const CYL = new THREE.CylinderGeometry(1, 1, 1, 8);
const CONE4 = new THREE.ConeGeometry(1, 1, 4);
const BOX = new THREE.BoxGeometry(1, 1, 1);
const TORUS = new THREE.TorusGeometry(1, 0.32, 6, 14);
const BLOB = new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2);

function part(geo: THREE.BufferGeometry, color: string, x: number, y: number, z: number, sx: number, sy: number, sz: number, parent: THREE.Object3D, rx = 0, ry = 0, rz = 0) {
  const m = new THREE.Mesh(geo, lambert(color));
  m.position.set(x, y, z);
  m.scale.set(sx, sy, sz);
  m.rotation.set(rx, ry, rz);
  parent.add(m);
  return m;
}

function shadow(parent: THREE.Object3D, sx: number, sz: number) {
  const m = new THREE.Mesh(BLOB, materials().blob);
  m.scale.set(sx, 1, sz);
  m.position.y = 0.03;
  m.renderOrder = 1;
  parent.add(m);
  return m;
}

export interface Animal {
  root: THREE.Group; // placed and turned in the world
  body: THREE.Group; // bobs while walking
  legs: THREE.Group[];
  tail: THREE.Group[];
  head: THREE.Group;
  marker?: THREE.Object3D;
}

function legs(body: THREE.Group, color: string, paw: string, x: number, y: number, z: number, len: number, r: number) {
  const out: THREE.Group[] = [];
  for (const [sx, sz] of [[1, 1], [1, -1], [-1, 1], [-1, -1]]) {
    const g = new THREE.Group();
    g.position.set(x * sx, y, z * sz);
    part(CYL, color, 0, -len / 2, 0, r, len, r, g);
    part(SPHERE, paw, 0.01, -len + r * 0.6, 0, r * 1.25, r * 0.8, r * 1.15, g);
    body.add(g);
    out.push(g);
  }
  return out;
}

function tailChain(body: THREE.Group, color: string, tip: string, x: number, y: number, n: number, seg: number, r0: number, r1: number, bend: number) {
  const out: THREE.Group[] = [];
  let parent: THREE.Object3D = body;
  for (let i = 0; i < n; i++) {
    const g = new THREE.Group();
    if (i === 0) g.position.set(x, y, 0);
    else g.position.set(-seg, 0, 0);
    g.rotation.z = i === 0 ? -0.9 : bend;
    const r = r0 + ((r1 - r0) * i) / n;
    part(CYL, i >= n - 2 ? tip : color, -seg / 2, 0, 0, r, seg * 1.15, r, g, 0, 0, Math.PI / 2);
    parent.add(g);
    parent = g;
    out.push(g);
  }
  return out;
}

export function makeCat(skin: CatSkin, size = 1): Animal {
  const root = new THREE.Group();
  const body = new THREE.Group();
  root.add(body);
  const { body: fur, dark, belly, eye } = skin;
  part(SPHERE, fur, 0, 0.25, 0, 0.26, 0.12, 0.115, body);
  part(SPHERE, dark, -0.02, 0.305, 0, 0.22, 0.07, 0.1, body);
  part(SPHERE, belly, 0.02, 0.205, 0, 0.21, 0.08, 0.095, body);
  part(SPHERE, fur, 0.17, 0.28, 0, 0.12, 0.12, 0.105, body);
  part(SPHERE, belly, 0.24, 0.27, 0, 0.06, 0.08, 0.075, body);
  if (skin.stripes) for (let i = 0; i < 5; i++) part(SPHERE, dark, -0.18 + i * 0.075, 0.33, 0, 0.022, 0.06, 0.112, body);
  part(SPHERE, fur, -0.2, 0.26, 0, 0.11, 0.105, 0.11, body);
  const head = new THREE.Group();
  head.position.set(0.29, 0.39, 0);
  body.add(head);
  part(SPHERE, fur, 0, 0, 0, 0.095, 0.085, 0.1, head);
  part(SPHERE, belly, 0.07, -0.028, 0, 0.048, 0.04, 0.06, head);
  part(SPHERE, '#d98d8d', 0.115, -0.008, 0, 0.012, 0.01, 0.016, head);
  for (const s of [1, -1]) {
    part(SPHERE, skin.eye2 && s < 0 ? skin.eye2 : eye, 0.074, 0.022, 0.042 * s, 0.017, 0.02, 0.019, head);
    part(SPHERE, '#111111', 0.088, 0.022, 0.044 * s, 0.006, 0.016, 0.009, head);
    part(CONE4, dark, -0.01, 0.085, 0.052 * s, 0.038, 0.075, 0.03, head, 0.28 * s, Math.PI / 4, 0);
    part(CONE4, '#e9a7a7', 0.0, 0.08, 0.05 * s, 0.022, 0.05, 0.014, head, 0.28 * s, Math.PI / 4, 0);
  }
  const L = legs(body, fur, belly, 0.165, 0.25, 0.06, 0.25, 0.027);
  const tail = tailChain(body, fur, dark, -0.26, 0.3, 7, 0.065, 0.024, 0.016, 0.12);
  shadow(root, 0.75, 0.38);
  root.scale.setScalar(size);
  return { root, body, legs: L, tail, head };
}

export function makeDog(): Animal {
  const root = new THREE.Group();
  const body = new THREE.Group();
  root.add(body);
  const fur = '#b48a5a', dark = '#7a5a38', belly = '#e6d2ad';
  part(SPHERE, fur, 0, 0.5, 0, 0.36, 0.17, 0.16, body);
  part(SPHERE, belly, 0.05, 0.44, 0, 0.3, 0.11, 0.13, body);
  part(SPHERE, dark, -0.05, 0.6, 0, 0.26, 0.07, 0.12, body);
  const head = new THREE.Group();
  head.position.set(0.4, 0.72, 0);
  body.add(head);
  part(SPHERE, fur, 0, 0, 0, 0.13, 0.12, 0.12, head);
  part(SPHERE, belly, 0.13, -0.04, 0, 0.1, 0.06, 0.07, head);
  part(SPHERE, '#1d1d1d', 0.225, -0.02, 0, 0.025, 0.02, 0.03, head);
  for (const s of [1, -1]) {
    part(SPHERE, '#1d1d1d', 0.1, 0.04, 0.06 * s, 0.016, 0.018, 0.016, head);
    part(SPHERE, dark, -0.02, 0.02, 0.12 * s, 0.05, 0.1, 0.025, head, 0.3 * s, 0, 0);
  }
  const L = legs(body, fur, belly, 0.24, 0.48, 0.09, 0.44, 0.045);
  const tail = tailChain(body, fur, belly, -0.34, 0.58, 4, 0.08, 0.035, 0.025, 0.25);
  tail[0].rotation.z = -1.5;
  shadow(root, 1.2, 0.6);
  root.scale.setScalar(1.35);
  return { root, body, legs: L, tail, head };
}

// Walk cycle: phase in radians, amount 0..1 (0 = standing).
export function animate(a: Animal, phase: number, amount: number, t: number) {
  const k = 0.65 * amount;
  a.legs[0].rotation.z = Math.sin(phase) * k;
  a.legs[3].rotation.z = Math.sin(phase) * k;
  a.legs[1].rotation.z = -Math.sin(phase) * k;
  a.legs[2].rotation.z = -Math.sin(phase) * k;
  a.body.position.y = Math.abs(Math.sin(phase)) * 0.02 * amount;
  a.body.rotation.z = Math.sin(phase * 2) * 0.03 * amount;
  a.head.rotation.z = Math.sin(phase * 2) * 0.04 * amount + Math.sin(t * 0.7) * 0.03;
  a.tail.forEach((g, i) => {
    g.rotation.y = Math.sin(t * 2.2 - i * 0.6) * (0.1 + 0.08 * (1 - amount));
  });
}

export function lieDown(a: Animal, on: boolean) {
  a.body.position.y = on ? -0.3 : 0;
  for (const l of a.legs) l.visible = !on;
}

// ---- people

const lathes = new Map<string, THREE.BufferGeometry>();
// A body part turned from a profile of [radius, height] points.
function lathe(key: string, prof: [number, number][], seg = 16) {
  let g = lathes.get(key);
  if (!g) {
    g = new THREE.LatheGeometry(prof.map(([r, y]) => new THREE.Vector2(r, y)), seg);
    lathes.set(key, g);
  }
  return g;
}
const TAPER = new THREE.CylinderGeometry(0.8, 1, 1, 10); // a limb, thinner at the top
const caps = new Map<string, THREE.BufferGeometry>();
// A soft limb with round ends, r thick and len long between the ends' centres, along y.
function cap(r: number, len: number) {
  const k = `${r.toFixed(3)}:${len.toFixed(3)}`;
  let g = caps.get(k);
  if (!g) caps.set(k, (g = new THREE.CapsuleGeometry(r, len, 5, 14)));
  return g;
}
const HALF = new THREE.SphereGeometry(1, 16, 8, 0, Math.PI * 2, 0, Math.PI / 2);

interface Look {
  top: string; bottom: string; skin: string; hair: string; shoes: string; sole: string;
  face: Omit<FaceLook, 'skin'>;
  slim: number; // 1 = average build; women are narrower in the waist and arms
  skirt?: boolean; scarf?: string; cap?: 'flat' | 'beanie'; beard?: string; moustache?: string; longHair?: boolean; earrings?: boolean;
  vest?: string; apron?: string; bag?: string; tote?: string; backpack?: string; rod?: boolean; tray?: boolean; cane?: boolean;
  scale: number; head: number; // head is made larger for children
}

const LOOKS: Record<FriendType, Look> = {
  teyze: {
    top: '#7b4a63', bottom: '#3b3a4d', skin: '#e6bba0', hair: '#5a4034', shoes: '#8a2c3c', sole: '#3a2a26', slim: 0.84,
    skirt: true, scarf: '#7f8fb5', bag: '#6b3f2a', earrings: true, scale: 0.97, head: 1,
    face: { iris: '#5b4636', brow: '#6b5246', lips: '#b44a5c', lashes: true, blush: 0.6, lines: true },
  },
  abla: {
    top: '#d98b3a', bottom: '#3e5f8f', skin: '#efc6a8', hair: '#5a2e1e', shoes: '#d23b3b', sole: '#f4f1ea', slim: 0.76,
    longHair: true, earrings: true, tote: '#ebe2cf', scale: 0.98, head: 1,
    face: { iris: '#4a7356', brow: '#4a2e22', lips: '#c33a52', lashes: true, blush: 0.8 },
  },
  simitci: {
    top: '#f1ede4', bottom: '#3d3d45', skin: '#d6a07c', hair: '#2f241e', shoes: '#3b2a20', sole: '#1e1a18', slim: 1,
    vest: '#5a6b4a', apron: '#e9e2d0', moustache: '#2f241e', tray: true, scale: 1.02, head: 1,
    face: { iris: '#3b2a20', brow: '#2f241e', lips: '#a86a5c' },
  },
  balikci: {
    top: '#2e4a6e', bottom: '#2c2c31', skin: '#c98f6c', hair: '#8a8580', shoes: '#3e5a3a', sole: '#22261f', slim: 1.04,
    cap: 'beanie', beard: '#9a958e', rod: true, scale: 1.03, head: 1,
    face: { iris: '#4a6a80', brow: '#8a8580', lips: '#9e6457', lines: true },
  },
  amca: {
    top: '#e7e1d4', bottom: '#4a4a50', skin: '#dba989', hair: '#c9c5bd', shoes: '#6a4028', sole: '#2a1e18', slim: 0.98,
    cap: 'flat', vest: '#6e5038', moustache: '#d8d4cc', cane: true, scale: 1, head: 1,
    face: { iris: '#5a4a3a', brow: '#c9c5bd', lips: '#a8705f', lines: true },
  },
  cocuk: {
    top: '#2f4e86', bottom: '#5a5d66', skin: '#efc3a3', hair: '#3b2a1f', shoes: '#2f8fe0', sole: '#f4f1ea', slim: 0.9,
    backpack: '#c9443a', scale: 0.64, head: 1.2,
    face: { iris: '#5a3b26', brow: '#3b2a1f', lips: '#c77b72', child: true, blush: 0.5 },
  },
};

// The head: an egg, fuller at the crown and narrower at the chin. Steps are even in height so the
// face texture's v coordinate maps straight to height.
const HEAD_PROFILE: [number, number][] = Array.from({ length: 13 }, (_, k) => {
  const y = -0.118 + (k / 12) * 0.24;
  const e = Math.max(0, 1 - ((y - 0.004) / 0.122) ** 2);
  let r = 0.094 * Math.sqrt(e);
  if (y < 0) r *= 1 - 0.28 * (-y / 0.118) ** 1.6;
  return [k === 0 || k === 12 ? 0.001 : r, y];
});
const faceMats = new Map<string, THREE.Material>();
function faceMaterial(type: FriendType) {
  let m = faceMats.get(type);
  if (!m) {
    const L = LOOKS[type];
    m = new THREE.MeshLambertMaterial({ map: faceTexture({ ...L.face, skin: L.skin }), polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -1 });
    faceMats.set(type, m);
  }
  return m;
}

export interface Person {
  root: THREE.Group;
  marker: THREE.Object3D;
  body: THREE.Group; // breathes
  head: THREE.Group; // looks around
  arms: THREE.Group[];
}

// A person about 1.7 m tall, facing +x.
export function makePerson(type: FriendType): Person {
  const L = LOOKS[type];
  const root = new THREE.Group();
  const body = new THREE.Group();
  root.add(body);

  // legs and shoes
  for (const z of [0.085, -0.085]) {
    if (!L.skirt) {
      part(cap(0.08 * L.slim, 0.34), L.bottom, 0, 0.66, z * L.slim, 1, 1, 1, body); // thigh
      part(cap(0.064 * L.slim, 0.36), L.bottom, 0.005, 0.3, z * L.slim, 1, 1, 1, body); // shin
    } else part(cap(0.042, 0.3), L.skin, 0, 0.25, z * 0.8, 1, 1, 1, body);
    // round, chunky shoes
    part(cap(0.058, 0.12), L.shoes, 0.045, 0.065, z * (L.skirt ? 0.8 : L.slim), 1, 1, 1.1, body, 0, 0, Math.PI / 2);
    part(SPHERE, L.sole, 0.05, 0.02, z * (L.skirt ? 0.8 : L.slim), 0.13, 0.022, 0.065, body);
  }
  // hips and torso: narrow waist, fuller chest, sloping shoulders
  const sl = L.slim;
  part(lathe('hips', [[0.001, 0.8], [0.1, 0.81], [0.15, 0.85], [0.165, 0.95], [0.14, 1.04]], 28), L.bottom, 0, 0, 0, 0.75 * sl, 1, sl, body);
  if (L.skirt) part(lathe('skirt', [[0.15, 1.02], [0.18, 0.85], [0.24, 0.5], [0.27, 0.2], [0.26, 0.16], [0.001, 0.15]], 28), L.bottom, 0, 0, 0, 0.92 * sl, 1, sl, body);
  if (sl < 0.9) part(lathe('torsoF', [[0.15, 1.0], [0.12, 1.1], [0.16, 1.24], [0.165, 1.32], [0.15, 1.41], [0.11, 1.455], [0.05, 1.475], [0.001, 1.48]], 28), L.top, 0, 0, 0, 0.78 * sl, 1, sl, body);
  else part(lathe('torso', [[0.14, 1.0], [0.135, 1.08], [0.165, 1.22], [0.175, 1.33], [0.15, 1.42], [0.11, 1.46], [0.05, 1.475], [0.001, 1.48]], 28), L.top, 0, 0, 0, 0.72 * sl, 1, sl, body);
  if (L.vest) part(lathe('vest', [[0.15, 1.02], [0.145, 1.1], [0.172, 1.22], [0.18, 1.32], [0.12, 1.41]], 28), L.vest, 0, 0, 0, 0.74, 1, 1.02, body);
  if (L.apron) part(BOX, L.apron, 0.11, 0.86, 0, 0.02, 0.36, 0.24, body);
  if (L.backpack) part(BOX, L.backpack, -0.17, 1.2, 0, 0.13, 0.3, 0.26, body);

  // arms: shoulder and elbow joints so they hang and bend naturally
  const arms: THREE.Group[] = [];
  for (const sgn of [1, -1]) {
    const sh = new THREE.Group();
    sh.position.set(0, 1.37, 0.175 * sgn * L.slim);
    sh.rotation.x = -0.1 * sgn;
    body.add(sh);
    const ar = L.slim < 0.9 ? 0.82 : 1;
    part(cap(0.055 * ar, 0.26), L.top, 0, -0.15, 0, 1, 1, 1, sh); // upper arm, rounded into the shoulder
    const el = new THREE.Group();
    el.position.y = -0.3;
    el.rotation.z = 0.25;
    sh.add(el);
    part(cap(0.047 * ar, 0.22), L.slim < 0.8 ? L.skin : L.top, 0, -0.13, 0, 1, 1, 1, el);
    part(SPHERE, L.skin, 0.005, -0.3, 0, 0.05 * ar, 0.062, 0.04 * ar, el); // a soft mitten hand
    part(SPHERE, L.skin, 0.035, -0.285, 0, 0.018, 0.03, 0.018, el, 0, 0, -0.5); // thumb
    if (sgn > 0 && L.tote) {
      part(BOX, L.tote, -0.03, -0.38, 0.065, 0.24, 0.26, 0.04, sh);
      part(BOX, L.tote, -0.03, -0.12, 0.055, 0.02, 0.28, 0.012, sh); // strap over the shoulder
    }
    arms.push(sh);
    if (sgn < 0 && L.bag) part(BOX, L.bag, 0.02, -0.42, 0.03, 0.22, 0.17, 0.08, el);
    if (sgn > 0 && L.cane) part(CYL, '#4a3424', 0.03, -0.62, 0, 0.012, 0.72, 0.012, el);
    if (sgn < 0 && L.rod) {
      // a fish bucket
      part(new THREE.CylinderGeometry(1, 0.85, 1, 14, 1, true), '#9aa3ab', 0, -0.47, 0, 0.13, 0.22, 0.13, el);
      part(CYL, '#6f777e', 0, -0.57, 0, 0.11, 0.01, 0.11, el);
      part(TORUS, '#6f777e', 0, -0.33, 0, 0.12, 0.12, 0.05, el, 0, Math.PI / 2, 0);
      part(SPHERE, '#b9cfd9', 0, -0.37, 0.03, 0.08, 0.025, 0.035, el, 0.4, 0, 0);
    }
  }

  // neck and head
  part(cap(0.045, 0.08), L.skin, 0, 1.52, 0, 1, 1, 1, body);
  const head = new THREE.Group();
  head.position.y = 1.65;
  body.add(head);
  head.scale.setScalar(L.head * 1.25); // a slightly big head, as in an animated film
  const prof = (k: number) => HEAD_PROFILE.map(([r, y]) => [r * k, y] as [number, number]);
  part(lathe('head', prof(1), 28), L.skin, 0, 0, 0, 1, 1, 0.9, head);
  // the painted face sits on the front of the egg
  const face = new THREE.Mesh(
    new THREE.LatheGeometry(prof(1.004).map(([r, y]) => new THREE.Vector2(r, y)), 20, Math.PI / 2 - 0.45 * Math.PI, 0.9 * Math.PI),
    faceMaterial(type),
  );
  face.scale.set(1, 1, 0.9);
  head.add(face);
  part(SPHERE, L.skin, 0.088, -0.02, 0, 0.017, 0.02, 0.016, head); // a round button nose
  for (const z of [1, -1]) {
    part(SPHERE, L.skin, -0.005, 0.0, z * 0.083, 0.017, 0.027, 0.012, head); // ears
    if (L.earrings) part(SPHERE, '#e3bd4f', -0.002, -0.03, z * 0.086, 0.008, 0.008, 0.008, head);
  }
  if (L.moustache) part(BOX, L.moustache, 0.087, -0.042, 0, 0.012, 0.014, 0.055, head);
  if (L.beard) part(SPHERE, L.beard, 0.04, -0.075, 0, 0.058, 0.055, 0.072, head);

  if (L.scarf) {
    // a headscarf framing the face and falling onto the shoulders
    const scarf = new THREE.SphereGeometry(1, 18, 12, Math.PI + 0.75, Math.PI * 2 - 1.5, 0, Math.PI * 0.8);
    part(scarf, L.scarf, -0.008, 0.012, 0, 0.11, 0.13, 0.104, head, 0, 0, 0);
    part(HALF, L.scarf, -0.004, 0.035, 0, 0.108, 0.1, 0.103, head); // over the forehead
    part(SPHERE, L.scarf, 0.01, -0.105, 0, 0.075, 0.05, 0.085, head); // folds under the chin
    part(lathe('drape', [[0.055, 1.56], [0.09, 1.5], [0.15, 1.43], [0.16, 1.39], [0.001, 1.39]]), L.scarf, 0, 0, 0, 0.7 * L.slim, 1, 0.95 * L.slim, body);
  } else {
    // hair: a cap over the top and back of the head
    part(new THREE.SphereGeometry(1, 16, 10, Math.PI * 0.2, Math.PI * 1.6, 0, Math.PI * 0.55), L.hair, -0.008, 0.014, 0, 0.1, 0.122, 0.091, head, 0, Math.PI, 0);
    part(HALF, L.hair, -0.01, 0.035, 0, 0.1, 0.092, 0.092, head, 0, 0, 0.14); // top, with a hairline above the forehead
    if (L.longHair) {
      part(SPHERE, L.hair, -0.045, -0.09, 0, 0.065, 0.19, 0.098, head); // falling down the back
      for (const z of [1, -1]) part(SPHERE, L.hair, 0.035, -0.05, z * 0.082, 0.03, 0.12, 0.022, head, 0, 0, 0.12); // strands framing the face
    }
  }
  if (L.cap === 'flat') {
    part(HALF, '#5d5a55', -0.005, 0.06, 0, 0.105, 0.05, 0.1, head);
    part(CYL, '#5d5a55', 0.08, 0.065, 0, 0.06, 0.012, 0.085, head, 0, 0, -0.15);
  }
  if (L.cap === 'beanie') part(HALF, '#3a3f47', 0, 0.035, 0, 0.104, 0.1, 0.097, head);
  if (L.tray) {
    part(CYL, '#8a6a48', 0, 0.2, 0, 0.32, 0.025, 0.32, head);
    for (let i = 0; i < 6; i++) {
      const a = (i / 6) * Math.PI * 2;
      part(TORUS, '#c98a3e', Math.cos(a) * 0.19, 0.235, Math.sin(a) * 0.19, 0.075, 0.075, 0.075, head, Math.PI / 2, 0, 0);
    }
  }

  const marker = new THREE.Mesh(new THREE.OctahedronGeometry(0.13), lambert('#ff7aa2', '#7a1d3a'));
  marker.position.y = 2.15;
  root.add(marker);
  shadow(root, 0.75, 0.75);
  root.scale.setScalar(L.scale * 1.05);
  return { root, marker, body, head, arms };
}

// Standing still: breathing, a little weight shift and small hand movements.
export function idle(p: Person, t: number, talking: boolean) {
  p.body.scale.y = 1 + Math.sin(t * 1.8) * 0.006;
  p.body.rotation.x = Math.sin(t * 0.6) * 0.015;
  p.head.rotation.z = Math.sin(t * 0.9) * 0.05 + (talking ? Math.sin(t * 5) * 0.04 : 0);
  p.head.rotation.y = Math.sin(t * 0.37) * 0.12;
  p.arms[0].rotation.z = talking ? 0.5 + Math.sin(t * 3) * 0.25 : Math.sin(t * 1.1) * 0.04;
  p.arms[1].rotation.z = Math.sin(t * 1.3 + 1) * 0.04;
}

export function makeFish() {
  const root = new THREE.Group();
  const fish = new THREE.Group();
  fish.position.y = 0.55;
  root.add(fish);
  const m = lambert('#bfe0f0', '#2c5a78');
  const b = new THREE.Mesh(SPHERE, m);
  b.scale.set(0.3, 0.1, 0.06);
  fish.add(b);
  const t = new THREE.Mesh(CONE4, m);
  t.scale.set(0.12, 0.14, 0.03);
  t.rotation.z = -Math.PI / 2;
  t.position.x = -0.32;
  fish.add(t);
  part(SPHERE, '#111111', 0.2, 0.02, 0.05, 0.02, 0.02, 0.02, fish);
  const ring = new THREE.Mesh(new THREE.RingGeometry(0.45, 0.62, 24).rotateX(-Math.PI / 2),
    new THREE.MeshBasicMaterial({ color: '#9fe3ff', transparent: true, opacity: 0.75, depthWrite: false }));
  ring.position.y = 0.04;
  root.add(ring);
  return { root, fish, ring };
}

export function makeNest() {
  const root = new THREE.Group();
  part(TORUS, '#8a6238', 0, 0.2, 0, 0.6, 0.6, 0.6, root, Math.PI / 2, 0, 0);
  part(CYL, '#c94d4d', 0, 0.15, 0, 0.55, 0.12, 0.55, root);
  const ring = new THREE.Mesh(new THREE.RingGeometry(1.1, 1.3, 32).rotateX(-Math.PI / 2),
    new THREE.MeshBasicMaterial({ color: '#ffd36e', transparent: true, opacity: 0.7, depthWrite: false }));
  ring.position.y = 0.04;
  root.add(ring);
  return root;
}

// One merged mesh per car colour, shared by every car of that colour.
const carMeshes = new Map<string, THREE.BufferGeometry>();
export function makeCar(color: string) {
  const root = new THREE.Group();
  let geo = carMeshes.get(color);
  if (!geo) {
    const b = new Buf();
    const I = new THREE.Matrix4();
    for (const { part: k, geo: g } of carGeos(true)) b.add(g, I, rgb(k === 'paint' ? color : CAR_PART_COLORS[k]));
    if (color === '#f2c14e') {
      b.add(SPHERE, new THREE.Matrix4().compose(new THREE.Vector3(-0.35, 1.42, 0), new THREE.Quaternion(), new THREE.Vector3(0.32, 0.12, 0.42)), rgb('#2a2a2a')); // the taxi sign
      b.add(SPHERE, new THREE.Matrix4().compose(new THREE.Vector3(-0.35, 1.47, 0), new THREE.Quaternion(), new THREE.Vector3(0.26, 0.08, 0.34)), rgb('#fff2b0'));
    }
    geo = b.geometry();
    carMeshes.set(color, geo);
  }
  root.add(new THREE.Mesh(geo, materials().plain));
  shadow(root, 4.8, 2.3);
  return root;
}

// An Istanbul ferry: white hull, two decks, a yellow and black funnel.
export function makeFerry() {
  const root = new THREE.Group();
  part(BOX, '#2c3440', 0, 0.2, 0, 30, 1.4, 7, root);
  part(BOX, '#f4f1ea', 0, 1.6, 0, 30.4, 1.6, 7.2, root);
  part(BOX, '#f4f1ea', 0, 3.5, 0, 22, 2.2, 6.4, root);
  part(BOX, '#263445', 0, 3.7, 0, 22.2, 0.7, 6.5, root);
  part(BOX, '#f4f1ea', 1, 5.5, 0, 13, 1.8, 5.6, root);
  part(BOX, '#263445', 1, 5.6, 0, 13.2, 0.55, 5.7, root);
  part(CYL, '#f2c14e', 1, 7.8, 0, 0.9, 3, 0.9, root);
  part(CYL, '#1c1c1c', 1, 9.6, 0, 0.92, 0.8, 0.92, root);
  part(CYL, '#d64545', -9, 6, 0, 0.05, 4, 0.05, root);
  return root;
}

// A white sailing yacht, about 10 m long, facing +x.
export function makeSailboat() {
  const root = new THREE.Group();
  part(SPHERE, '#f7f5ef', 0, 0.5, 0, 5, 0.9, 1.6, root);
  part(BOX, '#2c4a6e', 0, 0.75, 0, 9.4, 0.18, 2.6, root);
  part(BOX, '#c8a878', -0.5, 1.15, 0, 5, 0.25, 2.2, root);
  part(BOX, '#f7f5ef', -1.2, 1.55, 0, 2.6, 0.7, 1.7, root);
  part(CYL, '#d9d9d9', 0.8, 6.5, 0, 0.09, 10.5, 0.09, root);
  // mainsail and jib: thin triangles
  const sail = new THREE.BufferGeometry().setAttribute('position', new THREE.Float32BufferAttribute([0, 0, 0, -3.6, 0, 0, 0, 9, 0], 3));
  sail.computeVertexNormals();
  const sm = new THREE.MeshLambertMaterial({ color: '#fbfaf5', side: THREE.DoubleSide });
  const main = new THREE.Mesh(sail, sm);
  main.position.set(0.7, 1.6, 0);
  root.add(main);
  const jib = new THREE.Mesh(sail, sm);
  jib.position.set(0.9, 1.6, 0);
  jib.scale.set(-0.9, 0.85, 1);
  root.add(jib);
  return root;
}

// A small motor boat, about 7 m long.
export function makeMotorboat(color = '#e8e4da') {
  const root = new THREE.Group();
  part(SPHERE, color, 0, 0.45, 0, 3.6, 0.75, 1.35, root);
  part(BOX, '#c9472e', 0, 0.62, 0, 6.6, 0.14, 2.2, root);
  part(BOX, '#f6f3ec', -0.6, 1.15, 0, 2.4, 0.9, 1.7, root);
  part(BOX, '#39506a', 0.15, 1.25, 0, 0.9, 0.55, 1.72, root);
  return root;
}

// A big cargo ship or tanker passing through the strait, about 120 m long.
export function makeShip(hull = '#7a2e2a') {
  const root = new THREE.Group();
  part(BOX, hull, 0, 2.5, 0, 112, 7, 18, root);
  part(BOX, '#1f2a36', 0, -0.2, 0, 112.4, 1.8, 18.2, root);
  part(SPHERE, hull, 56, 2.5, 0, 10, 3.5, 9, root); // the bow
  part(BOX, '#3f5a4a', 8, 6.4, 0, 86, 0.8, 16, root); // the deck
  for (let k = 0; k < 6; k++) part(BOX, ['#d9673a', '#3a74b0', '#e0b33c', '#4f9a6a'][k % 4], 40 - k * 12, 8.5, 0, 10, 3.6, 14, root); // containers
  part(BOX, '#f2efe8', -46, 13, 0, 12, 14, 15, root); // the bridge house
  part(BOX, '#24384e', -40, 17, 0, 0.4, 1.4, 14, root);
  part(CYL, '#20262e', -50, 22, 0, 1.6, 6, 1.6, root);
  return root;
}

// The white foam trail behind a boat; scaled to the boat's size by the stage.
let wakeMat: THREE.Material | null = null;
export function makeWake() {
  wakeMat ??= new THREE.MeshBasicMaterial({ map: wakeTexture(), transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 });
  // the plane runs from the boat (x = 0) backwards to x = -1
  const g = new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2).rotateY(Math.PI / 2).translate(-0.5, 0, 0);
  const uv = g.getAttribute('uv');
  const pos = g.getAttribute('position');
  for (let i = 0; i < uv.count; i++) uv.setXY(i, pos.getZ(i) + 0.5, 1 + pos.getX(i)); // v = 1 at the boat
  return new THREE.Mesh(g, wakeMat);
}

export function makeGull() {
  const root = new THREE.Group();
  part(SPHERE, '#f7f7f4', 0, 0, 0, 0.32, 0.1, 0.1, root);
  part(SPHERE, '#f7f7f4', 0.28, 0.05, 0, 0.08, 0.07, 0.07, root);
  part(CONE4, '#e8b23a', 0.38, 0.04, 0, 0.025, 0.08, 0.025, root, 0, 0, -Math.PI / 2);
  const wings: THREE.Group[] = [];
  for (const s of [1, -1]) {
    const g = new THREE.Group();
    root.add(g);
    part(BOX, '#e9ecef', 0, 0, 0.35 * s, 0.22, 0.02, 0.7, g);
    part(BOX, '#5d6470', -0.02, 0, 0.78 * s, 0.16, 0.02, 0.2, g);
    wings.push(g);
  }
  root.scale.setScalar(1.6);
  return { root, wings };
}

export function makeBeacon() {
  const m = new THREE.Mesh(
    new THREE.CylinderGeometry(1.3, 1.3, 60, 20, 1, true),
    new THREE.MeshBasicMaterial({
      color: '#ffd36e', transparent: true, opacity: 0.32, depthWrite: false, side: THREE.DoubleSide,
      blending: THREE.AdditiveBlending, fog: false,
    }),
  );
  m.position.y = 30;
  const g = new THREE.Group();
  g.add(m);
  return g;
}

// Fındık's red ribbon, lying in front of a door
export function makeRibbon() {
  const root = new THREE.Group();
  const bow = new THREE.Group();
  root.add(bow);
  for (const sgn of [1, -1]) part(TORUS, '#d62e3a', 0.12 * sgn, 0, 0, 0.1, 0.07, 0.05, bow, 0, 0, sgn * 0.4);
  part(SPHERE, '#b8202c', 0, 0, 0, 0.05, 0.05, 0.05, bow);
  for (const sgn of [1, -1]) part(BOX, '#d62e3a', 0.06 * sgn, -0.13, 0, 0.05, 0.2, 0.02, bow, 0, 0, sgn * 0.3);
  bow.scale.setScalar(1.6);
  const ring = new THREE.Mesh(new THREE.RingGeometry(0.45, 0.62, 24).rotateX(-Math.PI / 2),
    new THREE.MeshBasicMaterial({ color: '#ffb3b8', transparent: true, opacity: 0.75, depthWrite: false }));
  ring.position.y = 0.04;
  root.add(ring);
  return root;
}

// ---- things to jump on. Local x runs along the length, y up from the ground.
const WOOD = '#a8774a', WOOD_D = '#7d5634';
function crate(g: THREE.Group, x: number, y: number, s: number, tint: string) {
  part(BOX, tint, x, y + s / 2, 0, s, s, s, g);
  for (const k of [-1, 1]) {
    part(BOX, WOOD_D, x, y + s / 2, k * (s / 2 + 0.005), s * 1.01, 0.05, 0.012, g);
    part(BOX, WOOD_D, x + k * (s / 2 + 0.005), y + s / 2, 0, 0.012, 0.05, s * 1.01, g);
  }
  part(BOX, WOOD_D, x, y + s + 0.003, 0, s * 0.96, 0.008, 0.05, g);
}
export function makePerch(kind: 'crates' | 'stack' | 'wall' | 'bench', hl: number, hw: number, h: number) {
  const g = new THREE.Group();
  if (kind === 'crates') {
    crate(g, -0.22, 0, 0.5, WOOD);
    crate(g, 0.24, 0, 0.44, '#b98a5a');
    part(BOX, '#6e8f4a', 0.24, 0.47, 0, 0.3, 0.05, 0.28, g); // a few greens left in the box
  } else if (kind === 'stack') {
    crate(g, 0, 0, 0.6, '#b98a5a');
    crate(g, 0.02, 0.6, 0.5, WOOD);
  } else if (kind === 'wall') {
    part(BOX, '#c9b8a0', 0, h / 2, 0, hl * 2, h, hw * 2, g);
    part(BOX, '#e3d7c3', 0, h + 0.03, 0, hl * 2 + 0.06, 0.06, hw * 2 + 0.08, g);
    for (let i = 0; i < 5; i++) part(BOX, '#b3a38c', -hl + 0.25 + i * (hl * 2 - 0.5) / 4, h * (0.3 + (i % 2) * 0.35), hw + 0.002, 0.3, 0.12, 0.01, g);
    part(SPHERE, '#5d8a45', hl * 0.55, h + 0.05, hw * 0.6, 0.35, 0.22, 0.14, g); // ivy over the top
    part(SPHERE, '#4f7a3a', hl * 0.75, h * 0.6, hw + 0.04, 0.22, 0.3, 0.06, g);
  } else {
    for (const k of [-1, 1]) part(BOX, '#3a3a3a', k * (hl - 0.12), h / 2 - 0.02, 0, 0.05, h - 0.04, hw * 2, g);
    for (let i = 0; i < 3; i++) part(BOX, '#9b6b43', 0, h - 0.02, -hw + 0.08 + i * (hw * 2 - 0.16) / 2, hl * 2, 0.04, 0.12, g);
    for (let i = 0; i < 2; i++) part(BOX, '#9b6b43', 0, h + 0.18 + i * 0.16, -hw - 0.02, hl * 2, 0.1, 0.03, g);
    for (const k of [-1, 1]) part(BOX, '#3a3a3a', k * (hl - 0.12), h + 0.2, -hw - 0.02, 0.04, 0.42, 0.04, g);
  }
  shadow(g, hl * 2.6, hw * 2.6 + 0.3);
  return g;
}

// Poses on top of the walk cycle: 0 = standing, sit, lie, groom (a paw to the face), air (jumping).
export interface CatPose { sit: number; lie: number; groom: number; air: number; up: boolean }
export function posePet(a: Animal, p: CatPose, t: number) {
  const mix = (v: number, to: number, k: number) => v + (to - v) * k;
  const { sit, lie, groom, air } = p;
  // sit: the body tips up around the hips, hind legs fold forward, front legs stay upright
  a.body.rotation.z = mix(a.body.rotation.z, 0.55, sit);
  a.body.position.x = mix(0, 0.17, sit);
  a.body.position.y = mix(a.body.position.y, -0.01, sit);
  for (const i of [0, 1]) a.legs[i].rotation.z = mix(a.legs[i].rotation.z, -0.55, sit);
  for (const i of [2, 3]) a.legs[i].rotation.z = mix(a.legs[i].rotation.z, 0.75, sit);
  a.head.rotation.z = mix(a.head.rotation.z, -0.5, sit);
  // groom: one front paw up to the mouth, the head bobs over it
  if (groom > 0) {
    a.legs[0].rotation.z = mix(a.legs[0].rotation.z, 1.9, groom);
    a.head.rotation.z = mix(a.head.rotation.z, -0.95 + Math.sin(t * 9) * 0.08, groom);
    a.head.rotation.y = mix(0, 0.25, groom);
  } else a.head.rotation.y = 0;
  // lie: belly down, legs tucked under
  a.body.position.y = mix(a.body.position.y, -0.15, lie);
  for (const i of [0, 1]) a.legs[i].rotation.z = mix(a.legs[i].rotation.z, 1.45, lie);
  for (const i of [2, 3]) a.legs[i].rotation.z = mix(a.legs[i].rotation.z, 1.35, lie);
  a.head.rotation.z = mix(a.head.rotation.z, -0.08 + Math.sin(t * 0.5) * 0.03, lie);
  // air: stretched out going up, front paws reaching down when falling
  a.body.rotation.z = mix(a.body.rotation.z, p.up ? 0.3 : -0.15, air);
  for (const i of [0, 1]) a.legs[i].rotation.z = mix(a.legs[i].rotation.z, p.up ? 0.9 : 0.35, air);
  for (const i of [2, 3]) a.legs[i].rotation.z = mix(a.legs[i].rotation.z, p.up ? -0.9 : -0.35, air);
}
