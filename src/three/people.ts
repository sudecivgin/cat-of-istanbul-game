// The townspeople: Quaternius' Universal Base Characters (CC0) — real faces, eyes, brows and
// hair on a 65-bone skeleton — dressed here in code, and moved by his Universal Animation
// Library 1 and 2 (CC0). tools/people2game.py packs both into assets/people.
//
// Every person is one skinned mesh (body, eyes, brows, hair, skirt and cap merged), so one draw
// call; the clothes are painted by the material from where each point sits in the T-pose.
import * as THREE from 'three';
import { inflate } from 'pako';
import { b64 } from '../game/world';
import type { FriendType } from '../game/engine';
import { lambert, part, shadow, SPHERE, CYL, BOX, TORUS } from './props';

type Sex = 'man' | 'woman';
export type Move = 'Idle_Loop' | 'Idle_Talking_Loop' | 'Walk_Loop' | 'Walk_Formal_Loop' | 'Jog_Fwd_Loop' | 'Sprint_Loop'
  | 'PickUp_Table' | 'Interact' | 'Crouch_Idle_Loop' | 'Sitting_Idle_Loop' | 'Push_Loop' | 'Dance_Loop'
  | 'Idle_FoldArms_Loop' | 'Idle_TalkingPhone_Loop' | 'Walk_Carry_Loop' | 'Yes' | 'Idle_No_Loop'
  | 'Idle_Rail_Loop' | 'Idle_Rail_Call' | 'Consume';

interface Look {
  sex: Sex; skin: string; brow: string;
  hair?: { style: 'Hair_SimpleParted' | 'Hair_Long' | 'Hair_Buns' | 'Hair_Buzzed' | 'Hair_BuzzedFemale'; color: string };
  beard?: string; moustache?: string; lips?: string;
  top: string; sleeve: 'long' | 'short'; bottom: string; legEnd: number; // where the trousers end (m above the ground)
  skirt?: string; shoes: string; sole?: string; shoeTop: number; vest?: string; apron?: string;
  cap?: { kind: 'beanie' | 'flatcap'; color: string };
  belly?: number; hips?: number; scale: number;
  build: { shoulders: number; limbs: number }; // the superhero bases made into ordinary people: narrower, thinner
  bag?: string; tote?: string; cane?: boolean; bucket?: boolean; tray?: boolean; earrings?: boolean;
  walk: Move; idle: Move; talk: Move;
}

const LOOKS: Record<FriendType, Look> = {
  teyze: {
    sex: 'woman', skin: '#e9c0a2', brow: '#5a4034', lips: '#a8505c',
    top: '#8a4f6c', sleeve: 'long', bottom: '#454459', legEnd: 0.14, skirt: '#454459', shoes: '#5a2630', shoeTop: 0.12,
    hair: { style: 'Hair_Buns', color: '#4a3226' }, belly: 0.045, hips: 0.035, scale: 0.95, bag: '#6b3f2a', earrings: true,
    build: { shoulders: 0.97, limbs: 0.95 },
    walk: 'Walk_Loop', idle: 'Idle_Loop', talk: 'Idle_Talking_Loop',
  },
  abla: {
    sex: 'woman', skin: '#f1c9aa', brow: '#4a2e22', lips: '#b8405a', hair: { style: 'Hair_Long', color: '#5a2e1e' },
    top: '#e0913e', sleeve: 'short', bottom: '#3e5f8f', legEnd: 0.13, shoes: '#d8413f', sole: '#f4f1ea', shoeTop: 0.1,
    scale: 0.98, tote: '#ebe2cf', earrings: true,
    build: { shoulders: 0.97, limbs: 0.93 },
    walk: 'Walk_Formal_Loop', idle: 'Idle_TalkingPhone_Loop', talk: 'Idle_Talking_Loop',
  },
  simitci: {
    sex: 'man', skin: '#d6a586', brow: '#2f241e', hair: { style: 'Hair_SimpleParted', color: '#2f241e' }, moustache: '#2f241e',
    top: '#f1ede4', sleeve: 'long', bottom: '#3d3d45', legEnd: 0.13, shoes: '#3b2a20', shoeTop: 0.11,
    vest: '#5a6b4a', apron: '#ebe4d2', belly: 0.03, scale: 1.0, tray: true,
    build: { shoulders: 0.93, limbs: 0.9 },
    walk: 'Walk_Carry_Loop', idle: 'Idle_Loop', talk: 'Idle_Talking_Loop',
  },
  balikci: {
    sex: 'man', skin: '#c99a7c', brow: '#8a8580', hair: { style: 'Hair_Buzzed', color: '#8a8580' }, beard: '#a39d95',
    top: '#2e4a6e', sleeve: 'long', bottom: '#2c2c31', legEnd: 0.3, shoes: '#e2b23a', shoeTop: 0.32,
    cap: { kind: 'beanie', color: '#b8433a' }, belly: 0.035, scale: 1.0, bucket: true,
    build: { shoulders: 0.95, limbs: 0.93 },
    walk: 'Walk_Loop', idle: 'Idle_Loop', talk: 'Idle_Talking_Loop',
  },
  amca: {
    sex: 'man', skin: '#e2b699', brow: '#d6d2ca', hair: { style: 'Hair_Buzzed', color: '#d6d2ca' }, moustache: '#e2ded6',
    top: '#e7e1d4', sleeve: 'long', bottom: '#4a4a50', legEnd: 0.13, shoes: '#6a4028', shoeTop: 0.11,
    vest: '#6e5038', cap: { kind: 'flatcap', color: '#5d5a55' }, belly: 0.04, scale: 0.96, cane: true,
    build: { shoulders: 0.92, limbs: 0.88 },
    walk: 'Walk_Formal_Loop', idle: 'Idle_Loop', talk: 'Idle_Talking_Loop',
  },
};

// ---------------------------------------------------------------- the packed data

interface MeshData { count: number; lo: number[]; hi: number[]; pos: string; nrm: string; idx: string; uv?: string; joints?: string; weights?: string }
interface Body { bones: { name: string; parent: number; t: number[]; r: number[] }[]; parts: Record<'body' | 'eyes' | 'brows', MeshData>; tex: { size: number; rgb: string } }
interface PeopleFile { man: Body; woman: Body; hair: Record<string, MeshData>; eye: { size: number; rgb: string } }
interface MovesFile { moves: Record<string, { duration: number; tracks: { bone: string; path: 'r' | 't'; step: number; n: number; times: string; values: string }[] }> }

let people: PeopleFile | null = null, movesFile: MovesFile | null = null;
const P = () => (people ??= require('../../assets/people/people.json') as PeopleFile);
const M = () => (movesFile ??= require('../../assets/people/moves.json') as MovesFile);

function bytes(s: string) {
  return inflate(b64(s)).slice();
}
const u16 = (s: string) => new Uint16Array(bytes(s).buffer);
const i16 = (s: string) => new Int16Array(bytes(s).buffer);
const i8 = (s: string) => new Int8Array(bytes(s).buffer);

interface Raw { pos: Float32Array; nrm: Float32Array; idx: Uint16Array; uv?: Float32Array; joints?: Uint8Array; weights?: Float32Array }
function unpack(m: MeshData): Raw {
  const q = u16(m.pos), n = i8(m.nrm);
  const pos = new Float32Array(m.count * 3), nrm = new Float32Array(m.count * 3);
  for (let i = 0; i < m.count * 3; i++) {
    const a = i % 3;
    pos[i] = m.lo[a] + (q[i] / 65535) * (m.hi[a] - m.lo[a]);
    nrm[i] = n[i] / 127;
  }
  const r: Raw = { pos, nrm, idx: u16(m.idx) };
  if (m.uv) r.uv = Float32Array.from(u16(m.uv), (v) => v / 65535);
  if (m.joints) r.joints = bytes(m.joints);
  if (m.weights) r.weights = Float32Array.from(bytes(m.weights!), (v) => v / 255);
  return r;
}

const textures = new Map<string, THREE.DataTexture>();
const skinMean = new Map<Sex, THREE.Color>();
function texture(key: string, t: { size: number; rgb: string }, sex?: Sex) {
  let tex = textures.get(key);
  if (!tex) {
    const rgb = bytes(t.rgb), n = t.size * t.size;
    const rgba = new Uint8Array(n * 4);
    let r = 0, g = 0, b = 0, c = 0;
    for (let i = 0; i < n; i++) {
      rgba[i * 4] = rgb[i * 3];
      rgba[i * 4 + 1] = rgb[i * 3 + 1];
      rgba[i * 4 + 2] = rgb[i * 3 + 2];
      rgba[i * 4 + 3] = 255;
      if (rgb[i * 3] > 90) { // skin, not the dark underwear
        r += rgb[i * 3];
        g += rgb[i * 3 + 1];
        b += rgb[i * 3 + 2];
        c++;
      }
    }
    if (sex) skinMean.set(sex, new THREE.Color().setRGB(r / c / 255, g / c / 255, b / c / 255, THREE.SRGBColorSpace));
    tex = new THREE.DataTexture(rgba, t.size, t.size, THREE.RGBAFormat);
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.magFilter = THREE.LinearFilter;
    tex.minFilter = THREE.LinearMipmapLinearFilter;
    tex.generateMipmaps = true;
    tex.needsUpdate = true;
    textures.set(key, tex);
  }
  return tex;
}

// ---------------------------------------------------------------- skeleton and moves

function skeletonOf(sex: Sex) {
  const B = P()[sex].bones;
  const bones = B.map((b) => {
    const bone = new THREE.Bone();
    bone.name = b.name;
    bone.position.fromArray(b.t);
    bone.quaternion.fromArray(b.r);
    return bone;
  });
  const top = new THREE.Group();
  B.forEach((b, i) => (b.parent < 0 ? top : bones[b.parent]).add(bones[i]));
  return { top, bones, by: Object.fromEntries(bones.map((b) => [b.name, b])) as Record<string, THREE.Bone> };
}

/** rest-pose world matrices of the bones (the model's own space: y up, facing +z, left at +x) */
const restCache = new Map<Sex, Record<string, THREE.Matrix4>>();
function rest(sex: Sex) {
  let r = restCache.get(sex);
  if (!r) {
    const s = skeletonOf(sex);
    s.top.updateMatrixWorld(true);
    r = Object.fromEntries(s.bones.map((b) => [b.name, b.matrixWorld.clone()]));
    restCache.set(sex, r);
  }
  return r;
}

const clipCache = new Map<string, THREE.AnimationClip>();
function clip(sex: Sex, name: Move) {
  const key = sex + name;
  let c = clipCache.get(key);
  if (!c) {
    const src = M().moves[name];
    const pelvis = P()[sex].bones.find((b) => b.name === 'pelvis')!.t;
    const tracks = src.tracks.map((t) => {
      const times = Float32Array.from(u16(t.times), (v) => v / 1000);
      const raw = i16(t.values);
      if (t.path === 'r') {
        const v = Float32Array.from(raw, (x) => x / 32767);
        for (let i = 0; i < v.length; i += 4) { // renormalise after packing
          const l = Math.hypot(v[i], v[i + 1], v[i + 2], v[i + 3]) || 1;
          v[i] /= l; v[i + 1] /= l; v[i + 2] /= l; v[i + 3] /= l;
        }
        return new THREE.QuaternionKeyframeTrack(`${t.bone}.quaternion`, times, v, t.step ? THREE.InterpolateDiscrete : undefined);
      }
      // the pelvis moves relative to its own rest place, so short and tall bodies both stand on the ground
      const v = Float32Array.from(raw, (x, i) => x / 10000 + pelvis[i % 3]);
      return new THREE.VectorKeyframeTrack(`${t.bone}.position`, times, v, t.step ? THREE.InterpolateDiscrete : undefined);
    });
    c = new THREE.AnimationClip(name, src.duration, tracks);
    clipCache.set(key, c);
  }
  return c;
}

// ---------------------------------------------------------------- the clothes

// Where each piece of clothing sits on the T-posed body; the same rules colour the material.
interface Fit { waist: number; neck: number; shoulder: number; elbow: number; wrist: number }
const FIT: Record<Sex, Fit> = {
  man: { waist: 1.0, neck: 1.49, shoulder: 0.2, elbow: 0.46, wrist: 0.69 },
  woman: { waist: 0.99, neck: 1.43, shoulder: 0.15, elbow: 0.39, wrist: 0.625 },
};
// how much a point is covered by cloth: 0 bare skin, 1 clothes, 2 shoes
function cover(L: Look, f: Fit, x: number, y: number, z: number) {
  const ax = Math.abs(x);
  const arm = ax > f.shoulder && y > 1.2;
  if (arm) return ax < (L.sleeve === 'long' ? f.wrist - 0.02 : f.shoulder + 0.13) ? 1 : 0;
  if (y < L.shoeTop) return 2;
  if (y < f.waist) return y > L.legEnd ? 1 : 0;
  if (ax > 0.085) return 1;
  const neck = f.neck - (z > 0.02 ? 0.05 * Math.max(0, 1 - ax / 0.07) : 0);
  return y < neck ? 1 : 0;
}

const CLOTH_GLSL = /* glsl */ `
uniform vec3 uTop, uBottom, uShoes, uVest, uApron, uSkinTint;
uniform vec4 uFit;   // waist, neck, shoulder, wrist
uniform vec4 uCut;   // sleeve end, trousers end, shoes top, flags: 1 vest + 2 apron
varying vec3 vRest;
varying float vPart;
varying vec3 vTint;
vec3 dress(vec3 skin) {
  vec3 p = vRest;
  float ax = abs(p.x);
  float flags = uCut.w;
  float vest = mod(flags, 2.0), apron = floor(flags / 2.0);
  if (ax > uFit.z && p.y > 1.2) return ax < uCut.x ? uTop : skin;              // arms (T-pose)
  if (p.y < uCut.z) return mix(uShoes, uShoes * 0.45, step(p.y, 0.022));        // shoes, darker sole
  if (p.y < uFit.x) {
    if (p.y > uFit.x - 0.03) return vec3(0.09, 0.07, 0.06);                     // belt
    return p.y > uCut.y ? uBottom : skin;
  }
  float neck = uFit.y - (p.z > 0.02 ? 0.05 * max(0.0, 1.0 - ax / 0.07) : 0.0);
  if (p.y > neck && ax < 0.085) return skin;
  if (apron > 0.5 && p.z > 0.0 && ax < 0.13 && p.y < uFit.x + 0.24) return uApron; // the bib
  if (vest > 0.5 && (ax > 0.045 || p.z < 0.0)) return uVest;
  return uTop;
}
`;

const matCache = new Map<FriendType, THREE.MeshLambertMaterial>();
function materialOf(type: FriendType) {
  let m = matCache.get(type);
  if (m) return m;
  const L = LOOKS[type], f = FIT[L.sex];
  const map = texture(L.sex, P()[L.sex].tex, L.sex);
  const eye = texture('eye', P().eye);
  const lin = (h: string) => new THREE.Color(h);
  const tint = lin(L.skin);
  const mean = skinMean.get(L.sex)!;
  tint.r /= mean.r; tint.g /= mean.g; tint.b /= mean.b;
  const uniforms = {
    uTop: { value: lin(L.top) }, uBottom: { value: lin(L.bottom) }, uShoes: { value: lin(L.shoes) },
    uVest: { value: lin(L.vest ?? L.top) }, uApron: { value: lin(L.apron ?? L.top) }, uSkinTint: { value: tint },
    uFit: { value: new THREE.Vector4(f.waist, f.neck, f.shoulder, f.wrist) },
    uCut: { value: new THREE.Vector4(L.sleeve === 'long' ? f.wrist - 0.02 : f.shoulder + 0.13, L.legEnd, L.shoeTop, (L.vest ? 1 : 0) + (L.apron ? 2 : 0)) },
    eyeMap: { value: eye },
  };
  m = new THREE.MeshLambertMaterial({ map });
  m.onBeforeCompile = (sh) => {
    Object.assign(sh.uniforms, uniforms);
    sh.vertexShader = sh.vertexShader
      .replace('#include <common>', '#include <common>\nattribute float part;\nattribute vec3 tint;\nvarying vec3 vRest;\nvarying float vPart;\nvarying vec3 vTint;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvRest = position; vPart = part; vTint = tint;');
    sh.fragmentShader = sh.fragmentShader
      .replace('#include <common>', '#include <common>\nuniform sampler2D eyeMap;\n' + CLOTH_GLSL)
      .replace('#include <map_fragment>', `
        vec3 col;
        if (vPart > 1.5) col = vTint;
        else if (vPart > 0.5) col = texture2D(eyeMap, vMapUv).rgb;
        else col = dress(texture2D(map, vMapUv).rgb * uSkinTint);
        diffuseColor.rgb *= col;`);
  };
  m.customProgramCacheKey = () => 'townsperson';
  matCache.set(type, m);
  return m;
}

// ---------------------------------------------------------------- building a body

interface Piece { pos: number[]; nrm: number[]; idx: number[]; joints: number[]; weights: number[]; tint: number[] }
function piece(): Piece {
  return { pos: [], nrm: [], idx: [], joints: [], weights: [], tint: [] };
}

/** a hairstyle, beard or brows from head space into the body's, all on the head bone */
function onHead(into: Piece, m: Raw, head: THREE.Matrix4, headBone: number, color: string, keep?: (x: number, y: number, z: number) => boolean) {
  const v = new THREE.Vector3(), n = new THREE.Vector3(), nm = new THREE.Matrix3().getNormalMatrix(head);
  const c = new THREE.Color(color);
  const map = new Int32Array(m.pos.length / 3).fill(-1);
  const base = into.pos.length / 3;
  let k = 0;
  for (let i = 0; i < m.pos.length / 3; i++) {
    v.fromArray(m.pos, i * 3).applyMatrix4(head);
    if (keep && !keep(v.x, v.y, v.z)) continue;
    n.fromArray(m.nrm, i * 3).applyMatrix3(nm).normalize();
    into.pos.push(v.x, v.y, v.z);
    into.nrm.push(n.x, n.y, n.z);
    into.joints.push(headBone, 0, 0, 0);
    into.weights.push(1, 0, 0, 0);
    into.tint.push(c.r, c.g, c.b);
    map[i] = base + k++;
  }
  for (let t = 0; t < m.idx.length; t += 3) {
    const a = map[m.idx[t]], b = map[m.idx[t + 1]], d = map[m.idx[t + 2]];
    if (a >= 0 && b >= 0 && d >= 0) into.idx.push(a, b, d);
  }
}

/** a lathed skirt, flaring from the waist, swinging with the thighs at the hem */
function skirt(into: Piece, L: Look, f: Fit, bone: (n: string) => number) {
  const c = new THREE.Color(L.skirt!);
  const rows = 9, segs = 28, top = f.waist - 0.005, hem = 0.3;
  const base = into.pos.length / 3;
  for (let r = 0; r <= rows; r++) {
    const t = r / rows, y = top + (hem - top) * t;
    const rad = 0.155 + (L.hips ?? 0) + 0.1 * Math.pow(t, 0.8);
    for (let s = 0; s <= segs; s++) {
      const a = (s / segs) * Math.PI * 2;
      const x = Math.sin(a) * rad, z = Math.cos(a) * rad * 0.86 - 0.025;
      into.pos.push(x, y, z);
      const nx = Math.sin(a), nz = Math.cos(a) / 0.86, nl = Math.hypot(nx, 0.25, nz);
      into.nrm.push(nx / nl, 0.25 / nl, nz / nl);
      const sway = Math.min(1, Math.max(0, (top - 0.08 - y) / 0.5)) * Math.min(1, Math.abs(x) / 0.1) * 0.75;
      into.joints.push(bone('pelvis'), bone(x > 0 ? 'thigh_l' : 'thigh_r'), 0, 0);
      into.weights.push(1 - sway, sway, 0, 0);
      into.tint.push(c.r, c.g, c.b);
    }
  }
  for (let r = 0; r < rows; r++) for (let s = 0; s < segs; s++) {
    const a = base + r * (segs + 1) + s, b = a + segs + 1;
    into.idx.push(a, b, a + 1, a + 1, b, b + 1);
  }
}

/** an apron hanging in front from the belt, swinging with the thighs */
function apron(into: Piece, L: Look, f: Fit, bone: (n: string) => number) {
  const c = new THREE.Color(L.apron!);
  const rows = 6, cols = 8, top = f.waist + 0.01, hem = 0.52;
  const base = into.pos.length / 3;
  for (let r = 0; r <= rows; r++) for (let k = 0; k <= cols; k++) {
    const t = r / rows, y = top + (hem - top) * t, x = -0.17 + (0.34 * k) / cols;
    const z = 0.14 + (L.belly ?? 0) * 1.2 * (1 - t) - 1.6 * x * x + 0.03 * t;
    into.pos.push(x, y, z);
    const l = Math.hypot(3.2 * x, 0, 1);
    into.nrm.push((3.2 * x) / l, 0, 1 / l);
    const sway = Math.min(1, Math.max(0, (top - 0.06 - y) / 0.35)) * Math.min(1, Math.abs(x) / 0.08) * 0.8;
    into.joints.push(bone('pelvis'), bone(x > 0 ? 'thigh_l' : 'thigh_r'), 0, 0);
    into.weights.push(1 - sway, sway, 0, 0);
    into.tint.push(c.r, c.g, c.b);
  }
  for (let r = 0; r < rows; r++) for (let k = 0; k < cols; k++) {
    const a = base + r * (cols + 1) + k, b = a + cols + 1;
    into.idx.push(a, b, a + 1, a + 1, b, b + 1, a, a + 1, b, a + 1, b + 1, b); // both faces
  }
}

/** real shoes over the feet: a rounded upper on a flat sole, bending at the ball; boots go up the shin */
function shoes(into: Piece, L: Look, sex: Sex, bone: (n: string) => number) {
  const R = rest(sex);
  const up = new THREE.Color(L.shoes), sole = new THREE.Color(L.sole ?? '#2a221e');
  for (const side of ['l', 'r'] as const) {
    const foot = new THREE.Vector3().setFromMatrixPosition(R['foot_' + side]);
    const ball = new THREE.Vector3().setFromMatrixPosition(R['ball_' + side]);
    const calf = new THREE.Vector3().setFromMatrixPosition(R['calf_' + side]);
    const z0 = foot.z - 0.05, z1 = ball.z + 0.15, cz = (z0 + z1) / 2, rz = (z1 - z0) / 2;
    const cx = foot.x, cy = 0.045, ry = 0.068;
    const rows = 12, segs = 22, base = into.pos.length / 3;
    for (let r = 0; r <= rows; r++) for (let k = 0; k <= segs; k++) {
      const th = (r / rows) * Math.PI, ph = (k / segs) * Math.PI * 2;
      const nx = Math.sin(th) * Math.sin(ph), ny = Math.cos(th), nz = Math.sin(th) * Math.cos(ph);
      const rx = 0.052 * (nz > 0 ? 1 + 0.12 * nz : 1 - 0.1 * -nz); // a wider toe, a narrower heel
      const lift = nz > 0.4 ? (nz - 0.4) * 0.03 : 0; // the toe turns up a little
      const x = cx + nx * rx, y = Math.max(0.004, cy + ny * ry * (nz > 0 ? 1 - 0.35 * nz : 1)) + (ny > 0 ? 0 : lift), z = cz + nz * rz;
      into.pos.push(x, y, z);
      const l = Math.hypot(nx / rx, ny / ry, nz / rz);
      into.nrm.push(nx / rx / l, y <= 0.005 ? -1 : ny / ry / l, nz / rz / l);
      const b = Math.min(1, Math.max(0, (z - (ball.z - 0.03)) / 0.06));
      into.joints.push(bone('foot_' + side), bone('ball_' + side), 0, 0);
      into.weights.push(1 - b, b, 0, 0);
      const c = y < 0.024 ? sole : up;
      into.tint.push(c.r, c.g, c.b);
    }
    for (let r = 0; r < rows; r++) for (let k = 0; k < segs; k++) {
      const a = base + r * (segs + 1) + k, b = a + segs + 1;
      into.idx.push(a, b, a + 1, a + 1, b, b + 1);
    }
    if (L.shoeTop > 0.2) {
      // a boot's shaft round the shin, up to the shoe top
      const b0 = into.pos.length / 3, n = 16, rows2 = 4;
      for (let r = 0; r <= rows2; r++) for (let k = 0; k <= n; k++) {
        const y = 0.06 + ((L.shoeTop - 0.06) * r) / rows2, a = (k / n) * Math.PI * 2;
        const t = (y - foot.y) / (calf.y - foot.y);
        const lx = foot.x + (calf.x - foot.x) * t, lz = foot.z + (calf.z - foot.z) * t;
        const rad = 0.058 + 0.008 * (r / rows2);
        into.pos.push(lx + Math.sin(a) * rad, y, lz + Math.cos(a) * rad);
        into.nrm.push(Math.sin(a), 0, Math.cos(a));
        const w = Math.min(1, Math.max(0, (y - 0.1) / 0.08));
        into.joints.push(bone('calf_' + side), bone('foot_' + side), 0, 0);
        into.weights.push(w, 1 - w, 0, 0);
        into.tint.push(up.r, up.g, up.b);
      }
      for (let r = 0; r < rows2; r++) for (let k = 0; k < n; k++) {
        const a = b0 + r * (n + 1) + k, b = a + n + 1;
        into.idx.push(a, b, a + 1, a + 1, b, b + 1);
      }
    }
  }
}

/** a soft cloth shell on the head: a beanie or a flat cap */
function headwear(into: Piece, L: Look, sex: Sex, bone: (n: string) => number) {
  const h = rest(sex).Head;
  const hp = new THREE.Vector3().setFromMatrixPosition(h);
  const cy = hp.y + 0.095, cz = hp.z + 0.02; // the middle of the skull
  const segs = 32, rows = 20;
  const add = (color: string, rx: number, ry: number, rz: number, cyy: number, keep: (u: number, v: number, x: number, y: number, z: number) => boolean, push = 0) => {
    const c = new THREE.Color(color);
    const base = into.pos.length / 3;
    const id = new Int32Array((rows + 1) * (segs + 1)).fill(-1);
    for (let r = 0; r <= rows; r++) for (let s = 0; s <= segs; s++) {
      const v = r / rows, u = s / segs;
      const th = v * Math.PI, ph = u * Math.PI * 2;
      const nx = Math.sin(th) * Math.sin(ph), ny = Math.cos(th), nz = Math.sin(th) * Math.cos(ph);
      let x = nx * rx, y = cyy + ny * ry, z = cz + nz * rz;
      if (!keep(u, v, x, y - cyy, z - cz)) continue;
      if (push) z += push * Math.max(0, nz); // a little room in front of the forehead
      id[r * (segs + 1) + s] = into.pos.length / 3 - base;
      into.pos.push(x, y, z);
      const l = Math.hypot(nx / rx, ny / ry, nz / rz);
      into.nrm.push(nx / rx / l, ny / ry / l, nz / rz / l);
      into.joints.push(bone('Head'), 0, 0, 0);
      into.weights.push(1, 0, 0, 0);
      into.tint.push(c.r, c.g, c.b);
    }
    for (let r = 0; r < rows; r++) for (let s = 0; s < segs; s++) {
      const a = id[r * (segs + 1) + s], b = id[(r + 1) * (segs + 1) + s], c2 = id[r * (segs + 1) + s + 1], d = id[(r + 1) * (segs + 1) + s + 1];
      if (a >= 0 && b >= 0 && c2 >= 0) into.idx.push(base + a, base + b, base + c2);
      if (c2 >= 0 && b >= 0 && d >= 0) into.idx.push(base + c2, base + b, base + d);
    }
  };
  if (L.cap?.kind === 'beanie') {
    add(L.cap.color, 0.1, 0.105, 0.116, cy, (_u, _v, _x, y, z) => y > 0.012 - 0.25 * z);
    add(L.cap.color, 0.104, 0.03, 0.12, cy + 0.02, (_u, v) => v > 0.5 && v < 0.95); // the rolled rim
  } else if (L.cap?.kind === 'flatcap') {
    add(L.cap.color, 0.106, 0.075, 0.122, cy + 0.03, (_u, _v, _x, y) => y > -0.005);
    add(L.cap.color, 0.075, 0.012, 0.06, cy + 0.03, (_u, _v, _x, _y, z) => z > 0.04, 0.03); // the peak
  }
}

/** how far each arm moves in when the shoulders are made narrower */
function shoulderShift(L: Look, sex: Sex) {
  return new THREE.Vector3().setFromMatrixPosition(rest(sex).upperarm_l).x * (1 - L.build.shoulders);
}

/** reshape a superhero into a neighbour: soften the muscles under the clothes, add a belly */
function reshape(L: Look, sex: Sex, body: Raw) {
  const f = FIT[sex], n = body.pos.length / 3;
  // weld the vertices split along the texture seams, so smoothing keeps the mesh closed
  const key = new Map<string, number>(), weld = new Int32Array(n);
  for (let i = 0; i < n; i++) {
    const k = `${Math.round(body.pos[i * 3] * 2000)},${Math.round(body.pos[i * 3 + 1] * 2000)},${Math.round(body.pos[i * 3 + 2] * 2000)}`;
    let w = key.get(k);
    if (w === undefined) key.set(k, (w = i));
    weld[i] = w;
  }
  const nb: Set<number>[] = Array.from({ length: n }, () => new Set());
  for (let t = 0; t < body.idx.length; t += 3) for (let e = 0; e < 3; e++) {
    const a = weld[body.idx[t + e]], b = weld[body.idx[t + (e + 1) % 3]];
    nb[a].add(b);
    nb[b].add(a);
  }
  const P0 = Float32Array.from(body.pos);
  const R = rest(sex), dx = shoulderShift(L, sex);
  const ua = new THREE.Vector3().setFromMatrixPosition(R.upperarm_l);
  const hip = new THREE.Vector3().setFromMatrixPosition(R.thigh_l), ankle = new THREE.Vector3().setFromMatrixPosition(R.foot_l);
  const hipY = f.waist - 0.06;
  const chestZ = new THREE.Vector3().setFromMatrixPosition(R.spine_03).z;
  const footZ = (ankle.z + new THREE.Vector3().setFromMatrixPosition(R.ball_l).z) / 2;
  const amount = new Float32Array(n);
  for (let i = 0; i < n; i++) {
    const x = P0[i * 3], y = P0[i * 3 + 1], c = cover(L, f, x, y, P0[i * 3 + 2]);
    const bare = y < f.neck - 0.02 && Math.abs(x) < f.wrist - 0.01 ? 0.45 : 0; // no muscle lines on bare arms either
    amount[i] = c === 2 ? 1 : c === 1 ? 0.75 : bare;
  }
  let pos = Float32Array.from(P0);
  for (let it = 0; it < 9; it++) {
    const next = Float32Array.from(pos);
    for (let i = 0; i < n; i++) {
      if (weld[i] !== i || !amount[i] || !nb[i].size) continue;
      let sx = 0, sy = 0, sz = 0;
      for (const j of nb[i]) {
        sx += pos[j * 3];
        sy += pos[j * 3 + 1];
        sz += pos[j * 3 + 2];
      }
      const k = nb[i].size, a = amount[i] * 0.5;
      next[i * 3] += (sx / k - pos[i * 3]) * a;
      next[i * 3 + 1] += (sy / k - pos[i * 3 + 1]) * a;
      next[i * 3 + 2] += (sz / k - pos[i * 3 + 2]) * a;
    }
    pos = next;
  }
  for (let i = 0; i < n; i++) {
    const w = weld[i];
    let x = pos[w * 3], y = pos[w * 3 + 1], z = pos[w * 3 + 2];
    const c = cover(L, f, P0[w * 3], P0[w * 3 + 1], P0[w * 3 + 2]);
    // clothes stand a little off the skin, shoes more
    const puff = c === 2 ? 0.01 : c === 1 ? 0.005 : 0;
    x += body.nrm[w * 3] * puff;
    y += body.nrm[w * 3 + 1] * puff;
    z += body.nrm[w * 3 + 2] * puff;
    const ox = P0[w * 3], oy = P0[w * 3 + 1], oz = P0[w * 3 + 2];
    const arm = Math.abs(ox) > f.shoulder && oy > 1.2, side = Math.sign(ox) || 1;
    if (arm) {
      // thinner arms round the bone line, moved in with the narrower shoulders
      const k = Math.abs(ox) > f.wrist ? Math.sqrt(L.build.limbs) : L.build.limbs;
      y = ua.y + (y - ua.y) * k;
      z = ua.z + (z - ua.z) * k;
      x -= side * dx;
    } else {
      if (oy > f.waist) {
        // the chest made smaller as a whole, deep as well as wide, so it keeps its shape
        const k = 1 - (1 - L.build.shoulders) * Math.min(1, (oy - f.waist) / 0.3);
        x *= k;
        if (oy < f.neck) z = chestZ + (z - chestZ) * k;
      }
      if (oy < f.waist - 0.06 && oy > L.shoeTop + 0.03) {
        // thinner legs round the line from hip to ankle, blending in below the crotch
        const t = Math.min(1, Math.max(0, (hipY - oy) / (hipY - ankle.y)));
        const lx = side * (hip.x + (ankle.x - hip.x) * t), lz = hip.z + (ankle.z - hip.z) * t;
        const k = 1 - (1 - L.build.limbs) * Math.min(1, (f.waist - 0.06 - oy) / 0.15);
        x = lx + (x - lx) * k;
        z = lz + (z - lz) * k;
      }
    }
    if (oy < 0.13 && !arm) {
      // the bare foot is tucked inside the shoe
      const k = Math.min(1, Math.max(0, (0.13 - oy) / 0.05));
      x = side * ankle.x + (x - side * ankle.x) * (1 - 0.25 * k);
      y = Math.max(0.012, y + (0.05 - y) * 0.15 * k);
      z = footZ + (z - footZ) * (1 - 0.1 * k);
    }
    const ax = Math.abs(x), torso = !arm;
    if (L.belly && torso && z > 0) {
      const t = Math.max(0, 1 - Math.pow((y - (f.waist + 0.05)) / 0.2, 2)) * Math.max(0, 1 - (ax / 0.19) ** 2);
      z += L.belly * t * 1.6;
    }
    if (L.hips && torso && y > 0.75 && y < f.waist + 0.1) x *= 1 + L.hips * Math.sin(((y - 0.75) / (f.waist + 0.1 - 0.75)) * Math.PI);
    body.pos[i * 3] = x;
    body.pos[i * 3 + 1] = y;
    body.pos[i * 3 + 2] = z;
  }
}

const geoCache = new Map<FriendType, THREE.BufferGeometry>();
function geometryOf(type: FriendType) {
  let g = geoCache.get(type);
  if (g) return g;
  const L = LOOKS[type], sex = L.sex, data = P()[sex];
  const names = data.bones.map((b) => b.name);
  const bone = (n: string) => names.indexOf(n);
  const body = unpack(data.parts.body), eyes = unpack(data.parts.eyes), brows = unpack(data.parts.brows);
  reshape(L, sex, body);

  const pos: number[] = [], nrm: number[] = [], uv: number[] = [], idx: number[] = [], joints: number[] = [], weights: number[] = [], partA: number[] = [], tint: number[] = [];
  const addSkinned = (m: Raw, kind: number, color?: string) => {
    const base = pos.length / 3, c = new THREE.Color(color ?? '#ffffff');
    for (let i = 0; i < m.pos.length / 3; i++) {
      pos.push(m.pos[i * 3], m.pos[i * 3 + 1], m.pos[i * 3 + 2]);
      nrm.push(m.nrm[i * 3], m.nrm[i * 3 + 1], m.nrm[i * 3 + 2]);
      uv.push(m.uv ? m.uv[i * 2] : 0, m.uv ? 1 - m.uv[i * 2 + 1] : 0);
      for (let k = 0; k < 4; k++) {
        joints.push(m.joints![i * 4 + k]);
        weights.push(m.weights![i * 4 + k]);
      }
      partA.push(kind);
      tint.push(c.r, c.g, c.b);
    }
    for (const i of m.idx) idx.push(base + i);
  };
  addSkinned(body, 0);
  addSkinned(eyes, 1);
  addSkinned(brows, 2, L.brow);

  const extra = piece();
  const head = rest(sex).Head, hb = bone('Head');
  if (L.hair) {
    const style = sex === 'woman' && L.hair.style === 'Hair_Buzzed' ? 'Hair_BuzzedFemale' : L.hair.style;
    // under a cap only the hair below its rim shows
    const capped = L.cap ? (_x: number, y: number) => y < new THREE.Vector3().setFromMatrixPosition(head).y + 0.1 : undefined;
    onHead(extra, unpack(P().hair[style]), head, hb, L.hair.color, capped);
  }
  const hp = new THREE.Vector3().setFromMatrixPosition(head);
  if (L.beard) onHead(extra, unpack(P().hair.Hair_Beard), head, hb, L.beard);
  if (L.moustache) onHead(extra, unpack(P().hair.Hair_Beard), head, hb, L.moustache, (x, y, z) => z > hp.z + 0.085 && y > hp.y + 0.03 && y < hp.y + 0.062 && Math.abs(x) < 0.04);
  if (L.skirt) skirt(extra, L, FIT[sex], bone);
  if (L.apron) apron(extra, L, FIT[sex], bone);
  shoes(extra, L, sex, bone);
  headwear(extra, L, sex, bone);
  {
    const base = pos.length / 3;
    for (let i = 0; i < extra.pos.length / 3; i++) {
      pos.push(extra.pos[i * 3], extra.pos[i * 3 + 1], extra.pos[i * 3 + 2]);
      nrm.push(extra.nrm[i * 3], extra.nrm[i * 3 + 1], extra.nrm[i * 3 + 2]);
      uv.push(0, 0);
      partA.push(2);
      tint.push(extra.tint[i * 3], extra.tint[i * 3 + 1], extra.tint[i * 3 + 2]);
    }
    joints.push(...extra.joints);
    weights.push(...extra.weights);
    for (const i of extra.idx) idx.push(base + i);
  }

  g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('normal', new THREE.Float32BufferAttribute(nrm, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  g.setAttribute('skinIndex', new THREE.Uint16BufferAttribute(joints, 4));
  g.setAttribute('skinWeight', new THREE.Float32BufferAttribute(weights, 4));
  g.setAttribute('part', new THREE.Float32BufferAttribute(partA, 1));
  g.setAttribute('tint', new THREE.Float32BufferAttribute(tint, 3));
  g.setIndex(pos.length / 3 > 65535 ? new THREE.Uint32BufferAttribute(idx, 1) : new THREE.Uint16BufferAttribute(idx, 1));
  g.computeBoundingSphere();
  geoCache.set(type, g);
  return g;
}

/** Make the people's meshes ahead of time (unpacking takes a moment). */
export function preparePeople(types: Iterable<FriendType>) {
  for (const t of types) {
    geometryOf(t);
    materialOf(t);
  }
}

// ---------------------------------------------------------------- a person

export interface Person {
  root: THREE.Group;
  marker: THREE.Object3D;
  body: THREE.SkinnedMesh;
  bones: Record<string, THREE.Bone>;
  mixer: THREE.AnimationMixer;
  acts: Partial<Record<Move, THREE.AnimationAction>>;
  look: Look;
  w: { idle: number; talk: number; walk: number; jog: number };
  idleMove: Move; talkMove: Move;
  gest: THREE.AnimationAction | null;
  near: boolean;
  lag: number; // time not yet given to the mixer (far people move less often)
}

function act(p: Person, m: Move) {
  let a = p.acts[m];
  if (!a) {
    a = p.mixer.clipAction(clip(p.look.sex, m));
    a.play();
    a.setEffectiveWeight(0);
    a.time = Math.random() * a.getClip().duration; // nobody moves in step with their neighbour
    p.acts[m] = a;
  }
  return a;
}

// A person facing +x, standing on the origin.
export function makePerson(type: FriendType): Person {
  const L = LOOKS[type];
  const root = new THREE.Group();
  const turn = new THREE.Group();
  turn.rotation.y = Math.PI / 2; // the model faces +z
  turn.scale.setScalar(L.scale);
  root.add(turn);
  const s = skeletonOf(L.sex);
  s.top.updateMatrixWorld(true);
  const dx = shoulderShift(L, L.sex);
  for (const [b, sign] of [['upperarm_l', 1], ['upperarm_r', -1]] as const) {
    const bone = s.by[b], at = new THREE.Vector3().setFromMatrixPosition(bone.matrixWorld);
    at.x -= sign * dx;
    bone.position.copy(at.applyMatrix4(new THREE.Matrix4().copy(bone.parent!.matrixWorld).invert()));
  }
  turn.add(s.top);
  s.top.updateMatrixWorld(true);
  const body = new THREE.SkinnedMesh(geometryOf(type), materialOf(type));
  body.castShadow = true;
  body.frustumCulled = false;
  turn.add(body);
  turn.updateMatrixWorld(true);
  body.bind(new THREE.Skeleton(s.bones));

  const p: Person = {
    root, marker: null!, body, bones: s.by, mixer: new THREE.AnimationMixer(s.top), acts: {}, look: L,
    w: { idle: 1, talk: 0, walk: 0, jog: 0 }, idleMove: L.idle, talkMove: L.talk, gest: null, near: true, lag: 0,
  };
  // things carried: placed once the arms hang down as they do standing
  act(p, p.idleMove).setEffectiveWeight(1);
  p.mixer.update(0);
  s.top.updateMatrixWorld(true);
  carry(p, L, s.by, s.top);

  const marker = new THREE.Mesh(new THREE.OctahedronGeometry(0.13), lambert('#ff7aa2', '#7a1d3a'));
  marker.position.y = 2.2;
  root.add(marker);
  p.marker = marker;
  shadow(root, 0.75, 0.75);
  return p;
}

// Bags, a cane, a bucket and a tray: made in the model's space where the hand is now, then
// handed to the bone so they move with it.
function carry(p: Person, L: Look, by: Record<string, THREE.Bone>, top: THREE.Object3D) {
  const at = (b: string) => new THREE.Vector3().setFromMatrixPosition(by[b].matrixWorld).applyMatrix4(new THREE.Matrix4().copy(top.matrixWorld).invert());
  const hold = (bone: string, make: (g: THREE.Group) => void) => {
    const g = new THREE.Group();
    g.position.copy(at(bone));
    top.add(g);
    make(g);
    g.updateMatrixWorld(true);
    by[bone].attach(g);
  };
  // in the model's space y is up, +z ahead and +x the person's left
  if (L.bag) hold('hand_r', (g) => {
    part(SPHERE, L.bag!, 0, -0.14, 0.01, 0.045, 0.09, 0.12, g);
    part(TORUS, L.bag!, 0, -0.05, 0.01, 0.05, 0.05, 0.05, g, 0, Math.PI / 2, 0);
  });
  if (L.tote) hold('upperarm_l', (g) => {
    part(BOX, L.tote!, 0.06, -0.42, 0, 0.04, 0.28, 0.25, g);
    part(BOX, L.tote!, 0.045, -0.15, 0, 0.012, 0.3, 0.02, g);
  });
  if (L.cane) hold('hand_r', (g) => {
    part(CYL, '#4a3424', 0, -0.42, 0.02, 0.012, 0.84, 0.012, g);
    part(TORUS, '#4a3424', 0, 0.0, 0.05, 0.035, 0.035, 0.04, g, 0, Math.PI / 2, 0);
  });
  if (L.bucket) hold('hand_l', (g) => {
    part(new THREE.CylinderGeometry(1, 0.85, 1, 14, 1, true), '#9aa3ab', 0, -0.24, 0, 0.13, 0.22, 0.13, g);
    part(CYL, '#6f777e', 0, -0.34, 0, 0.11, 0.01, 0.11, g);
    part(TORUS, '#6f777e', 0, -0.1, 0, 0.12, 0.12, 0.05, g, 0, 0, 0);
    part(SPHERE, '#b9cfd9', 0, -0.15, 0.03, 0.035, 0.025, 0.08, g, 0.4, 0, 0);
  });
  if (L.tray) hold('Head', (g) => {
    g.position.y += 0.2;
    part(CYL, '#8a6a48', 0, 0, 0, 0.32, 0.025, 0.32, g);
    for (let i = 0; i < 6; i++) {
      const a = (i / 6) * Math.PI * 2;
      part(TORUS, '#c98a3e', Math.cos(a) * 0.19, 0.035, Math.sin(a) * 0.19, 0.075, 0.075, 0.075, g, Math.PI / 2, 0, 0);
    }
  });
  if (L.earrings) for (const [b, x] of [['Head', 0.075], ['Head', -0.075]] as const) hold(b, (g) => {
    g.position.add(new THREE.Vector3(x, 0.05, 0.0));
    part(SPHERE, '#e3bd4f', 0, 0, 0, 0.008, 0.008, 0.008, g);
  });
}

/** Swap between near and far: far people's moves are worked out less often. */
export function setNear(p: Person, near: boolean) {
  p.near = near;
}

const WALK = 1.05, JOG = 2.7; // metres a second the clips move at, played at speed 1

/** Stand, talk, walk or run at `speed` m/s; `talk` picks the talking idle. */
export function drive(p: Person, dt: number, speed: number, talk: boolean) {
  const target = { idle: 0, talk: 0, walk: 0, jog: 0 };
  if (speed < 0.15) target[talk ? 'talk' : 'idle'] = 1;
  else if (speed < 2.1) target.walk = 1;
  else target.jog = 1;
  const k = Math.min(1, dt * 6);
  for (const key of ['idle', 'talk', 'walk', 'jog'] as const) p.w[key] += (target[key] - p.w[key]) * k;
  let g = 0;
  if (p.gest) {
    const a = p.gest, d = a.getClip().duration, t = a.time;
    g = Math.min(1, t / 0.25, (d - t) / 0.3);
    if (!a.isRunning() || t >= d - 0.01) {
      a.stop();
      p.gest = null;
      g = 0;
    }
  }
  const set = (m: Move, w: number, scale = 1) => {
    if (w < 0.01 && !p.acts[m]) return;
    const a = act(p, m);
    a.setEffectiveWeight(w * (1 - g));
    a.timeScale = scale;
  };
  set(p.idleMove, p.w.idle);
  if (p.talkMove !== p.idleMove) set(p.talkMove, p.w.talk);
  set(p.look.walk, p.w.walk, Math.max(0.6, Math.min(1.6, speed / WALK)));
  set('Jog_Fwd_Loop', p.w.jog, Math.max(0.7, Math.min(1.5, speed / JOG)));
  if (p.gest) p.gest.setEffectiveWeight(g);
  p.lag += dt;
  // close by every frame, far off a few times a second
  if (p.near || p.lag > 0.12) {
    p.mixer.update(p.lag);
    p.lag = 0;
  }
}

/** Play a one-off move over the current one: bending down, a nod, a wave. */
export function gesture(p: Person, m: Move) {
  if (p.gest) return;
  const a = p.mixer.clipAction(clip(p.look.sex, m));
  a.reset();
  a.setLoop(THREE.LoopOnce, 1);
  a.clampWhenFinished = false;
  a.setEffectiveWeight(0);
  a.play();
  p.gest = a;
}
