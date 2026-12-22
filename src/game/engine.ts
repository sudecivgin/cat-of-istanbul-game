import { LevelDef, MissionKey, POINTS, CATS, CatSkin } from './levels';
import { mulberry, screenToWorldDir } from './iso';
import { STORIES, StoryDef, Line, Question, QUESTIONS } from './story';
import { furnitureOf, lightState, Light, HALF } from './furniture';
import {
  World, Spot, buildWorld, free, free as freeAt, pointAt, findPlace, nearestSpot, findPath, latLonToWorld, reachable,
  heightAt, blocked,
} from './world';
import { topAt, roofsOf, climbsNear } from './roofs';

// dx/dy are a screen direction for the 2D view, or a world direction (x east, y south) when world is set.
export interface Input { dx: number; dy: number; sprint: boolean; world?: boolean; jump?: boolean; meow?: boolean }

// Things a cat can jump onto: crates, low garden walls, benches. A box in the street plane
// (centre, unit direction along its length, half length, half width) and the height of its top.
export interface Perch { x: number; y: number; ax: number; ay: number; hl: number; hw: number; h: number; kind: 'crates' | 'stack' | 'wall' | 'bench' | 'bin' | 'car' }

export type FriendType = 'teyze' | 'abla' | 'simitci' | 'balikci' | 'amca';
const LINES: Record<FriendType, string[]> = {
  teyze: ['Pisi pisi, gel kuzum!', 'Aman ne tatlı şey bu!'],
  simitci: ['Al bakalım, simit kırıntısı!', 'Taze simit kokusu geldi mi?'],
  balikci: ['Bugün hamsi bol, ye ye!', 'Sana da bir istavrit!'],
  amca: ['Bizim mahallenin kedisi bu!', 'Gel bakalım aslan parçası.'],
  abla: ['Ay çok tatlısın! Bir fotoğraf çekebilir miyim?', 'Gel bakalım, mama var çantamda.'],
};

export interface Cat {
  x: number; y: number; face: 1 | -1; heading: number; phase: number; moving: boolean; inv: number;
  lives: number; maxLives: number; stamina: number; sprinting: boolean; speed: number; skin: CatSkin;
  z: number; vz: number; grounded: boolean; idle: number; meow: number; // height, jump, seconds standing still, meow cooldown
  climb: number; // the drainpipe or vine it is going up, -1 when not climbing
  mantle: { t: number; x0: number; y0: number; z0: number; x1: number; y1: number; z1: number } | null; // pulling itself up onto a ledge
  peak: number; // highest point of the current fall
  tips: number; // climbing hints already shown, as bits
  carry: number; // the basket whose errand the cat holds in its mouth, -1 for none
}
export interface Fish { x: number; y: number; got: boolean; bob: number; story?: boolean; hidden?: boolean; z?: number }
export interface Friend { x: number; y: number; type: FriendType; prog: number; done: boolean; face: 1 | -1 }
export interface Landmark { label: string; x: number; y: number; tx: number; ty: number; found: boolean }
export interface Kitten { z?: number; x: number; y: number; state: 'hidden' | 'wait' | 'follow' | 'home'; skin: CatSkin; phase: number; face: 1 | -1; story?: boolean }
export interface Dog {
  x: number; y: number; road: number; s: number; dir: number; st: 'patrol' | 'sleep' | 'chase' | 'return';
  path: number[] | null; repath: number; chaseT: number; cool: number; face: 1 | -1; phase: number; stuck: number;
}
// lane: sideways offset from the road's centre line, along (-hy, hx) of the car's heading
export interface Car { road: number; s: number; dir: number; speed: number; color: string; x: number; y: number; hx: number; hy: number; lane: number }
// Townspeople out on the streets. Some feed a cat, some shoo it away, children run after it.
export type Mood = 'feeder' | 'shoo' | 'fan' | 'plain';
export interface Walker {
  x: number; y: number; type: FriendType; mood: Mood;
  road: number; s: number; dir: number; side: number; speed: number;
  phase: number; heading: number; moving: boolean;
  st: 'walk' | 'watch' | 'feed' | 'chase' | 'shoo' | 'back';
  t: number; done: boolean; cool: number;
}
export interface Treat { x: number; y: number; got: boolean }
// A basket let down from a window on a rope: the neighbour asks for something from the shops.
export type Errand = 'ekmek' | 'gazete' | 'simit';
export interface Basket {
  x: number; y: number; nx: number; ny: number; // under the window, out from the wall
  sill: number; // the window sill above the street
  who: FriendType; want: Errand;
  item: { x: number; y: number }; // where the thing to fetch lies
  st: 'wait' | 'asked' | 'carried' | 'done'; t: number;
}
export interface Say { x: number; y: number; text: string; t: number }
export interface Floater { x: number; y: number; text: string; t: number; color: string }

export interface StoryNpc { name: string; type: FriendType; x: number; y: number }
export type StoryEvent = { kind: 'say'; lines: Line[] } | { kind: 'card'; id: string } | { kind: 'quiz'; questions: Question[] };
export interface StoryRun {
  def: StoryDef;
  i: number; // current step
  t: number; // seconds spent on it
  done: boolean;
  targets: { x: number; y: number }[]; // one per step
  npcs: StoryNpc[];
  ribbon: { x: number; y: number; got: boolean } | null;
  side: { x: number; y: number; card: string; found: boolean }[];
  cards: string[]; // postcards found this run
  queue: StoryEvent[]; // things the screen has to show, in order; the game waits meanwhile
  hintUntil: number;
  quiz: number; // right answers
}

export interface Game {
  level: LevelDef; world: World; rank: number;
  t: number; over: null | 'win' | 'lose';
  cat: Cat; fish: Fish[]; friends: Friend[]; landmarks: Landmark[]; kittens: Kitten[];
  nest: { x: number; y: number } | null; dogs: Dog[]; cars: Car[]; perches: Perch[];
  perchCells: Map<number, Perch[]>; lights: Map<number, Light[]>; // perches by 8 m cell, traffic lights by road
  free: boolean; // the chapter is over and the cat just wanders
  score: number; hits: number; counts: Record<MissionKey, number>; need: Record<MissionKey, number>;
  floaters: Floater[]; toast: { text: string; t: number } | null; shake: number; hud: number; events: string[];
  story: StoryRun | null;
  walkers: Walker[]; treats: Treat[]; says: Say[]; baskets: Basket[];
}

const worlds = new Map<string, World>();
export function getWorld(level: LevelDef) {
  let w = worlds.get(level.id);
  if (!w) {
    w = buildWorld(level.load());
    worlds.set(level.id, w);
  }
  return w;
}

const d2 = (ax: number, ay: number, bx: number, by: number) => Math.hypot(ax - bx, ay - by);

export function createGame(level: LevelDef, rank: number, skinId: string): Game {
  const world = getWorld(level);
  const rnd = mulberry(level.seed * 977 + Math.floor(Math.random() * 1000));
  const startAt = findPlace(world, level.start) ?? [world.w / 2, world.h / 2];
  // start on the town's main street network, not on a pier or a courtyard cut off from it
  let start = nearestSpot(world, startAt[0], startAt[1]);
  let reach = reachable(world, start.x, start.y);
  const inReach = (r: Uint8Array, s: Spot) => r[Math.floor(s.y) * world.gw + Math.floor(s.x)] === 1;
  const tried = [reach];
  for (let k = 0; k < 6 && world.spots.filter((s) => inReach(reach, s)).length < world.spots.length * 0.5; k++) {
    const next = nearestSpot(world, startAt[0], startAt[1], (s) => tried.every((r) => !inReach(r, s)));
    reach = reachable(world, next.x, next.y);
    tried.push(reach);
    start = next;
  }
  const canReach = (s: Spot) => reach[Math.floor(s.y) * world.gw + Math.floor(s.x)] === 1;

  const sd = STORIES[level.id];
  const placeSpot = (name: string) => {
    if (name === 'start') return start;
    const at = findPlace(world, name);
    return at ? nearestSpot(world, at[0], at[1], canReach) : null;
  };
  // reachable street spots between lo and hi metres from a point, in random order
  const around = (x: number, y: number, lo: number, hi: number) => {
    const out = world.spots.filter((s) => canReach(s) && d2(s.x, s.y, x, y) > lo && d2(s.x, s.y, x, y) < hi);
    for (let i = out.length - 1; i > 0; i--) {
      const j = Math.floor(rnd() * (i + 1));
      [out[i], out[j]] = [out[j], out[i]];
    }
    return out;
  };

  const landmarks: Landmark[] = [];
  for (const l of sd ? [] : level.landmarks) {
    const at = l.lat != null && l.lon != null ? latLonToWorld(world, l.lat, l.lon) : findPlace(world, l.match ?? l.label);
    if (!at) continue; // the place is not in the map data: leave it out rather than guess
    const sp = nearestSpot(world, at[0], at[1], canReach);
    landmarks.push({ label: l.label, x: at[0], y: at[1], tx: sp.x, ty: sp.y, found: false });
  }

  // Items go along the streets around the start and the places to discover.
  const storyPlaces = sd ? sd.steps.map((st) => placeSpot(st.place) ?? start) : [];
  const centres = [[start.x, start.y], ...landmarks.map((l) => [l.tx, l.ty]), ...storyPlaces.map((p) => [p.x, p.y])];
  const pool = world.spots.filter((s) => canReach(s) &&
    d2(s.x, s.y, start.x, start.y) > 14 && centres.some(([cx, cy]) => d2(s.x, s.y, cx, cy) < 150));
  for (let i = pool.length - 1; i > 0; i--) {
    const j = Math.floor(rnd() * (i + 1));
    [pool[i], pool[j]] = [pool[j], pool[i]];
  }
  const taken: Spot[] = [];
  const take = (ok: (s: Spot) => boolean = () => true, gap = 18): Spot => {
    const s = pool.find((p) => ok(p) && taken.every((q) => d2(p.x, p.y, q.x, q.y) > gap)) ??
      pool.find((p) => !taken.includes(p)) ?? start;
    taken.push(s);
    return s;
  };
  const near = (lo: number, hi: number) => (s: Spot) => {
    const d = d2(s.x, s.y, start.x, start.y);
    return d > lo && d < hi;
  };

  const types: FriendType[] = ['abla', 'teyze', 'simitci', 'balikci', 'amca', 'abla'];
  const friends: Friend[] = Array.from({ length: level.friend }, (_, i) => {
    const s = take(i === 0 ? near(20, 70) : undefined, 30);
    return { x: s.x, y: s.y, type: types[Math.floor(rnd() * types.length)], prog: 0, done: false, face: rnd() < 0.5 ? 1 : -1 };
  });
  const fish: Fish[] = Array.from({ length: level.fish }, (_, i) => {
    const s = take(i < 2 ? near(12, 60) : undefined);
    return { x: s.x, y: s.y, got: false, bob: rnd() * 6 };
  });
  const nestSpot = level.kitten ? take(near(18, 45), 10) : null;
  const kittenSkins = CATS.filter((c) => c.id !== skinId);
  const kittens: Kitten[] = Array.from({ length: level.kitten }, () => {
    const s = take(near(50, 400), 30);
    return { x: s.x, y: s.y, state: 'wait', skin: kittenSkins[Math.floor(rnd() * kittenSkins.length)], phase: rnd() * 6, face: 1 };
  });
  const dogs: Dog[] = Array.from({ length: level.dogs + level.sleepers }, (_, i) => {
    const s = take(near(55, 600), 40);
    const sleep = i >= level.dogs;
    return {
      x: s.x, y: s.y, road: s.road, s: s.s, dir: rnd() < 0.5 ? 1 : -1, st: sleep ? 'sleep' : 'patrol',
      path: null, repath: 0, chaseT: 0, cool: 0, face: 1, phase: 0, stuck: 0,
    };
  });

  // traffic: both ways on the main roads, one way along the side streets, next to the parked cars
  const carColors = ['#f2c14e', '#e8eef2', '#d64545', '#3d6fb6', '#8fc3cf', '#e8eef2', '#7bb661', '#e0533d', '#c46a8a'];
  const carRnd = mulberry(level.seed * 13 + 5); // its own stream, so the rest of the level stays as it was
  const pick = <T extends { r: { len: number } }>(list: T[]) => {
    let total = 0;
    for (const o of list) total += o.r.len;
    let k = carRnd() * total;
    for (const o of list) if ((k -= o.r.len) <= 0) return o;
    return list[list.length - 1];
  };
  const mains = world.roads.map((r, i) => ({ r, i })).filter((o) => o.r.cls === 'main' && o.r.len > 60);
  const sides = furnitureOf(world).parkSide;
  const streets = world.roads.map((r, i) => ({ r, i })).filter((o) => o.r.cls === 'street' && o.r.len > 70);
  const mainLen = mains.reduce((a, o) => a + o.r.len, 0), streetLen = streets.reduce((a, o) => a + o.r.len, 0);
  const color = (i: number) => (i % 4 === 0 ? '#f2c14e' : carColors[Math.floor(carRnd() * carColors.length)]);
  const cars: Car[] = [];
  const nMain = mains.length ? Math.max(level.cars, Math.min(50, Math.round(mainLen / 60))) : 0;
  for (let i = 0; i < nMain; i++) {
    const o = pick(mains);
    cars.push({ road: o.i, s: carRnd() * o.r.len, dir: carRnd() < 0.5 ? 1 : -1, speed: 7 + carRnd() * 4, color: color(i), x: 0, y: 0, hx: 1, hy: 0, lane: 2.4 });
  }
  const nStreet = streets.length ? Math.min(30, Math.round(streetLen / 300)) : 0;
  for (let i = 0; i < nStreet; i++) {
    const o = pick(streets);
    // one way, in the drawing direction, clear of the parked cars' side
    cars.push({ road: o.i, s: carRnd() * o.r.len, dir: 1, speed: 4 + carRnd() * 2.5, color: color(i + 1), x: 0, y: 0, hx: 1, hy: 0, lane: -(sides.get(o.i) ?? 0) * 0.9 });
  }

  // perches stand at the edge of the street, against a wall, lined up with the road
  const perches: Perch[] = [];
  const furn = furnitureOf(world);
  for (const b of furn.bins) perches.push({ x: b.x, y: b.y, ax: b.ax, ay: b.ay, hl: 0.62, hw: 0.55, h: 1.12, kind: 'bin' });
  for (const c of furn.parked) {
    // bonnet, roof and boot of a parked car
    for (const [o, hl, hw, h] of [[1.4, 0.55, 0.8, 0.98], [-0.4, 0.8, 0.62, 1.38], [-1.62, 0.3, 0.8, 1.04]]) {
      perches.push({ x: c.x + c.ax * o, y: c.y + c.ay * o, ax: c.ax, ay: c.ay, hl, hw, h, kind: 'car' });
    }
  }
  const fixed = perches.length;
  const kinds: Perch['kind'][] = ['crates', 'wall', 'bench', 'crates', 'wall'];
  let placed = 0;
  for (const s of [...pool].sort(() => rnd() - 0.5)) {
    if (perches.length - fixed >= 26) break;
    if (d2(s.x, s.y, start.x, start.y) < 6) continue;
    if (perches.some((p, i) => d2(p.x, p.y, s.x, s.y) < (i < fixed ? 6 : 14))) continue;
    const road = world.roads[s.road];
    if (road.cls === 'main') continue;
    const [, , tx, ty] = pointAt(road, s.s);
    const side = rnd() < 0.5 ? 1 : -1;
    const nx = -ty * side, ny = tx * side;
    let edge = 0;
    for (let d = 0.6; d < 6; d += 0.3) {
      if (!free(world, s.x + nx * d, s.y + ny * d, 0.5)) break;
      edge = d;
    }
    if (edge < 1.6) continue;
    const kind = kinds[placed++ % kinds.length];
    const dims = ({ crates: [0.45, 0.4, 0.55], stack: [0.36, 0.36, 1.1], wall: [1.3, 0.2, 0.85], bench: [0.8, 0.24, 0.46] } as Record<string, number[]>)[kind];
    const off = edge - dims[1] - 0.15;
    const p: Perch = { x: s.x + nx * off, y: s.y + ny * off, ax: tx, ay: ty, hl: dims[0], hw: dims[1], h: dims[2], kind };
    perches.push(p);
    if (kind === 'crates') {
      // a taller stack next to it, reached from the low crates; a fish waits on top
      const q: Perch = { ...p, x: p.x + tx * 0.82, y: p.y + ty * 0.82, hl: 0.36, hw: 0.36, h: 1.1, kind: 'stack' };
      perches.push(q);
      if (perches.filter((o) => o.kind === 'stack').length <= 5) fish.push({ x: q.x, y: q.y, got: false, bob: rnd() * 6, z: q.h });
    }
  }

  // fish up on the roofs, a few steps in from the drainpipes near the places to go
  {
    const roofs = roofsOf(world);
    const ups = roofs.climbs.filter((cl) => centres.some(([cx, cy]) => d2(cl.x, cl.y, cx, cy) < 120) && d2(cl.x, cl.y, start.x, start.y) > 10);
    const got: { x: number; y: number }[] = [];
    for (const cl of ups.sort((a, b) => d2(a.x, a.y, start.x, start.y) - d2(b.x, b.y, start.x, start.y))) {
      if (got.length >= 6) break;
      const x = cl.x - cl.nx * 3, y = cl.y - cl.ny * 3;
      const t = topRel(world, x, y);
      if (!Number.isFinite(t) || got.some((q) => d2(q.x, q.y, x, y) < 40)) continue;
      got.push({ x, y });
      fish.push({ x, y, got: false, bob: (x * 7.3) % 6, z: t });
    }
  }

  let story: StoryRun | null = null;
  let nest = nestSpot ? { x: nestSpot.x, y: nestSpot.y } : null;
  if (sd) {
    const npcs: StoryNpc[] = [];
    const targets: { x: number; y: number }[] = [];
    let ribbon: StoryRun['ribbon'] = null;
    sd.steps.forEach((st, i) => {
      const p = storyPlaces[i];
      let t = { x: p.x, y: p.y };
      if (st.npc) {
        let n = npcs.find((q) => q.name === st.npc!.name);
        if (!n) {
          const s = (st.place === 'start' ? around(p.x, p.y, 4, 16)[0] : around(p.x, p.y, 0, 6)[0]) ?? p;
          n = { ...st.npc, x: s.x, y: s.y };
          npcs.push(n);
        }
        t = { x: n.x, y: n.y };
        if (st.kind === 'deliver') nest = { x: n.x + 2.4, y: n.y + 0.6 };
      } else if (st.kind === 'pickup') {
        const s = around(p.x, p.y, 2, 10)[0] ?? p;
        ribbon = { x: s.x, y: s.y, got: false };
        t = { x: s.x, y: s.y };
      } else if (st.kind === 'collect') {
        const spots = around(p.x, p.y, 8, 40);
        const chosen: Spot[] = [];
        for (const s of spots) {
          if (chosen.length >= (st.count ?? 3)) break;
          if (chosen.every((q) => d2(q.x, q.y, s.x, s.y) > 7)) chosen.push(s);
        }
        for (const s of chosen) fish.push({ x: s.x, y: s.y, got: false, bob: rnd() * 6, story: true, hidden: true });
      } else if (st.kind === 'kitten') {
        const s = around(p.x, p.y, 18, 45)[0] ?? p;
        kittens.push({ x: s.x, y: s.y, state: 'hidden', skin: CATS[0], phase: 0, face: 1, story: true });
        t = { x: s.x, y: s.y };
      }
      if (st.dog) {
        const s = around(p.x, p.y, 6, 12)[0];
        if (s) {
          dogs.push({
            x: s.x, y: s.y, road: s.road, s: s.s, dir: 1, st: 'sleep',
            path: null, repath: 0, chaseT: 0, cool: 0, face: 1, phase: 0, stuck: 0,
          });
        }
      }
      targets.push(t);
    });
    const side = sd.side.flatMap((x) => {
      const s = placeSpot(x.place);
      return s ? [{ x: s.x, y: s.y, card: x.card, found: false }] : [];
    });
    story = { def: sd, i: 0, t: 0, done: false, targets, npcs, ribbon, side, cards: [], queue: [], hintUntil: 0, quiz: 0 };
  }

  const maxLives = 3 + (rank >= 3 ? 1 : 0);
  const skin = CATS.find((c) => c.id === skinId) ?? CATS[0];
  return {
    level, world, rank, t: 0, over: null,
    cat: { x: start.x, y: start.y, face: 1, heading: 0, phase: 0, moving: false, inv: 0, lives: maxLives, maxLives, stamina: 1, sprinting: false, speed: 0, skin, z: 0, vz: 0, grounded: true, idle: 0, meow: 0, climb: -1, mantle: null, peak: 0, tips: 0, carry: -1 },
    fish, friends, landmarks, kittens, nest, dogs, cars, perches, story, free: false,
    perchCells: cellsOf(perches), lights: lightsByRoad(furn.lights),
    score: 0, hits: 0,
    counts: { fish: 0, friend: 0, landmark: 0, kitten: 0 },
    need: { fish: level.fish, friend: level.friend, landmark: landmarks.length, kitten: level.kitten },
    floaters: [], toast: { text: `${level.name}'a hoş geldin!`, t: 2.5 }, shake: 0, hud: 1, events: [],
    walkers: placeWalkers(world, level.seed, centres, canReach), treats: [], says: [],
    baskets: placeBaskets(world, level.seed, start, centres, canReach),
  };
}

// the cat's own test: a wall stops it only where its top is above the cat's paws
function catFree(w: World, x: number, y: number, r: number, z: number) {
  for (const [ox, oy] of CORNERS) if (topRel(w, x + ox * r, y + oy * r) > z + STEP) return false;
  return true;
}
const CORNERS = [[0, 0], [-1, -1], [1, -1], [-1, 1], [1, 1]];
const STEP = 0.5; // what the cat steps up onto without jumping
// height of the top standing at (x, y) above the street there: Infinity for a wall it cannot
// get onto, -Infinity for open ground
export function topRel(w: World, x: number, y: number) {
  const t = topAt(w, x, y);
  return t === Infinity || t === -Infinity ? t : t - heightAt(w, x, y) - 0.19;
}

function step(w: World, e: { x: number; y: number }, dx: number, dy: number, r: number, z?: number) {
  const free = z === undefined ? freeAt : (w2: World, x: number, y: number, rr: number) => catFree(w2, x, y, rr, z);
  if (free(w, e.x + dx, e.y + dy, r)) {
    e.x += dx;
    e.y += dy;
    return true;
  }
  for (const a of [0.55, -0.55, 1.1, -1.1]) {
    const c = Math.cos(a), s = Math.sin(a);
    const nx = (dx * c - dy * s) * 0.85, ny = (dx * s + dy * c) * 0.85;
    if (free(w, e.x + nx, e.y + ny, r)) {
      e.x += nx;
      e.y += ny;
      return true;
    }
  }
  return false;
}

function move(w: World, e: { x: number; y: number }, vx: number, vy: number, dt: number, r: number, z?: number) {
  const dist = Math.hypot(vx, vy) * dt;
  const n = Math.max(1, Math.ceil(dist / 0.3));
  let moved = false;
  for (let i = 0; i < n; i++) moved = step(w, e, (vx * dt) / n, (vy * dt) / n, r, z) || moved;
  return moved;
}

function toast(g: Game, text: string, t = 2.2) {
  g.toast = { text, t };
}

function gain(g: Game, x: number, y: number, pts: number, color = '#f4a63a') {
  g.score += pts;
  g.floaters.push({ x, y, text: `+${pts}`, t: 0, color });
  g.hud++;
}

function hurt(g: Game, why: string, fx: number, fy: number) {
  const c = g.cat;
  if (c.inv > 0 || g.over) return;
  if (!g.free) c.lives--;
  g.hits++;
  c.inv = 2;
  g.shake = 0.45;
  const l = Math.hypot(c.x - fx, c.y - fy) || 1;
  if (c.climb < 0 && !c.mantle) move(g.world, c, ((c.x - fx) / l) * 30, ((c.y - fy) / l) * 30, 0.1, 0.5, c.z);
  toast(g, why);
  g.events.push('hurt');
  g.hud++;
  if (c.lives <= 0) {
    g.over = 'lose';
    g.events.push('lose');
  }
}

export function update(g: Game, dt: number, input: Input) {
  if (g.over) return;
  const { world: w, cat: c } = g;
  g.t += dt;
  g.shake = Math.max(0, g.shake - dt);
  c.inv = Math.max(0, c.inv - dt);
  if (g.toast && (g.toast.t -= dt) <= 0) g.toast = null;

  // ---- cat
  const mag = Math.min(1, Math.hypot(input.dx, input.dy));
  c.sprinting = input.sprint && c.stamina > 0.05 && mag > 0.2;
  c.stamina = c.sprinting ? Math.max(0, c.stamina - dt * 0.35) : Math.min(1, c.stamina + dt * 0.18);
  c.speed = mag > 0.12 ? (c.sprinting ? 10 : 6) * (1 + 0.03 * g.rank) * mag : 0;
  c.moving = c.speed > 0;
  let wx = 0, wy = 0;
  if (c.moving) {
    if (input.world) {
      const l = Math.hypot(input.dx, input.dy) || 1;
      wx = input.dx / l;
      wy = input.dy / l;
    } else [wx, wy] = screenToWorldDir(input.dx, input.dy);
  }
  c.meow = Math.max(0, c.meow - dt);

  if (c.climb >= 0) climbing(g, input, wx, wy, dt);
  else if (c.mantle) {
    // pull up first, then step in over the edge
    const m = c.mantle;
    m.t = Math.min(1, m.t + dt / 0.34);
    const up = Math.min(1, m.t * 1.6), over = Math.max(0, (m.t - 0.35) / 0.65);
    const e = (k: number) => k * k * (3 - 2 * k);
    c.z = m.z0 + (m.z1 - m.z0) * e(up);
    c.x = m.x0 + (m.x1 - m.x0) * e(over);
    c.y = m.y0 + (m.y1 - m.y0) * e(over);
    c.phase += dt * 10;
    if (m.t >= 1) {
      c.mantle = null;
      c.grounded = true;
      c.vz = 0;
      c.peak = c.z;
      onRoof(g);
    }
  } else {
    if (c.moving) {
      const ox = c.x, oy = c.y;
      move(w, c, wx * c.speed * (c.grounded ? 1 : 1.1), wy * c.speed * (c.grounded ? 1 : 1.1), dt, input.world ? 0.4 : 0.55, c.z);
      // a perch taller than the cat's paws is a wall; slide along it if possible
      if (perchAt(near(g, c.x, c.y), c.x, c.y, c.z + 0.15, 0.25)) {
        const nx = c.x, ny = c.y;
        c.x = nx; c.y = oy;
        if (perchAt(near(g, c.x, c.y), c.x, c.y, c.z + 0.15, 0.25)) {
          c.x = ox; c.y = ny;
          if (perchAt(near(g, c.x, c.y), c.x, c.y, c.z + 0.15, 0.25)) { c.x = ox; c.y = oy; }
        }
      }
      if (Math.abs(input.dx) > 0.12) c.face = input.dx > 0 ? 1 : -1;
      // turn smoothly toward the walking direction
      const want = Math.atan2(wy, wx);
      let dh = want - c.heading;
      dh = Math.atan2(Math.sin(dh), Math.cos(dh));
      c.heading += dh * Math.min(1, dt * 12);
      c.phase += dt * c.speed * 1.7;
      grab(g, wx, wy);
    }

    // ---- jumping: up to about 1.3 m, landing on whatever top is under the paws
    if (input.jump && c.grounded && c.climb < 0 && !c.mantle) {
      c.vz = 7.6;
      c.grounded = false;
      c.peak = c.z;
      g.events.push('jump');
    }
    if (c.climb < 0 && !c.mantle) {
      const floor = floorUnder(g, c.x, c.y, c.z);
      if (!c.grounded) {
        c.vz -= 22 * dt;
        c.z += c.vz * dt;
        c.peak = Math.max(c.peak, c.z);
        if (c.z <= floor && c.vz <= 0) {
          c.z = floor;
          c.vz = 0;
          c.grounded = true;
          if (c.peak - floor > 3.5 && !g.toast) toast(g, 'Dört ayak üstüne düştün, tam bir kedi gibi!', 1.4);
          else if (floor > 0.9 && floor < 2 && !g.toast) toast(g, 'Yukarıdasın, köpekler yetişemez.', 1.6);
          c.peak = floor;
        }
      } else if (floor > c.z) c.z = floor; // up a step or a roof's slope
      else if (floor >= c.z - 0.25) c.z = floor; // down a roof's slope
      else {
        // walked off the edge
        c.grounded = false;
        c.vz = 0;
        c.peak = c.z;
      }
    }
  }
  c.idle = c.moving || !c.grounded ? 0 : c.idle + dt;

  // ---- meow: the neighbours come over, sleeping dogs may hear it
  if (input.meow && c.meow <= 0) {
    c.meow = 1.6;
    c.idle = 0;
    g.events.push('meow');
    g.floaters.push({ x: c.x, y: c.y, text: 'Miyav!', t: 0, color: '#ffffff' });
    for (const f of g.friends) if (!f.done && d2(f.x, f.y, c.x, c.y) < 9) f.prog = Math.max(f.prog, 0.6);
    for (const d of g.dogs) {
      if (d.st === 'sleep' && d2(d.x, d.y, c.x, c.y) < 7) {
        d.st = 'chase';
        d.chaseT = 0;
        toast(g, 'Miyavlaman köpeği uyandırdı!');
        g.events.push('bark');
      }
    }
    for (const k of g.kittens) if (k.state === 'wait' && d2(k.x, k.y, c.x, c.y) < 8) { k.x += (c.x - k.x) * 0.5; k.y += (c.y - k.y) * 0.5; }
  }

  // ---- fish
  for (const f of g.fish) {
    if (!f.got && !f.hidden && d2(f.x, f.y, c.x, c.y) < 1.9 && Math.abs((f.z ?? 0) - c.z) < 0.7) {
      f.got = true;
      if (f.z) {
        gain(g, f.x, f.y, POINTS.fish * (f.z > 2.5 ? 3 : 2));
        toast(g, f.z > 2.5 ? 'Çatıdaki balığı kaptın!' : 'Yüksekteki balığı kaptın!', 1.8);
        g.events.push('fish');
        continue;
      }
      if (f.story) {
        gain(g, f.x, f.y, POINTS.fish);
        g.events.push('fish');
        continue;
      }
      g.counts.fish++;
      gain(g, f.x, f.y, POINTS.fish);
      g.events.push('fish');
      if (g.counts.fish === g.need.fish) toast(g, 'Bütün balıkları topladın!');
    }
  }

  // ---- neighbours: stay close for a moment to be petted
  for (const f of g.friends) {
    if (f.done) continue;
    if (d2(f.x, f.y, c.x, c.y) < 3.4 && c.z < 1.6) {
      f.prog += dt / 1.3;
      f.face = c.x > f.x ? 1 : -1;
      if (f.prog >= 1) {
        f.done = true;
        g.counts.friend++;
        gain(g, f.x, f.y, POINTS.friend, '#ff7aa2');
        const lines = LINES[f.type];
        toast(g, `"${lines[Math.floor(Math.random() * lines.length)]}"`, 2.6);
        g.events.push('friend');
      }
    } else f.prog = Math.max(0, f.prog - dt);
  }

  // ---- places to discover
  for (const l of g.landmarks) {
    if (!l.found && d2(l.tx, l.ty, c.x, c.y) < 12) {
      l.found = true;
      g.counts.landmark++;
      gain(g, c.x, c.y, POINTS.landmark, '#7fd1ff');
      toast(g, `Keşfettin: ${l.label}`, 2.8);
      g.events.push('landmark');
    }
  }

  // ---- kittens follow in a line and settle in the nest
  let leader: { x: number; y: number } = c;
  for (const k of g.kittens) {
    if (k.state === 'wait') {
      k.phase += dt;
      if (d2(k.x, k.y, c.x, c.y) < 2.2) {
        k.state = 'follow';
        if (!k.story) toast(g, 'Yavru peşine takıldı, onu yuvaya götür!');
        g.events.push('meow');
      }
    } else if (k.state === 'follow') {
      const d = d2(k.x, k.y, leader.x, leader.y);
      if (d > 1.7) {
        const sp = Math.max(c.speed, 4) * Math.min(2, d / 2);
        k.x += ((leader.x - k.x) / d) * sp * dt;
        k.y += ((leader.y - k.y) / d) * sp * dt;
        k.phase += dt * sp * 1.7;
        k.face = leader.x - k.x > 0 ? 1 : -1;
      }
      // up and down after the cat: on the roof under its paws, else on the street
      const t = topRel(w, k.x, k.y);
      const kz = Number.isFinite(t) ? Math.max(0, t) : 0;
      k.z = (k.z ?? 0) + (kz - (k.z ?? 0)) * Math.min(1, dt * 8);
      leader = k;
      if (g.nest && d2(k.x, k.y, g.nest.x, g.nest.y) < 4) {
        k.state = 'home';
        const n = g.counts.kitten++;
        k.x = g.nest.x - 0.8 + n * 0.8;
        k.y = g.nest.y + 0.3;
        gain(g, g.nest.x, g.nest.y, POINTS.kitten, '#ffd36e');
        if (!k.story) toast(g, 'Yavru yuvasına kavuştu!');
        g.events.push('meow');
      }
    }
  }

  updateWalkers(g, dt);
  updateBaskets(g, dt);

  // ---- dogs
  for (const dog of g.dogs) {
    const d = d2(dog.x, dog.y, c.x, c.y);
    dog.cool = Math.max(0, dog.cool - dt);
    const road = w.roads[dog.road];
    if (dog.st === 'sleep') {
      if ((d < 3 && c.z < 0.5) || (c.sprinting && d < 10)) {
        dog.st = 'chase';
        dog.chaseT = 0;
        toast(g, 'Köpek uyandı, kaç!');
        g.events.push('bark');
      }
    } else if (dog.st === 'patrol') {
      dog.s += dog.dir * 2.2 * dt;
      if (dog.s < 0 || dog.s > road.len) dog.dir *= -1;
      const [x, y] = pointAt(road, dog.s);
      if (Math.abs(x - dog.x) > 0.01) dog.face = x > dog.x ? 1 : -1;
      dog.x = x;
      dog.y = y;
      dog.phase += dt * 4;
      if (d < 13 && dog.cool <= 0 && c.inv <= 0 && c.z < 2) {
        dog.st = 'chase';
        dog.chaseT = 0;
        dog.path = null;
        g.events.push('bark');
      }
    } else {
      let tx: number, ty: number, sp: number;
      if (dog.st === 'chase') {
        dog.chaseT += dt;
        if (c.z > 0.9) dog.chaseT += dt * 2; // barks below, soon gives up
        if (d > 24 || dog.chaseT > 9 || c.inv > 0) {
          dog.st = 'return';
          dog.cool = 4;
          dog.path = null;
        }
        tx = c.x;
        ty = c.y;
        sp = 6.4;
      } else {
        [tx, ty] = pointAt(road, dog.s);
        sp = 3.6;
        if (d2(dog.x, dog.y, tx, ty) < 1.5) {
          dog.st = 'patrol';
          dog.stuck = 0;
        }
      }
      dog.repath -= dt;
      if (dog.repath <= 0) {
        dog.path = findPath(w, dog.x, dog.y, tx, ty, dog.st === 'chase' ? 30 : 60);
        dog.repath = dog.st === 'chase' ? 0.35 : 0.8;
      }
      let gx = tx, gy = ty;
      if (dog.path && d2(dog.x, dog.y, tx, ty) > 3) {
        while (dog.path.length > 2 && d2(dog.x, dog.y, dog.path[0], dog.path[1]) < 0.9) dog.path.splice(0, 2);
        if (dog.path.length >= 2) {
          const k = Math.min(dog.path.length - 2, 4);
          gx = dog.path[k];
          gy = dog.path[k + 1];
        }
      }
      const l = d2(dog.x, dog.y, gx, gy) || 1;
      const moved = move(w, dog, ((gx - dog.x) / l) * sp, ((gy - dog.y) / l) * sp, dt, 0.4);
      dog.stuck = moved ? 0 : dog.stuck + dt;
      if (dog.st === 'return' && dog.stuck > 3) {
        dog.x = tx;
        dog.y = ty;
      }
      if (Math.abs(gx - dog.x) > 0.05) dog.face = gx > dog.x ? 1 : -1;
      dog.phase += dt * sp * 1.4;
      if (dog.st === 'chase' && d < 1.4 && c.z < 0.5) {
        hurt(g, 'Köpek yakaladı!', dog.x, dog.y);
        dog.st = 'return';
        dog.cool = 5;
      }
    }
  }

  // ---- traffic on the main roads, driving on the right
  for (const car of g.cars) {
    const r = w.roads[car.road];
    // wait at a red light, and keep a gap to the car in front
    let hold = false;
    let next: Light | null = null, nextAt = 9;
    for (const l of g.lights.get(car.road) ?? []) {
      if (l.dir !== car.dir) continue;
      const ahead = (l.stop - car.s) * car.dir;
      if (ahead > 0 && ahead < nextAt) {
        next = l;
        nextAt = ahead;
      }
    }
    if (next && lightState(next.group, g.t) !== 'g') hold = true;
    for (const o of g.cars) {
      if (o === car || o.road !== car.road || o.dir !== car.dir) continue;
      const ahead = (o.s - car.s) * car.dir;
      if (ahead > 0 && ahead < 6.5) hold = true;
    }
    if (!hold) car.s += car.dir * car.speed * dt;
    if (car.s > r.len) car.s -= r.len;
    if (car.s < 0) car.s += r.len;
    const [x, y, tx, ty] = pointAt(r, car.s);
    const hx = tx * car.dir, hy = ty * car.dir;
    car.x = x - hy * car.lane;
    car.y = y + hx * car.lane;
    car.hx = hx;
    car.hy = hy;
    // distance from the cat to the car's centre line
    const px = c.x - car.x, py = c.y - car.y;
    const along = Math.max(-2.1, Math.min(2.1, px * hx + py * hy));
    if (!hold && c.z < 0.9 && d2(c.x, c.y, car.x + hx * along, car.y + hy * along) < 1.5) { if (c.inv <= 0 && !g.over) g.events.push('horn'); hurt(g, 'Dikkat, araba!', car.x, car.y); }
  }

  for (const f of g.floaters) f.t += dt;
  g.floaters = g.floaters.filter((f) => f.t < 1.2);

  if (g.story) {
    updateStory(g, dt);
    return;
  }
  if (g.free) return;
  const done = (Object.keys(g.need) as MissionKey[]).every((k) => g.counts[k] >= g.need[k]);
  if (done && !g.over) {
    g.over = 'win';
    g.events.push('win');
    g.hud++;
  }
}

// ---- story chapters

function giveCard(g: Game, id: string) {
  const st = g.story!;
  if (st.cards.includes(id)) return;
  st.cards.push(id);
  st.queue.push({ kind: 'card', id });
  g.events.push('card');
  gain(g, g.cat.x, g.cat.y, 50, '#7fd1ff');
}

function updateStory(g: Game, dt: number) {
  const st = g.story!;
  if (g.over) return;
  const c = g.cat;
  for (const s of st.side) {
    if (!s.found && d2(s.x, s.y, c.x, c.y) < 14) {
      s.found = true;
      giveCard(g, s.card);
    }
  }
  if (st.done) return;
  st.t += dt;
  if (st.queue.length) return;
  const step = st.def.steps[st.i];
  const tg = st.targets[st.i];
  const kitten = g.kittens.find((k) => k.story);
  let ok = false;
  switch (step.kind) {
    case 'talk':
      ok = d2(tg.x, tg.y, c.x, c.y) < 3.2 && c.z < 2;
      break;
    case 'goto':
      ok = d2(tg.x, tg.y, c.x, c.y) < 9;
      break;
    case 'pickup':
      if (st.ribbon && d2(st.ribbon.x, st.ribbon.y, c.x, c.y) < 1.9) {
        st.ribbon.got = true;
        ok = true;
      }
      break;
    case 'collect':
      ok = g.fish.filter((f) => f.story).every((f) => f.got);
      break;
    case 'kitten':
      ok = kitten?.state === 'follow';
      break;
    case 'deliver':
      ok = kitten?.state === 'home';
      break;
  }
  if (!ok) return;
  gain(g, c.x, c.y, step.points ?? 100);
  if (step.dog) {
    const asleep = g.dogs.some((d) => d.st === 'sleep' && d2(d.x, d.y, c.x, c.y) < 25);
    if (asleep) {
      gain(g, c.x, c.y, 150, '#bfe8b0');
      toast(g, 'Sessiz pati: köpeği uyandırmadın!', 2.4);
    }
  }
  if (step.say) st.queue.push({ kind: 'say', lines: step.say });
  if (step.card) giveCard(g, step.card);
  st.i++;
  st.t = 0;
  st.hintUntil = 0;
  g.hud++;
  const next = st.def.steps[st.i];
  if (!next) {
    st.done = true;
    const qs = st.def.quiz.filter((id) => st.cards.includes(id) && QUESTIONS[id]).slice(0, 3).map((id) => {
      const q = QUESTIONS[id];
      const opts = [q.right, ...q.wrong].sort(() => Math.random() - 0.5);
      return { ...q, options: opts };
    });
    st.queue.push({ kind: 'quiz', questions: qs });
    return;
  }
  if (next.kind === 'collect') for (const f of g.fish) if (f.story) f.hidden = false;
  if (next.kind === 'kitten' && kitten) kitten.state = 'wait';
}

// The screen calls this once the quiz is over: the chapter is won.
export function finishStory(g: Game, right: number) {
  if (!g.story) return;
  g.story.quiz = right;
  g.score += right * 100;
  g.over = 'win';
  g.events.push('win');
  g.hud++;
}

export function askHint(g: Game) {
  if (g.story) g.story.hintUntil = g.t + 15;
}

// The way to the current step is shown when asked for, or after a while without progress.
export function hintOn(g: Game) {
  const st = g.story;
  return !st || st.hintUntil > g.t || st.t > 45;
}

export function result(g: Game) {
  const timeBonus = Math.max(0, Math.round((g.level.par - g.t) * POINTS.perSecond));
  const noHit = g.hits === 0 ? POINTS.noHit : 0;
  const total = g.score + (g.over === 'win' ? timeBonus + noHit : 0);
  const stars = g.over === 'win' ? 1 + (g.t <= g.level.par ? 1 : 0) + (g.hits === 0 ? 1 : 0) : 0;
  return { base: g.score, timeBonus, noHit, total, stars, xp: Math.round(total / 10) };
}

// The nearest thing still to do, for the arrow at the edge of the screen.
export function nextTarget(g: Game): { x: number; y: number; label: string } | null {
  const c = g.cat;
  const st = g.story;
  if (st) {
    if (st.done) return null;
    const step = st.def.steps[st.i];
    if (step.kind === 'collect') {
      const left = g.fish.filter((f) => f.story && !f.got);
      left.sort((a, b) => d2(a.x, a.y, c.x, c.y) - d2(b.x, b.y, c.x, c.y));
      if (left[0]) return { x: left[0].x, y: left[0].y, label: step.goal };
    }
    return { ...st.targets[st.i], label: step.goal };
  }
  if (g.nest && g.kittens.some((k) => k.state === 'follow')) return { x: g.nest.x, y: g.nest.y, label: 'Yuva' };
  const list: { x: number; y: number; label: string }[] = [
    ...g.fish.filter((f) => !f.got).map((f) => ({ x: f.x, y: f.y, label: 'Balık' })),
    ...g.friends.filter((f) => !f.done).map((f) => ({ x: f.x, y: f.y, label: 'Mahalleli' })),
    ...g.kittens.filter((k) => k.state === 'wait').map((k) => ({ x: k.x, y: k.y, label: 'Yavru' })),
    ...g.landmarks.filter((l) => !l.found).map((l) => ({ x: l.tx, y: l.ty, label: l.label })),
  ];
  let best = null, bd = Infinity;
  for (const o of list) {
    const d = d2(o.x, o.y, c.x, c.y);
    if (d < bd) {
      bd = d;
      best = o;
    }
  }
  return best;
}

// After the chapter: keep the same run going so the cat can wander, find the postcards it missed and play.
export function wander(g: Game) {
  g.over = null;
  g.free = true;
  g.cat.lives = Math.max(1, g.cat.lives);
  g.cat.inv = 2;
  toast(g, `${g.level.name} artık senin. Keyfine bak!`, 3);
  g.hud++;
}

// ---------------------------------------------------------------- townspeople

const WALK_LINES: Record<Mood, string[]> = {
  feeder: ['Pisi pisi! Gel bakalım.', 'Aman ne güzel kedi! Bekle, mama var.', 'Acıkmışsın sen, gel kuzum.'],
  shoo: ['Pişt! Hadi git bakalım!', 'Kışt! Tezgâha yaklaşma!', 'Hoşt! Bugün balık yok sana!'],
  fan: ['Pisi! Dur, bir seveyim!', 'Bekle pisi, bir fotoğrafını çekeyim!', 'Ay kaçma, seveceğim seni!'],
  plain: ['Günaydın pisi.', 'Ooo, mahallenin kedisi!', 'Selam minnoş.'],
};
const pickLine = (m: Mood) => WALK_LINES[m][Math.floor(Math.random() * WALK_LINES[m].length)];

function say(g: Game, x: number, y: number, text: string) {
  g.says = g.says.filter((q) => Math.hypot(q.x - x, q.y - y) > 0.5);
  g.says.push({ x, y, text, t: 0 });
}

// Walkers on the side streets around the places the cat goes, each on a pavement of its own street.
function placeWalkers(world: World, seed: number, centres: number[][], ok: (s: Spot) => boolean): Walker[] {
  const rnd = mulberry(seed * 7 + 11); // its own stream: the rest of the level stays as it was
  const roads = world.roads.map((r, i) => ({ r, i })).filter(({ r }) => r.cls !== 'main' && r.len > 30 &&
    centres.some(([cx, cy]) => {
      const [x, y] = pointAt(r, r.len / 2);
      return Math.hypot(x - cx, y - cy) < 260;
    }));
  for (let i = roads.length - 1; i > 0; i--) {
    const j = Math.floor(rnd() * (i + 1));
    [roads[i], roads[j]] = [roads[j], roads[i]];
  }
  const types: FriendType[] = ['teyze', 'abla', 'amca', 'simitci', 'balikci', 'abla', 'abla', 'teyze'];
  const out: Walker[] = [];
  for (const { r, i } of roads) {
    if (out.length >= 26) break;
    const s0 = r.len * (0.2 + rnd() * 0.6);
    const [x, y] = pointAt(r, s0);
    if (!ok({ x, y, road: i, s: s0 }) || out.some((o) => Math.hypot(o.x - x, o.y - y) < 25)) continue;
    const type = types[Math.floor(rnd() * types.length)];
    // some young women cannot pass a cat without petting it: they come after it
    const mood: Mood = type === 'abla' && rnd() < 0.35 ? 'fan' : type === 'simitci' || type === 'balikci' ? (rnd() < 0.6 ? 'shoo' : 'plain') : rnd() < 0.65 ? 'feeder' : 'plain';
    const w: Walker = {
      x, y, type, mood, road: i, s: s0, dir: rnd() < 0.5 ? 1 : -1, side: rnd() < 0.5 ? 1 : -1,
      speed: type === 'amca' || type === 'teyze' ? 0.95 : 1.25,
      phase: rnd() * 6, heading: 0, moving: true, st: 'walk', t: 0, done: false, cool: 0,
    };
    onPavement(world, w);
    out.push(w);
  }
  return out;
}

// Put a walker at its place along its street, on the pavement at the side it keeps to.
function onPavement(world: World, w: Walker) {
  const r = world.roads[w.road];
  const [x, y, tx, ty] = pointAt(r, w.s);
  const nx = -ty * w.side, ny = tx * w.side;
  let off = HALF[r.cls] + 0.8;
  while (off > 0 && !free(world, x + nx * off, y + ny * off, 0.3)) off -= 0.4;
  w.x = x + nx * Math.max(0, off);
  w.y = y + ny * Math.max(0, off);
  w.heading = Math.atan2(ty * w.dir, tx * w.dir);
}

function updateWalkers(g: Game, dt: number) {
  const { world: w, cat: c } = g;
  const low = c.z < 1.6 && c.climb < 0;
  const meowed = g.events.includes('meow');
  for (const p of g.walkers) {
    const d = d2(p.x, p.y, c.x, c.y);
    p.cool = Math.max(0, p.cool - dt);
    p.t += dt;
    const face = () => { p.heading = Math.atan2(c.y - p.y, c.x - p.x); };
    if (p.st === 'walk') {
      const r = w.roads[p.road];
      p.s += p.dir * p.speed * dt;
      if (p.s < 2 || p.s > r.len - 2) { p.dir *= -1; p.s = Math.max(2, Math.min(r.len - 2, p.s)); }
      onPavement(w, p);
      p.moving = true;
      p.phase += dt * p.speed * 3.6;
      if (p.done || p.cool > 0 || !low) continue;
      if (p.mood === 'feeder' && (d < 5 || (meowed && d < 10))) {
        p.st = 'watch'; p.t = 0;
        say(g, p.x, p.y, pickLine('feeder'));
      } else if (p.mood === 'shoo' && d < 2.6) {
        p.st = 'shoo'; p.t = 0; p.cool = 10;
        say(g, p.x, p.y, pickLine('shoo'));
        // a flap of the apron: the cat jumps back out of reach
        const l = d || 1;
        if (c.grounded && !c.mantle) move(w, c, ((c.x - p.x) / l) * 14, ((c.y - p.y) / l) * 14, 0.12, 0.4, c.z);
        g.events.push('hurt');
      } else if (p.mood === 'fan' && d < 7) {
        p.st = 'chase'; p.t = 0;
        say(g, p.x, p.y, pickLine('fan'));
      } else if (p.mood === 'plain' && d < 2.5) {
        p.cool = 20;
        say(g, p.x, p.y, pickLine('plain'));
      }
    } else if (p.st === 'watch') {
      face();
      p.moving = false;
      if (d > 10 || !low) { p.st = 'walk'; p.cool = 6; }
      else if (p.t > 1.4) {
        // a little bowl of food on the ground, toward the cat
        const l = d || 1;
        g.treats.push({ x: p.x + ((c.x - p.x) / l) * 0.8, y: p.y + ((c.y - p.y) / l) * 0.8, got: false });
        say(g, p.x, p.y, 'Al bakalım, afiyet olsun!');
        p.st = 'feed'; p.t = 0; p.done = true;
      }
    } else if (p.st === 'feed' || p.st === 'shoo') {
      p.moving = false;
      if (p.st === 'feed') face();
      if (p.t > 2.2) { p.st = 'walk'; }
    } else if (p.st === 'chase') {
      face();
      p.moving = true;
      const l = d || 1;
      move(w, p, ((c.x - p.x) / l) * 3.6, ((c.y - p.y) / l) * 3.6, dt, 0.3);
      p.phase += dt * 3.6 * 3;
      if (d < 1.2 && low) {
        p.done = true; p.st = 'back'; p.t = 0;
        say(g, p.x, p.y, 'Yakaladım! Ne yumuşacıksın!');
        gain(g, c.x, c.y, 60, '#ff7aa2');
        toast(g, 'Doya doya sevildin. Arada bu da güzel!', 2);
        g.events.push('friend');
      } else if (p.t > 7 || !low || d > 15) {
        p.st = 'back'; p.t = 0; p.cool = 12;
        say(g, p.x, p.y, 'Ya, kaçtı!');
      }
    } else if (p.st === 'back') {
      // back to the pavement and on along the street
      const [x, y, tx, ty] = pointAt(w.roads[p.road], p.s);
      const r = w.roads[p.road];
      const off = HALF[r.cls] + 0.8;
      const hx = x - ty * p.side * off, hy = y + tx * p.side * off;
      const l = d2(p.x, p.y, hx, hy);
      if (l < 0.6 || p.t > 8 || !move(w, p, ((hx - p.x) / (l || 1)) * 1.6, ((hy - p.y) / (l || 1)) * 1.6, dt, 0.3)) { p.st = 'walk'; continue; }
      p.heading = Math.atan2(hy - p.y, hx - p.x);
      p.moving = true;
      p.phase += dt * 1.6 * 3.6;
    }
  }
  // food bowls
  for (const t of g.treats) {
    if (!t.got && d2(t.x, t.y, c.x, c.y) < 1.1 && c.z < 0.6) {
      t.got = true;
      c.stamina = 1;
      gain(g, t.x, t.y, POINTS.fish);
      toast(g, 'Karnın doydu, koşacak gücün de geldi!', 1.8);
      g.events.push('fish');
    }
  }
  for (const q of g.says) q.t += dt;
  if (g.says.length) g.says = g.says.filter((q) => q.t < 2.6);
}

// ---------------------------------------------------------------- baskets

export const BASKET_Z = 0.95; // how high the basket hangs: the cat has to jump to reach it
export const ERRAND: Record<Errand, { name: string; acc: string; from: string }> = {
  ekmek: { name: 'ekmek', acc: 'ekmeği', from: 'Fırının önünden' },
  gazete: { name: 'gazete', acc: 'gazeteyi', from: 'Bakkalın önünden' },
  simit: { name: 'simit', acc: 'simidi', from: 'Simitçiden' },
};

// Windows of houses on the streets around the start and the story's places.
function placeBaskets(world: World, seed: number, start: Spot, centres: number[][], ok: (s: Spot) => boolean): Basket[] {
  const rnd = mulberry(seed * 5 + 23);
  const { tops } = roofsOf(world);
  const out: Basket[] = [];
  const wants: Errand[] = ['ekmek', 'gazete', 'simit', 'ekmek'];
  const who: FriendType[] = ['teyze', 'abla', 'teyze', 'amca'];
  const order = world.data.buildings.map((_, i) => i).filter((i) => {
    const r = world.data.buildings[i][2];
    return tops[i].stand && centres.some(([cx, cy]) => Math.hypot(r[0] - cx, r[1] - cy) < 160) && Math.hypot(r[0] - start.x, r[1] - start.y) > 15;
  });
  order.sort((a, b) => {
    const ra = world.data.buildings[a][2], rb = world.data.buildings[b][2];
    return Math.hypot(ra[0] - start.x, ra[1] - start.y) - Math.hypot(rb[0] - start.x, rb[1] - start.y);
  });
  for (const bi of order) {
    if (out.length >= 4) break;
    const t = tops[bi];
    const ring = world.data.buildings[bi][2];
    const n = ring.length / 2;
    let a2 = 0;
    for (let i = 0; i < n; i++) { const j = (i + 1) % n; a2 += ring[i * 2] * ring[j * 2 + 1] - ring[j * 2] * ring[i * 2 + 1]; }
    const sg = a2 > 0 ? 1 : -1;
    // the 3D town hangs a wooden bay window on the longest street wall: keep clear of it
    let bay = -1, bayLen = 0;
    for (let i = 0; i < n; i++) {
      const j = (i + 1) % n;
      const ax = ring[i * 2], ay = ring[i * 2 + 1], bx = ring[j * 2], by = ring[j * 2 + 1];
      const len = Math.hypot(bx - ax, by - ay);
      if (len <= bayLen || len < 5 || t.h < 7.5) continue;
      const nx = sg * (by - ay) / len, ny = -sg * (bx - ax) / len;
      const mx = (ax + bx) / 2, my = (ay + by) / 2;
      if (!blocked(world, mx + nx * 2.5, my + ny * 2.5) && !blocked(world, mx + nx * 4, my + ny * 4)) { bay = i; bayLen = len; }
    }
    for (let i = 0; i < n; i++) {
      const j = (i + 1) % n;
      const ax = ring[i * 2], ay = ring[i * 2 + 1], bx = ring[j * 2], by = ring[j * 2 + 1];
      const len = Math.hypot(bx - ax, by - ay);
      if (len < 4 || i === bay) continue;
      const ux = (bx - ax) / len, uy = (by - ay) / len, nx = sg * uy, ny = -sg * ux;
      const mx = (ax + bx) / 2, my = (ay + by) / 2;
      const x = mx + nx * 0.55, y = my + ny * 0.55;
      if (!free(world, x + nx * 0.6, y + ny * 0.6, 0.5) || !free(world, x + nx * 2, y + ny * 2, 0.5)) continue;
      const g0 = heightAt(world, x, y);
      if (t.lift + t.h - g0 < 7) continue; // a second floor to lean out of
      if (!ok({ x: x + nx, y: y + ny, road: 0, s: 0 }) || out.some((o) => Math.hypot(o.x - x, o.y - y) < 45)) continue;
      // the errand lies a short walk away, along the streets
      const far = world.spots.filter((s) => ok(s) && Math.hypot(s.x - x, s.y - y) > 25 && Math.hypot(s.x - x, s.y - y) < 60);
      if (!far.length) continue;
      const it = far[Math.floor(rnd() * far.length)];
      const k = out.length;
      out.push({ x, y, nx, ny, sill: 4.3, who: who[k], want: wants[k], item: { x: it.x, y: it.y }, st: 'wait', t: 0 });
      break;
    }
  }
  return out;
}

function updateBaskets(g: Game, dt: number) {
  const c = g.cat;
  g.baskets.forEach((b, k) => {
    b.t += dt;
    const d = d2(b.x, b.y, c.x, c.y);
    const e = ERRAND[b.want];
    if (b.st === 'wait' && d < 9 && c.z < 3) {
      b.st = 'asked'; b.t = 0;
      say(g, b.x, b.y, `Kedicik! ${e.from} bana ${e.name} getirir misin?`);
      toast(g, `${e.acc[0].toLocaleUpperCase('tr')}${e.acc.slice(1)} sepete götür. Sepet yüksekte, zıplaman gerekecek.`, 3);
      g.events.push('meow');
    } else if (b.st === 'asked' && c.carry < 0 && d2(b.item.x, b.item.y, c.x, c.y) < 1.3 && c.z < 0.6) {
      b.st = 'carried'; b.t = 0;
      c.carry = k;
      toast(g, `${e.acc[0].toUpperCase()}${e.acc.slice(1)} ağzına aldın. Şimdi sepete!`, 2.2);
      g.events.push('fish');
    } else if (b.st === 'carried' && c.carry === k && d < 1.1 && c.z > BASKET_Z - 0.45) {
      b.st = 'done'; b.t = 0;
      c.carry = -1;
      say(g, b.x, b.y, 'Aferin sana! Al, bu da senin payın.');
      gain(g, b.x, b.y, 150, '#ffd36e');
      toast(g, 'Sepet yukarı çekildi. Mahalle seni sevmeye başladı!', 2.4);
      g.treats.push({ x: b.x + b.nx * 1.3, y: b.y + b.ny * 1.3, got: false });
      g.events.push('friend');
    }
  });
}

const TIP_PIPE = 1, TIP_ROOF = 2, TIP_LEDGE = 4;

// Up on a roof: tell the player once what they can do there.
function onRoof(g: Game) {
  const c = g.cat;
  if (c.z > 2.5 && !(c.tips & TIP_ROOF)) {
    c.tips |= TIP_ROOF;
    toast(g, 'Çatıdasın! Koşup zıplayarak çatıdan çatıya geçebilirsin.', 3);
  }
}

// Walking into a drainpipe starts climbing it; jumping at a ledge in reach pulls the cat up onto it.
function grab(g: Game, wx: number, wy: number) {
  const { world: w, cat: c } = g;
  const r = roofsOf(w);
  for (const k of climbsNear(w, c.x, c.y, 1.6)) {
    const cl = r.climbs[k];
    const bx = cl.x + cl.nx * 0.35, by = cl.y + cl.ny * 0.35;
    const toward = -(wx * cl.nx + wy * cl.ny);
    const top = cl.top - heightAt(w, bx, by) - 0.19;
    if (toward > 0.45 && Math.hypot(c.x - bx, c.y - by) < 1.1 && c.z < top - 1) {
      c.climb = k;
      c.grounded = false;
      c.vz = 0;
      c.x = bx;
      c.y = by;
      c.heading = Math.atan2(-cl.ny, -cl.nx);
      if (!(c.tips & TIP_PIPE)) {
        c.tips |= TIP_PIPE;
        toast(g, cl.ivy ? 'Sarmaşığa tırmanıyorsun, yukarı devam!' : 'Borudan tırmanıyorsun, yukarı devam!', 2.2);
      }
      g.events.push('jump');
      return;
    }
  }
  if (c.grounded) return;
  // a ledge just ahead: a roof top or a wall within reach of the paws
  const px = c.x + wx * 0.7, py = c.y + wy * 0.7;
  const t = topRel(w, px, py);
  if (!Number.isFinite(t) || t <= c.z + STEP || t - c.z > 2.1) return;
  const x1 = c.x + wx * 1.2, y1 = c.y + wy * 1.2;
  let z1 = topRel(w, x1, y1);
  if (!Number.isFinite(z1) || Math.abs(z1 - t) > 1) z1 = t;
  c.mantle = { t: 0, x0: c.x, y0: c.y, z0: c.z, x1: Number.isFinite(topRel(w, x1, y1)) ? x1 : px, y1: Number.isFinite(topRel(w, x1, y1)) ? y1 : py, z1 };
  c.vz = 0;
  if (!(c.tips & TIP_LEDGE)) {
    c.tips |= TIP_LEDGE;
    toast(g, 'Pençelerinle tutunup çıktın!', 1.6);
  }
}

// Going up a pipe: push toward the wall to climb, away from it to let go; jump to leap off.
function climbing(g: Game, input: Input, wx: number, wy: number, dt: number) {
  const { world: w, cat: c } = g;
  const cl = roofsOf(w).climbs[c.climb];
  const top = cl.top - heightAt(w, c.x, c.y) - 0.19;
  const toward = -(wx * cl.nx + wy * cl.ny);
  c.heading = Math.atan2(-cl.ny, -cl.nx);
  c.moving = false;
  c.speed = 0;
  const off = () => {
    c.climb = -1;
    c.grounded = false;
    c.peak = c.z;
    c.x = cl.x + cl.nx * 0.75;
    c.y = cl.y + cl.ny * 0.75;
  };
  if (input.jump) {
    off();
    c.vz = 4.5;
    c.heading += Math.PI;
    g.events.push('jump');
    return;
  }
  const mag = Math.hypot(wx, wy);
  if (mag > 0.1 && toward < -0.5) {
    off();
    c.vz = 0;
    return;
  }
  if (mag > 0.1) {
    c.z = Math.min(top, c.z + (input.sprint ? 6 : 4.2) * dt);
    c.phase += dt * 9;
  }
  if (c.z >= top - 0.02) {
    // over the gutter and onto the roof
    const x1 = cl.x - cl.nx * 0.9, y1 = cl.y - cl.ny * 0.9;
    const z1 = topRel(w, x1, y1);
    if (!Number.isFinite(z1)) {
      off();
      return;
    }
    c.climb = -1;
    c.mantle = { t: 0.45, x0: c.x, y0: c.y, z0: c.z, x1, y1, z1 };
  }
}

// The highest thing under the cat it can stand on, below `z`: a crate, a car, a roof.
export function floorUnder(g: Game, x: number, y: number, z: number) {
  let f = floorAt(near(g, x, y), x, y, z);
  const t = topRel(g.world, x, y);
  if (Number.isFinite(t) && t <= z + STEP && t > f) f = t;
  return f;
}

function inPerch(p: Perch, x: number, y: number, m: number) {
  const dx = x - p.x, dy = y - p.y;
  return Math.abs(dx * p.ax + dy * p.ay) < p.hl + m && Math.abs(-dx * p.ay + dy * p.ax) < p.hw + m;
}
// a perch the cat would walk into: its top is higher than `z`
function perchAt(list: Perch[], x: number, y: number, z: number, m: number) {
  return list.some((p) => p.h > z && inPerch(p, x, y, m));
}
// the highest top under the cat that it is above of (it can land there)
export function floorAt(list: Perch[], x: number, y: number, z: number) {
  let f = 0;
  for (const p of list) if (p.h <= z + 0.05 && p.h > f && inPerch(p, x, y, 0.12)) f = p.h;
  return f;
}

const PCELL = 8;
function cellsOf(list: Perch[]) {
  const m = new Map<number, Perch[]>();
  for (const p of list) {
    const k = Math.floor(p.y / PCELL) * 10000 + Math.floor(p.x / PCELL);
    let a = m.get(k);
    if (!a) m.set(k, (a = []));
    a.push(p);
  }
  return m;
}
const nearBuf: Perch[] = [];
// the perches that could be under or next to (x, y)
export function near(g: Game, x: number, y: number) {
  nearBuf.length = 0;
  const cx = Math.floor(x / PCELL), cy = Math.floor(y / PCELL);
  for (let dy = -1; dy <= 1; dy++) {
    for (let dx = -1; dx <= 1; dx++) {
      const a = g.perchCells.get((cy + dy) * 10000 + cx + dx);
      if (a) for (const p of a) nearBuf.push(p);
    }
  }
  return nearBuf;
}
function lightsByRoad(list: Light[]) {
  const m = new Map<number, Light[]>();
  for (const l of list) {
    let a = m.get(l.road);
    if (!a) m.set(l.road, (a = []));
    a.push(l);
  }
  return m;
}
