import * as THREE from 'three';
import type { CatSkin } from '../game/levels';
import type { FriendType } from '../game/engine';
import { materials } from './materials';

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

const CLOTHES: Record<FriendType, { top: string; bottom: string; hat?: string; s: number }> = {
  teyze: { top: '#8e3b5a', bottom: '#3d3a52', hat: '#e3b23c', s: 1 },
  simitci: { top: '#f1ede4', bottom: '#4a4a52', s: 1 },
  balikci: { top: '#2f4f7a', bottom: '#2a2a30', hat: '#1f2a3a', s: 1 },
  amca: { top: '#7a5a3a', bottom: '#3a3a40', hat: '#5a5a5e', s: 1.02 },
  cocuk: { top: '#e0563b', bottom: '#3b6fb6', s: 0.66 },
};

export function makePerson(type: FriendType) {
  const root = new THREE.Group();
  const c = CLOTHES[type];
  const skin = '#e2b08c';
  for (const s of [1, -1]) part(CYL, c.bottom, 0, 0.42, 0.1 * s, 0.075, 0.84, 0.075, root);
  if (type === 'teyze') part(new THREE.ConeGeometry(1, 1, 10), c.bottom, 0, 0.55, 0, 0.32, 0.9, 0.32, root);
  part(CYL, c.top, 0, 1.12, 0, 0.21, 0.6, 0.17, root);
  part(SPHERE, c.top, 0, 1.42, 0, 0.22, 0.1, 0.18, root);
  for (const s of [1, -1]) part(CYL, c.top, 0.02, 1.12, 0.25 * s, 0.055, 0.56, 0.055, root, 0.12 * s, 0, 0);
  part(SPHERE, skin, 0, 1.64, 0, 0.12, 0.14, 0.12, root);
  if (type === 'teyze') part(SPHERE, c.hat!, -0.01, 1.67, 0, 0.14, 0.15, 0.135, root);
  else part(SPHERE, '#3a2a20', -0.02, 1.7, 0, 0.12, 0.1, 0.12, root);
  if (type === 'balikci' || type === 'amca') {
    part(CYL, c.hat!, 0, 1.76, 0, 0.13, 0.06, 0.13, root);
    part(BOX, c.hat!, 0.1, 1.74, 0, 0.1, 0.02, 0.18, root);
  }
  if (type === 'simitci') {
    part(CYL, '#8a6a48', 0, 1.82, 0, 0.36, 0.04, 0.36, root);
    for (let i = 0; i < 5; i++) {
      const a = (i / 5) * Math.PI * 2;
      part(TORUS, '#c98a3e', Math.cos(a) * 0.2, 1.86, Math.sin(a) * 0.2, 0.08, 0.08, 0.08, root, Math.PI / 2, 0, 0);
    }
  }
  if (type === 'balikci') part(CYL, '#6b5a40', 0.35, 1.5, 0.25, 0.015, 2.4, 0.015, root, 0, 0, -0.5);
  const marker = new THREE.Mesh(new THREE.OctahedronGeometry(0.16), lambert('#ff7aa2', '#7a1d3a'));
  marker.position.y = 2.15;
  root.add(marker);
  shadow(root, 0.8, 0.8);
  root.scale.setScalar(c.s * 1.08);
  return { root, marker };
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

export function makeCar(color: string) {
  const root = new THREE.Group();
  part(BOX, color, 0, 0.62, 0, 4.2, 0.75, 1.75, root);
  part(BOX, color, -0.25, 1.28, 0, 2.2, 0.6, 1.6, root);
  part(BOX, '#2b3a4a', -0.25, 1.26, 0, 2.24, 0.42, 1.64, root);
  part(BOX, '#2b3a4a', -0.25, 1.26, 0, 1.6, 0.42, 1.66, root);
  for (const [x, z] of [[1.35, 0.8], [1.35, -0.8], [-1.35, 0.8], [-1.35, -0.8]]) {
    part(CYL, '#1c1c1c', x, 0.34, z, 0.34, 0.24, 0.34, root, Math.PI / 2, 0, 0);
  }
  for (const s of [1, -1]) part(BOX, '#fff6d8', 2.1, 0.7, 0.6 * s, 0.05, 0.16, 0.3, root);
  if (color === '#f2c14e') part(BOX, '#222222', -0.2, 1.65, 0, 0.5, 0.18, 0.7, root);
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
