import * as THREE from 'three';
import type { CatSkin } from '../game/levels';
import type { FriendType } from '../game/engine';
import { materials } from './materials';
import { Buf, rgb } from './geom';
import { wakeTexture } from './textures';
import { Sculpt } from './sculpt';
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
// Sculpted like animated-film characters: soft clay bodies (sculpt.ts) with big round heads,
// big eyes, chunky hands and shoes. Each person is a body, a head and two arms, so the head can
// look around and the arms can wave.

interface Look {
  top: string; bottom: string; skin: string; hair: string; shoes: string; sole: string;
  iris: string; brow: string; lips?: string; lashes?: boolean; blush: number; old?: boolean; child?: boolean;
  slim: number; // 1 = average build; women are narrower in the waist and arms
  belly?: number; bust?: boolean; hunch?: number; sleeve?: 'long' | 'short';
  hairStyle: 'short' | 'long' | 'scarf' | 'beanie' | 'flatcap' | 'kid';
  skirt?: boolean; scarf?: string; beard?: string; moustache?: string; earrings?: boolean; boots?: boolean;
  vest?: string; apron?: string; bag?: string; tote?: string; backpack?: string; rod?: boolean; tray?: boolean; cane?: boolean; hat?: string;
  scale: number; head: number; // head is made larger for children
}

const LOOKS: Record<FriendType, Look> = {
  teyze: {
    top: '#8a4f6c', bottom: '#454459', skin: '#ecc6aa', hair: '#5a4034', shoes: '#8a2c3c', sole: '#3a2a26', slim: 0.95, belly: 0.03, bust: true,
    skirt: true, hairStyle: 'scarf', scarf: '#7f93c4', bag: '#6b3f2a', earrings: true, scale: 0.95, head: 1.2, sleeve: 'long',
    iris: '#5b4636', brow: '#6b5246', lips: '#b44a5c', lashes: true, blush: 0.7, old: true,
  },
  abla: {
    top: '#e0913e', bottom: '#3e5f8f', skin: '#f1c9aa', hair: '#5a2e1e', shoes: '#d8413f', sole: '#f4f1ea', slim: 0.8, bust: true,
    hairStyle: 'long', earrings: true, tote: '#ebe2cf', scale: 0.98, head: 1.2, sleeve: 'short',
    iris: '#4a7356', brow: '#4a2e22', lips: '#c33a52', lashes: true, blush: 0.8,
  },
  simitci: {
    top: '#f1ede4', bottom: '#3d3d45', skin: '#dcae90', hair: '#2f241e', shoes: '#3b2a20', sole: '#1e1a18', slim: 1, belly: 0.03,
    hairStyle: 'short', vest: '#5a6b4a', apron: '#ebe4d2', moustache: '#2f241e', tray: true, scale: 1.02, head: 1.2, sleeve: 'long',
    iris: '#3b2a20', brow: '#2f241e', blush: 0.15,
  },
  balikci: {
    top: '#2e4a6e', bottom: '#2c2c31', skin: '#d0a083', hair: '#8a8580', shoes: '#e2b23a', sole: '#3a3020', slim: 1.08, belly: 0.04,
    hairStyle: 'beanie', hat: '#b8433a', beard: '#a39d95', boots: true, rod: true, scale: 1.03, head: 1.2, sleeve: 'long',
    iris: '#4a6a80', brow: '#8a8580', blush: 0.15, old: true,
  },
  amca: {
    top: '#e7e1d4', bottom: '#4a4a50', skin: '#e2b699', hair: '#d6d2ca', shoes: '#6a4028', sole: '#2a1e18', slim: 0.98, belly: 0.03, hunch: 0.05,
    hairStyle: 'flatcap', hat: '#5d5a55', vest: '#6e5038', moustache: '#e2ded6', cane: true, scale: 0.98, head: 1.2, sleeve: 'long',
    iris: '#5a4a3a', brow: '#d6d2ca', blush: 0.15, old: true,
  },
  cocuk: {
    top: '#2f6fc0', bottom: '#5a5d66', skin: '#f2c6a6', hair: '#3b2a1f', shoes: '#ff7a3d', sole: '#f4f1ea', slim: 0.92,
    hairStyle: 'kid', backpack: '#e0473a', scale: 0.64, head: 1.38, sleeve: 'short',
    iris: '#5a3b26', brow: '#3b2a1f', blush: 0.7, child: true,
  },
};

const PERSON_MAT = new THREE.MeshLambertMaterial({ vertexColors: true });
interface Feature { geo: THREE.BufferGeometry; color: string; x: number; y: number; z: number; sx: number; sy: number; sz: number; rx?: number; ry?: number; rz?: number; eye?: boolean }
interface Parts { body: THREE.BufferGeometry; leg: THREE.BufferGeometry; arm: THREE.BufferGeometry; head: THREE.BufferGeometry }
const sculpted = new Map<FriendType, Parts & { feats: Feature[]; far: Parts }>();

function bodyOf(L: Look, k = 1) {
  const S = new Sculpt();
  const w = L.slim, b = L.belly ?? 0, hx = -(L.hunch ?? 0);
  // hips, belly, chest and round shoulders melt into one soft torso
  S.ellipsoid([0, 0.93, 0], [0.12, 0.12, 0.165 * w], L.bottom, 0.05);
  S.ellipsoid([hx * 0.5, 1.19, 0], [0.122 + b * 0.5, 0.235, 0.172 * w], L.top, 0.07);
  S.ellipsoid([0.03 + b + hx * 0.3, 1.05, 0], [0.105 + b, 0.13, 0.15 * w], L.top, 0.07);
  if (L.bust) for (const s of [1, -1]) S.ellipsoid([0.06 + hx, 1.27, 0.052 * s], [0.06, 0.062, 0.062], L.top, 0.05);
  else S.ellipsoid([0.02 + hx, 1.29, 0], [0.112, 0.11, 0.158 * w], L.top, 0.06);
  for (const s of [1, -1]) S.ellipsoid([hx, 1.385, 0.15 * w * s], [0.07, 0.066, 0.078], L.top, 0.07);
  S.limb([hx, 1.4, 0], [hx + 0.008, 1.52, 0], 0.05, 0.044, L.skin, 0.025);
  S.ellipsoid([hx + 0.02, 1.415, 0], [0.07, 0.03, 0.1], L.top, 0.03); // a soft collar
  if (L.skirt) S.shell([0, 0.78, 0], [0.235, 0.52, 0.27 * w], { n: [0, 1, 0], h: 0.26 }, L.bottom, 0.05, 0.01);
  if (L.vest) {
    // a waistcoat painted over the shirt, open down the front
    S.paint([hx * 0.5, 1.17, 0], [0.32, 0.215, 0.32], L.vest, 1);
    S.paint([0.2 + b, 1.24, 0], [0.12, 0.2, 0.034], L.top, 1);
  }
  if (L.apron) S.box([0.13 + b, 0.83, 0], [0.012, 0.24, 0.14], 0.01, L.apron, 0.015, 0.02, 0, 0.12);
  if (L.backpack) {
    S.box([-0.17 + hx, 1.17, 0], [0.07, 0.15, 0.13], 0.05, L.backpack, 0.02, 0.02);
    for (const s of [1, -1]) S.paint([0.12, 1.3, 0.08 * s], [0.04, 0.12, 0.018], L.backpack, 1);
  }
  if (L.scarf) S.ellipsoid([hx, 1.42, 0], [0.15, 0.085, 0.19 * w], L.scarf, 0.06, 0.01); // the scarf falls onto the shoulders
  // a belt line between shirt and trousers
  if (!L.skirt && !L.apron) S.paint([0.02, 0.985, 0], [0.16, 0.012, 0.2], '#3a2c24', 0.8);
  return S.build(0.012 * k);
}

// One leg, hanging from the hip at the origin, so it can swing when walking.
export const HIP = 0.88;
function legOf(L: Look, k = 1) {
  const S = new Sculpt();
  const leg = 0.082 * L.slim;
  const y = (v: number) => v - HIP;
  if (L.skirt) S.limb([0, y(0.72), 0], [0.005, y(0.1), 0], 0.05, 0.04, L.skin, 0.02);
  else {
    S.limb([0, y(0.9), 0], [0.015, y(0.47), 0], leg, leg * 0.8, L.bottom, 0.03);
    S.limb([0.015, y(0.47), 0], [0, y(0.12), 0], leg * 0.78, leg * 0.66, L.bottom, 0.02);
  }
  if (L.boots) S.limb([0, y(0.1), 0], [0, y(0.4), 0], 0.066, 0.07, L.shoes, 0.015, 0.01);
  // round, chunky shoes with a pale sole
  S.ellipsoid([0.04, y(0.058), 0], [0.1, 0.058, 0.06], L.shoes, 0.03, 0.01);
  S.ellipsoid([0.095, y(0.048), 0], [0.06, 0.048, 0.058], L.shoes, 0.03, 0.01);
  S.ellipsoid([0.045, y(0.02), 0], [0.118, 0.024, 0.066], L.sole, 0.01, 0.014);
  return S.build(0.012 * k);
}

function armOf(L: Look, k = 1) {
  const S = new Sculpt();
  const a = L.slim < 0.9 ? 0.86 : L.child ? 1.1 : 1;
  const fore = L.sleeve === 'short' ? L.skin : L.top;
  if (L.sleeve === 'short') {
    S.limb([0, 0, 0], [0, -0.27, 0], 0.056 * a, 0.046 * a, L.skin, 0.02);
    S.limb([0, 0.01, 0], [0, -0.13, 0], 0.066 * a, 0.062 * a, L.top, 0.012, 0.006); // the T-shirt sleeve
  } else S.limb([0, 0, 0], [0, -0.27, 0], 0.062 * a, 0.05 * a, L.top, 0.02);
  S.limb([0, -0.27, 0], [0.055, -0.48, 0], 0.048 * a, 0.042 * a, fore, 0.02, L.sleeve === 'short' ? 0.004 : 0);
  if (L.sleeve === 'long') S.limb([0.05, -0.46, 0], [0.058, -0.49, 0], 0.047 * a, 0.047 * a, L.top, 0.01, 0.006); // cuff
  // a soft mitten hand with a thumb
  S.ellipsoid([0.07, -0.55, 0], [0.04 * a, 0.052, 0.03 * a], L.skin, 0.03, 0.006);
  S.ellipsoid([0.078, -0.595, 0], [0.036 * a, 0.036, 0.028 * a], L.skin, 0.03, 0.006);
  S.limb([0.095, -0.525, 0], [0.118, -0.565, 0], 0.016 * a, 0.013 * a, L.skin, 0.015, 0.006);
  return S.build(0.011 * k);
}

function headOf(L: Look, detail = 1) {
  const S = new Sculpt();
  const k = L.child ? 1.08 : 1; // round, chubby cheeks for children
  S.ellipsoid([-0.008, 0.022, 0], [0.098, 0.104, 0.09], L.skin, 0);
  S.ellipsoid([0.018, -0.035, 0], [0.078, 0.072 * (L.child ? 0.9 : 1), 0.074 * k], L.skin, 0.05);
  for (const s of [1, -1]) S.ellipsoid([0.05, -0.03, 0.043 * s], [0.038 * k, 0.033 * k, 0.033 * k], L.skin, 0.03);
  S.ellipsoid([0.058, -0.083, 0], [0.03, 0.026, 0.036], L.skin, 0.03);
  const nose = L.old && !L.lips ? 1.25 : L.child ? 0.8 : 1;
  S.ellipsoid([0.094, -0.014, 0], [0.02 * nose, 0.022 * nose, 0.019 * nose], L.skin, 0.016);
  for (const s of [1, -1]) S.ellipsoid([-0.008, -0.005, 0.088 * s], [0.016, 0.028, 0.015], L.skin, 0.012);
  for (const s of [1, -1]) S.paint([0.07, -0.038, 0.052 * s], [0.026, 0.018, 0.022], '#ea7f86', 0.45 * L.blush);

  const capCut = { n: [-0.55, 0.83, 0] as [number, number, number], h: 0.008 };
  switch (L.hairStyle) {
    case 'short':
      S.shell([-0.012, 0.03, 0], [0.105, 0.112, 0.098], capCut, L.hair, 0.012, 0.004);
      break;
    case 'kid':
      S.shell([-0.012, 0.032, 0], [0.106, 0.114, 0.099], capCut, L.hair, 0.012, 0.004);
      for (const [x, y, z] of [[0.06, 0.1, 0.02], [0.045, 0.115, -0.03], [0.02, 0.13, 0.0], [-0.03, 0.125, 0.04]]) S.ellipsoid([x, y, z], [0.035, 0.025, 0.03], L.hair, 0.02, 0.004);
      break;
    case 'long':
      S.shell([-0.012, 0.03, 0], [0.106, 0.114, 0.099], capCut, L.hair, 0.012, 0.004);
      S.ellipsoid([-0.055, -0.07, 0], [0.07, 0.165, 0.1], L.hair, 0.04, 0.004);
      for (const s of [1, -1]) S.ellipsoid([0.01, -0.04, 0.084 * s], [0.04, 0.1, 0.022], L.hair, 0.03, 0.004);
      S.ellipsoid([0.06, 0.085, 0.03], [0.035, 0.022, 0.06], L.hair, 0.03, 0.004); // a side-swept fringe
      break;
    case 'scarf':
      S.shell([-0.006, 0.0, 0], [0.114, 0.128, 0.105], { c: [0.1, -0.012, 0], r: [0.08, 0.09, 0.066] }, L.scarf!, 0.02, 0.004);
      S.ellipsoid([0.035, -0.112, 0], [0.05, 0.035, 0.065], L.scarf!, 0.03, 0.004); // tied under the chin
      S.paint([0.06, 0.07, 0], [0.06, 0.012, 0.11], '#ffffff', 0.25); // a light printed band
      break;
    case 'beanie':
      S.shell([-0.012, 0.025, 0], [0.104, 0.11, 0.097], { n: [-0.3, 0.95, 0], h: -0.02 }, L.hair, 0.012, 0.002);
      S.shell([-0.006, 0.04, 0], [0.11, 0.105, 0.102], { n: [-0.25, 0.97, 0], h: 0.01 }, L.hat!, 0.01, 0.006);
      S.shell([-0.006, 0.04, 0], [0.114, 0.09, 0.106], { n: [-0.25, 0.97, 0], h: 0.008 }, L.hat!, 0.006, 0.008); // the rolled rim
      break;
    case 'flatcap':
      S.shell([-0.012, 0.025, 0], [0.104, 0.108, 0.097], { n: [-0.6, 0.8, 0], h: -0.02 }, L.hair, 0.01, 0.002);
      S.shell([-0.005, 0.045, 0], [0.112, 0.075, 0.104], { n: [0, 1, 0], h: 0.04 }, L.hat!, 0.012, 0.008);
      S.box([0.1, 0.048, 0], [0.04, 0.008, 0.075], 0.007, L.hat!, 0.012, 0.008, 0, -0.18);
      break;
  }
  if (L.beard) {
    S.ellipsoid([0.05, -0.068, 0], [0.062, 0.058, 0.08], L.beard, 0.02, 0.005);
    for (const s of [1, -1]) S.ellipsoid([0.0, -0.03, 0.075 * s], [0.03, 0.05, 0.02], L.beard, 0.02, 0.005);
  }
  if (L.moustache) for (const s of [1, -1]) S.ellipsoid([0.093, -0.043, 0.017 * s], [0.016, 0.012, 0.025], L.moustache, 0.012, 0.006);
  const head = S.build(0.0055 * detail);

  // the face: big glossy eyes, brows and a smile, placed on the sculpted surface
  const f: Feature[] = [];
  const e = L.child ? 1.18 : 1;
  const ey = 0.012, ez = 0.035;
  for (const s of [1, -1]) {
    const z = ez * s;
    const x = S.front(ey, z) - 0.007;
    f.push({ geo: SPHERE, color: '#fbfaf6', x, y: ey, z, sx: 0.014 * e, sy: 0.02 * e, sz: 0.016 * e, eye: true });
    f.push({ geo: SPHERE, color: L.iris, x: x + 0.0115 * e, y: ey - 0.001, z, sx: 0.004, sy: 0.0125 * e, sz: 0.011 * e, eye: true });
    f.push({ geo: SPHERE, color: '#16110e', x: x + 0.0142 * e, y: ey - 0.001, z, sx: 0.003, sy: 0.0068 * e, sz: 0.006 * e, eye: true });
    f.push({ geo: SPHERE, color: '#ffffff', x: x + 0.0165 * e, y: ey + 0.005 * e, z: z - 0.004 * e, sx: 0.0022, sy: 0.003, sz: 0.003, eye: true });
    if (L.old) f.push({ geo: SPHERE, color: L.skin, x: x + 0.002, y: ey + 0.013 * e, z, sx: 0.0148 * e, sy: 0.009, sz: 0.0172 * e, eye: true }); // a kind, heavy lid
    if (L.lashes) {
      f.push({ geo: SPHERE, color: '#241a16', x: x + 0.008, y: ey + 0.018 * e, z, sx: 0.006, sy: 0.0035, sz: 0.018 * e, rx: 0.15 * s, eye: true });
      f.push({ geo: SPHERE, color: '#241a16', x: x + 0.006, y: ey + 0.017 * e, z: z + 0.016 * s, sx: 0.004, sy: 0.0028, sz: 0.008, rx: -0.6 * s, eye: true });
    }
    const bx = S.front(ey + 0.037, z) - 0.002;
    const thick = L.old && !L.lips ? 1.5 : 1;
    f.push({ geo: CAPSULE, color: L.brow, x: bx, y: ey + 0.037, z, sx: 0.0045 * thick, sy: 0.011, sz: 0.0045 * thick, rx: Math.PI / 2 + 0.18 * s });
  }
  const my = -0.058;
  const mx = S.front(my, 0) - 0.0015;
  f.push({ geo: SMILE, color: L.lips && !L.moustache ? L.lips : '#7a3a34', x: mx, y: my + 0.016, z: 0, sx: 1, sy: 1, sz: L.child ? 0.9 : 1 });
  if (L.lips) f.push({ geo: SMILE_FULL, color: L.lips, x: mx - 0.001, y: my + 0.016, z: 0, sx: 1, sy: 1, sz: 1 });
  if (L.earrings) for (const s of [1, -1]) f.push({ geo: SPHERE, color: '#e3bd4f', x: -0.004, y: -0.035, z: 0.09 * s, sx: 0.008, sy: 0.008, sz: 0.008 });
  return { head, feats: f };
}

const CAPSULE = new THREE.CapsuleGeometry(1, 1, 4, 10);
// a smile: the lower part of a ring, in the face's plane (y up, z across)
function smile(r: number, tube: number, arc: number) {
  return new THREE.TorusGeometry(r, tube, 6, 18, arc).rotateZ(-Math.PI / 2 - arc / 2).rotateY(Math.PI / 2);
}
const SMILE = smile(0.016, 0.0034, Math.PI * 0.7);
const SMILE_FULL = smile(0.0165, 0.0052, Math.PI * 0.55);

function sculptedOf(type: FriendType) {
  let s = sculpted.get(type);
  if (!s) {
    const L = LOOKS[type];
    const { head, feats } = headOf(L);
    // a rougher copy for people further than a few metres away, with about a sixth of the triangles
    const far = { body: bodyOf(L, 2.4), leg: legOf(L, 2.4), arm: armOf(L, 2.2), head: headOf(L, 2.4).head };
    s = { body: bodyOf(L), leg: legOf(L), arm: armOf(L), head, feats, far };
    sculpted.set(type, s);
  }
  return s;
}

/** Make the people's meshes ahead of time (they take a moment to sculpt). */
export function preparePeople(types: Iterable<FriendType>) {
  for (const t of types) sculptedOf(t);
}

export interface Person {
  root: THREE.Group;
  marker: THREE.Object3D;
  body: THREE.Group; // breathes
  head: THREE.Group; // looks around
  arms: THREE.Group[];
  legs: THREE.Group[]; // swing when walking
  eyes: THREE.Group; // blinks
  detail: { mesh: THREE.Mesh; near: THREE.BufferGeometry; far: THREE.BufferGeometry }[];
  face: THREE.Object3D[]; // eyes, brows, mouth: hidden far away
  near: boolean;
}

function clay(geo: THREE.BufferGeometry, parent: THREE.Object3D) {
  const m = new THREE.Mesh(geo, PERSON_MAT);
  m.castShadow = true;
  parent.add(m);
  return m;
}

// Swap between the fine and the rough model.
export function setNear(p: Person, near: boolean) {
  if (p.near === near) return;
  p.near = near;
  for (const d of p.detail) d.mesh.geometry = near ? d.near : d.far;
  for (const f of p.face) f.visible = near;
}

// A person about 1.75 m tall, facing +x.
export function makePerson(type: FriendType): Person {
  const L = LOOKS[type];
  const S = sculptedOf(type);
  const root = new THREE.Group();
  const body = new THREE.Group();
  root.add(body);
  const detail: Person['detail'] = [];
  const fine = (key: keyof Parts, parent: THREE.Object3D) => {
    const m = clay(S[key], parent);
    detail.push({ mesh: m, near: S[key], far: S.far[key] });
    return m;
  };
  fine('body', body);
  const hx = -(L.hunch ?? 0);
  const legs: THREE.Group[] = [];
  for (const sgn of [1, -1]) {
    const hip = new THREE.Group();
    hip.position.set(0, HIP, 0.085 * L.slim * sgn * (L.skirt ? 0.85 : 0.95));
    root.add(hip);
    fine('leg', hip);
    legs.push(hip);
  }

  // arms hang from the shoulders and can swing
  const arms: THREE.Group[] = [];
  for (const sgn of [1, -1]) {
    const sh = new THREE.Group();
    sh.position.set(hx, 1.39, 0.178 * sgn * L.slim);
    sh.rotation.x = -0.12 * sgn;
    body.add(sh);
    fine('arm', sh);
    arms.push(sh);
    if (sgn > 0 && L.tote) {
      part(BOX, L.tote, -0.03, -0.4, 0.075, 0.24, 0.26, 0.04, sh);
      part(BOX, L.tote, -0.03, -0.14, 0.06, 0.02, 0.3, 0.012, sh); // strap over the shoulder
    }
    if (sgn < 0 && L.bag) {
      part(SPHERE, L.bag, 0.07, -0.67, -0.03, 0.11, 0.08, 0.045, sh);
      part(TORUS, L.bag, 0.07, -0.6, -0.03, 0.05, 0.05, 0.05, sh);
    }
    if (sgn > 0 && L.cane) {
      part(CYL, '#4a3424', 0.075, -0.98, 0, 0.012, 0.82, 0.012, sh);
      part(TORUS, '#4a3424', 0.045, -0.565, 0, 0.035, 0.035, 0.04, sh, 0, 0, 0);
    }
    if (sgn < 0 && L.rod) {
      // a fish bucket
      part(new THREE.CylinderGeometry(1, 0.85, 1, 14, 1, true), '#9aa3ab', 0.07, -0.75, 0, 0.13, 0.22, 0.13, sh);
      part(CYL, '#6f777e', 0.07, -0.85, 0, 0.11, 0.01, 0.11, sh);
      part(TORUS, '#6f777e', 0.07, -0.6, 0, 0.12, 0.12, 0.05, sh, 0, Math.PI / 2, 0);
      part(SPHERE, '#b9cfd9', 0.07, -0.65, 0.03, 0.08, 0.025, 0.035, sh, 0.4, 0, 0);
    }
  }

  // the head turns on the neck
  const head = new THREE.Group();
  head.position.set(hx + 0.008, 1.5, 0);
  head.scale.setScalar(L.head);
  body.add(head);
  const face = new THREE.Group();
  face.position.y = 0.108;
  head.add(face);
  fine('head', face);
  const eyes = new THREE.Group();
  face.add(eyes);
  const feats: THREE.Object3D[] = [eyes];
  for (const f of S.feats) {
    const m = part(f.geo, f.color, f.x, f.y, f.z, f.sx, f.sy, f.sz, f.eye ? eyes : face, f.rx ?? 0, f.ry ?? 0, f.rz ?? 0);
    m.castShadow = false;
    if (!f.eye) feats.push(m);
  }
  eyes.position.y = 0.012;
  for (const c of eyes.children) c.position.y -= 0.012; // blink around the eyes' middle
  if (L.tray) {
    part(CYL, '#8a6a48', 0, 0.235, 0, 0.32, 0.025, 0.32, face);
    for (let i = 0; i < 6; i++) {
      const a = (i / 6) * Math.PI * 2;
      part(TORUS, '#c98a3e', Math.cos(a) * 0.19, 0.27, Math.sin(a) * 0.19, 0.075, 0.075, 0.075, face, Math.PI / 2, 0, 0);
    }
  }

  const marker = new THREE.Mesh(new THREE.OctahedronGeometry(0.13), lambert('#ff7aa2', '#7a1d3a'));
  marker.position.y = 2.2;
  root.add(marker);
  shadow(root, 0.75, 0.75);
  root.scale.setScalar(L.scale);
  return { root, marker, body, head, arms, legs, eyes, detail, face: feats, near: true };
}

// Walking: legs and arms swing in turn, the body bobs. `amount` 0..1 blends in from standing.
export function walk(p: Person, phase: number, amount: number) {
  const s = Math.sin(phase);
  p.legs[0].rotation.z = s * 0.45 * amount;
  p.legs[1].rotation.z = -s * 0.45 * amount;
  p.arms[0].rotation.z = -s * 0.35 * amount;
  p.arms[1].rotation.z = s * 0.35 * amount;
  p.body.position.y = Math.abs(Math.cos(phase)) * 0.035 * amount;
  p.body.rotation.x = s * 0.03 * amount;
}

// Standing still: breathing, a little weight shift, small hand movements and blinking.
export function idle(p: Person, t: number, talking: boolean) {
  p.body.scale.y = 1 + Math.sin(t * 1.8) * 0.006;
  p.body.rotation.x = Math.sin(t * 0.6) * 0.02;
  p.head.rotation.z = Math.sin(t * 0.9) * 0.05 + (talking ? Math.sin(t * 5) * 0.05 : 0);
  p.head.rotation.y = Math.sin(t * 0.37) * 0.14;
  p.arms[0].rotation.z = talking ? 0.55 + Math.sin(t * 3) * 0.3 : Math.sin(t * 1.1) * 0.05;
  p.arms[1].rotation.z = talking ? 0.15 + Math.sin(t * 2.3 + 1) * 0.1 : Math.sin(t * 1.3 + 1) * 0.05;
  for (const l of p.legs) l.rotation.z *= 0.8;
  p.body.position.y *= 0.8;
  const blink = (t * 0.73) % 3.6;
  p.eyes.scale.y = blink < 0.13 ? 0.12 : 1;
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

// What the neighbours send the cat for: a loaf, a folded newspaper, a simit. About 30 cm long.
export function makeErrand(kind: 'ekmek' | 'gazete' | 'simit') {
  const root = new THREE.Group();
  if (kind === 'ekmek') {
    part(SPHERE, '#a9602c', 0, 0.07, 0, 0.17, 0.07, 0.075, root);
    for (const x of [-0.08, 0, 0.08]) part(SPHERE, '#f0c88a', x, 0.125, 0, 0.03, 0.012, 0.05, root, 0, 0, 0.5);
  } else if (kind === 'gazete') {
    part(BOX, '#ece8de', 0, 0.025, 0, 0.3, 0.05, 0.2, root);
    part(BOX, '#3c3a38', -0.04, 0.052, 0, 0.17, 0.004, 0.025, root);
    for (const z of [-0.06, 0.05]) part(BOX, '#9a968e', 0.03, 0.052, z, 0.2, 0.004, 0.012, root);
  } else {
    part(TORUS, '#c98a3e', 0, 0.04, 0, 0.11, 0.11, 0.11, root, Math.PI / 2, 0, 0);
    for (let i = 0; i < 9; i++) {
      const a = i * 0.7;
      part(SPHERE, '#f1e2bd', Math.cos(a) * 0.11, 0.075, Math.sin(a) * 0.11, 0.008, 0.006, 0.008, root);
    }
  }
  shadow(root, 0.45, 0.3);
  return root;
}

// A wicker basket on a rope, about 40 cm across, its bottom at the origin.
export function makeBasket() {
  const root = new THREE.Group();
  part(new THREE.CylinderGeometry(1, 0.8, 1, 14, 1), '#b8894f', 0, 0.13, 0, 0.21, 0.26, 0.21, root);
  part(CYL, '#7d5a32', 0, 0.255, 0, 0.19, 0.01, 0.19, root);
  for (const y of [0.06, 0.13, 0.2]) part(TORUS, '#946a3a', 0, y, 0, 0.2 - (0.2 - y) * 0.15, 0.2 - (0.2 - y) * 0.15, 0.05, root, Math.PI / 2, 0, 0);
  part(new THREE.TorusGeometry(1, 0.05, 6, 16, Math.PI), '#7d5a32', 0, 0.26, 0, 0.2, 0.22, 0.2, root);
  return root;
}

// A little food bowl a neighbour puts down for the cat.
export function makeBowl() {
  const root = new THREE.Group();
  part(new THREE.CylinderGeometry(1, 0.75, 1, 16), '#d9573f', 0, 0.045, 0, 0.16, 0.09, 0.16, root);
  part(CYL, '#8a5a34', 0, 0.088, 0, 0.13, 0.01, 0.13, root);
  for (let i = 0; i < 7; i++) {
    const a = i * 2.4, r = 0.03 + (i % 3) * 0.03;
    part(SPHERE, i % 2 ? '#a46a3c' : '#c08850', Math.cos(a) * r, 0.1, Math.sin(a) * r, 0.025, 0.02, 0.025, root);
  }
  shadow(root, 0.4, 0.4);
  return root;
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
