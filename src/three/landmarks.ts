import * as THREE from 'three';
import * as T from './textures';

// Detailed models of the great landmarks, in their own stone, glass and lead. Each is built once at
// its true size around (0, 0, 0) and copied; the caller places it and may draw it larger than life.

let M: Record<string, THREE.Material> | null = null;
function mats() {
  if (M) return M;
  const lam = (o: THREE.MeshLambertMaterialParameters) => new THREE.MeshLambertMaterial(o);
  const rail = T.railingTexture();
  rail.repeat.set(80, 1);
  M = {
    galataBody: lam({ map: T.galataBodyTexture() }),
    galataTop: lam({ map: T.galataTopTexture() }),
    rail: lam({ map: rail, alphaTest: 0.5, side: THREE.DoubleSide }),
    lead: lam({ map: T.leadTexture() }),
    corbel: lam({ color: '#c9bca2' }),
    gold: lam({ color: '#d9b25a', emissive: '#3a2a08' }),
    wall: lam({ map: T.maidenWallTexture() }),
    white: lam({ color: '#f1ece2' }),
    quay: lam({ color: '#c3bba9' }),
    pier: lam({ color: '#9a9284' }),
    rock: lam({ color: '#6c665d', flatShading: true }),
    flag: lam({ color: '#d8312b', side: THREE.DoubleSide }),
  };
  return M;
}

function mesh(parent: THREE.Object3D, geo: THREE.BufferGeometry, mat: THREE.Material, x = 0, y = 0, z = 0, sx = 1, sy = 1, sz = 1, ry = 0) {
  const m = new THREE.Mesh(geo, mat);
  m.position.set(x, y, z);
  m.scale.set(sx, sy, sz);
  m.rotation.y = ry;
  m.castShadow = true;
  m.receiveShadow = true;
  parent.add(m);
  return m;
}

// A surface of revolution from a radius-of-height function, with points evenly spaced in height so
// the texture's v runs straight up.
function turned(r: (t: number) => number, y0: number, y1: number, n: number, seg: number) {
  const pts: THREE.Vector2[] = [];
  for (let i = 0; i <= n; i++) {
    const t = i / n;
    pts.push(new THREE.Vector2(Math.max(0.001, r(t)), y0 + (y1 - y0) * t));
  }
  return new THREE.LatheGeometry(pts, seg);
}

// A box whose texture repeats every tw by th metres on each face, instead of stretching.
function tiledBox(w: number, h: number, d: number, tw: number, th: number) {
  const g = new THREE.BoxGeometry(w, h, d);
  const uv = g.getAttribute('uv');
  // faces in order +x, -x, +y, -y, +z, -z; four corners each
  const size = [[d, h], [d, h], [w, d], [w, d], [w, h], [w, h]];
  for (let f = 0; f < 6; f++) {
    for (let k = 0; k < 4; k++) {
      const i = f * 4 + k;
      uv.setXY(i, (uv.getX(i) * size[f][0]) / tw, (uv.getY(i) * size[f][1]) / th);
    }
  }
  return g;
}

let galataProto: THREE.Group | null = null;

// Galata Tower, 1348: a round tower of rough grey stone, 16 m across, with a gallery round its top
// floor and a tall pointed lead roof. About 67 m to the tip.
export function galataModel() {
  if (!galataProto) {
    const m = mats();
    const g = new THREE.Group();
    // the body flares out a little at the foot
    mesh(g, turned((t) => 8.4 + 0.8 * Math.max(0, 1 - t * 9) ** 2, 0, 44, 44, 40), m.galataBody);
    // the gallery: a stone ledge on corbels, with an iron railing
    mesh(g, new THREE.LatheGeometry([[8.3, 43.6], [9.6, 43.9], [10.4, 44.3], [10.4, 44.9], [8.3, 44.9]].map(([r, y]) => new THREE.Vector2(r, y)), 48), m.corbel);
    mesh(g, new THREE.CylinderGeometry(10.3, 10.3, 1.15, 64, 1, true), m.rail, 0, 45.5);
    // the top floor with its tall windows, and a cornice
    mesh(g, new THREE.CylinderGeometry(7.7, 7.7, 7, 40, 1, true), m.galataTop, 0, 48.4);
    mesh(g, new THREE.LatheGeometry([[7.6, 51.8], [8.4, 52.0], [8.7, 52.4], [8.7, 52.7], [7.4, 52.8]].map(([r, y]) => new THREE.Vector2(r, y)), 40), m.corbel);
    // the lead cone, slightly hollow-sided, with a gilt finial
    mesh(g, turned((t) => 8.55 * (1 - t) ** 1.12, 52.6, 66.4, 14, 40), m.lead);
    mesh(g, new THREE.SphereGeometry(0.4, 10, 8), m.gold, 0, 66.6);
    mesh(g, new THREE.CylinderGeometry(0.07, 0.1, 2.2, 6), m.gold, 0, 67.8);
    galataProto = g;
  }
  return galataProto.clone();
}

let maidenProto: THREE.Group | null = null;

// The Maiden's Tower: a small rocky island with a stone quay, a whitewashed hall and the tower,
// square below and eight-sided above, under a pointed lead dome. About 31 m to the tip.
export function maidenModel() {
  if (!maidenProto) {
    const m = mats();
    const g = new THREE.Group();
    const cyl = new THREE.CylinderGeometry(1, 1, 1, 32);
    mesh(g, cyl, m.pier, -1, -0.9, 0, 22, 3.6, 17); // the island's stone base
    mesh(g, cyl, m.quay, -1, 0.95, 0, 21.4, 0.3, 16.4); // its paved top
    // rocks heaped round the waterline
    const rock = new THREE.DodecahedronGeometry(1, 0);
    for (let i = 0; i < 26; i++) {
      const a = (i / 26) * Math.PI * 2 + Math.sin(i * 7.1) * 0.1;
      const s = 1.6 + ((i * 37) % 10) / 6;
      mesh(g, rock, m.rock, -1 + Math.cos(a) * 22.5, -0.4, Math.sin(a) * 17.5, s * 1.3, s * 0.8, s, i);
    }
    // the hall: two storeys of arched windows under a low lead roof
    mesh(g, tiledBox(20, 8, 11, 3, 4), m.wall, -5, 1.1 + 4, 0);
    mesh(g, new THREE.BoxGeometry(20.6, 0.5, 11.6), m.white, -5, 9.3, 0);
    mesh(g, new THREE.ConeGeometry(1, 1, 4).rotateY(Math.PI / 4), m.lead, -5, 10.6, 0, 14.4, 2.2, 8);
    // the tower
    mesh(g, tiledBox(8.4, 15.5, 8.4, 2.8, 3.875), m.wall, 7, 1.1 + 7.75, 0);
    mesh(g, new THREE.BoxGeometry(9.2, 0.6, 9.2), m.white, 7, 16.9, 0);
    const oct = new THREE.CylinderGeometry(3.9, 3.9, 6.6, 8, 1, true);
    const ou = oct.getAttribute('uv');
    for (let i = 0; i < ou.count; i++) ou.setX(i, ou.getX(i) * 8); // one bay on each of the eight sides
    mesh(g, oct, m.wall, 7, 20.5, 0, 1, 1, 1, Math.PI / 8);
    mesh(g, new THREE.CylinderGeometry(4.6, 4.6, 0.5, 8), m.white, 7, 23.9, 0, 1, 1, 1, Math.PI / 8);
    mesh(g, new THREE.CylinderGeometry(4.5, 4.5, 1, 8, 1, true), m.rail, 7, 24.65, 0, 1, 1, 1, Math.PI / 8); // the balcony round the dome
    // a pointed dome of lead and its finial
    mesh(g, turned((t) => 3.75 * Math.cos(t * Math.PI / 2) ** 0.75, 24.15, 30.4, 12, 24), m.lead, 7, 0, 0);
    mesh(g, new THREE.SphereGeometry(0.35, 8, 6), m.gold, 7, 30.6, 0);
    mesh(g, new THREE.CylinderGeometry(0.06, 0.09, 1.6, 6), m.gold, 7, 31.5, 0);
    // the flag on its pole at the end of the hall
    mesh(g, new THREE.CylinderGeometry(0.1, 0.12, 12, 6), m.white, -17, 7, 3.5);
    mesh(g, new THREE.PlaneGeometry(3, 2), m.flag, -15.5, 12, 3.5);
    maidenProto = g;
  }
  return maidenProto.clone();
}
