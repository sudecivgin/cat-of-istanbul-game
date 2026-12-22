import * as THREE from 'three';
import type { LevelDef } from '../game/levels';
import { Game, nextTarget, getWorld, hintOn, floorUnder, BASKET_Z } from '../game/engine';
import { roofsOf, topAt, climbsNear } from '../game/roofs';
import { CARDS } from '../game/story';
import { heightAt, onWalk, CURB, regionAt } from '../game/world';
import { furnitureOf, lightState, Light } from '../game/furniture';
import { mulberry } from '../game/iso';
import { buildCity, City } from './city';
import { materials } from './materials';
import * as P from './props';
import * as H from './people';

// Everything on screen in the 3D view: sky, light, the town, the moving things and the camera.

const SUN = new THREE.Vector3(-0.62, 0.5, -0.58).normalize(); // a late-afternoon sun: warm, with shadows of a sensible length
const FOG = '#f1bf9f';
const GROUND = 0.19; // top of the street surfaces above the ground

function sky() {
  const geo = new THREE.SphereGeometry(25000, 48, 24);
  const pos = geo.getAttribute('position');
  const cols: number[] = [];
  const stops: [number, THREE.Color][] = [
    [-0.2, new THREE.Color('#e9b597')],
    [0, new THREE.Color('#ffcb9c')],
    [0.08, new THREE.Color('#f9ae95')],
    [0.25, new THREE.Color('#c3a3c2')],
    [0.55, new THREE.Color('#7f90c8')],
    [1, new THREE.Color('#5b70b0')],
  ];
  const glow = new THREE.Color('#fff2cc');
  const d = new THREE.Vector3();
  const c = new THREE.Color();
  for (let i = 0; i < pos.count; i++) {
    d.fromBufferAttribute(pos, i).normalize();
    const e = d.y;
    let k = 0;
    while (k < stops.length - 2 && e > stops[k + 1][0]) k++;
    const [e0, c0] = stops[k], [e1, c1] = stops[k + 1];
    c.copy(c0).lerp(c1, Math.max(0, Math.min(1, (e - e0) / (e1 - e0))));
    const s = Math.max(0, d.dot(SUN));
    c.lerp(glow, Math.min(1, Math.pow(s, 10) * 0.8 + Math.pow(s, 400) * 1.5));
    cols.push(c.r, c.g, c.b);
  }
  geo.setAttribute('color', new THREE.Float32BufferAttribute(cols, 3));
  const m = new THREE.Mesh(geo, new THREE.MeshBasicMaterial({ vertexColors: true, side: THREE.BackSide, fog: false, depthWrite: false }));
  m.renderOrder = -2;
  return m;
}

function skyline() {
  const geo = new THREE.CylinderGeometry(950, 950, 150, 64, 1, true);
  const mat = materials().skyline as THREE.MeshBasicMaterial;
  mat.map!.repeat.set(3, 1);
  const m = new THREE.Mesh(geo, mat);
  m.position.y = 55;
  m.renderOrder = -1;
  return m;
}

const cities = new Map<string, City>();
function cityFor(level: LevelDef) {
  let c = cities.get(level.id);
  if (!c) {
    cities.clear(); // keep only one district in memory
    c = buildCity(level, getWorld(level));
    cities.set(level.id, c);
  }
  return c;
}

export interface CamState { yaw: number; pitch: number; dist: number; lastDrag: number }

export class Stage {
  scene = new THREE.Scene();
  camera: THREE.PerspectiveCamera;
  city: City;
  cam: CamState = { yaw: 0, pitch: 0.32, dist: 6.2, lastDrag: -10 };
  // fixed camera for screenshots: [x, y, z, lookX, lookY, lookZ]
  debugCam: number[] | null = null;
  zoom = 1;
  private skyMesh = sky();
  private skylineMesh = skyline();
  private cat!: P.Animal;
  private dogs: { a: P.Animal; px: number; py: number; h: number; alert: THREE.Mesh }[] = [];
  private kittens: { a: P.Animal; px: number; py: number; h: number }[] = [];
  private friends: (H.Person & { h: number })[] = [];
  private fish: ReturnType<typeof P.makeFish>[] = [];
  private cars: THREE.Group[] = [];
  private npcs: (H.Person & { h: number })[] = [];
  private walkers: (H.Person & { h: number; st: string })[] = [];
  private treats: THREE.Group[] = [];
  private baskets: { basket: THREE.Group; rope: THREE.Mesh; item: THREE.Group; mark: THREE.Object3D; who: H.Person; top: number }[] = [];
  private mouth: THREE.Group | null = null; // what the cat is carrying
  private ribbon: THREE.Group | null = null;
  private nest: THREE.Group | null = null;
  private beacon = P.makeBeacon();
  // boats on the water: each goes back and forth along its own lane, trailing foam
  private sun: THREE.DirectionalLight;
  private boats: { g: THREE.Object3D; wake: THREE.Mesh; ax: number; az: number; bx: number; bz: number; t: number; speed: number; len: number; beam: number; bob: number }[] = [];
  private gulls: { g: ReturnType<typeof P.makeGull>; r: number; a: number; y: number; s: number }[] = [];
  private dynamic = new THREE.Group();
  private game: Game | null = null;
  private dist = 6.2;
  private catY = 0;
  private tilt = 0;
  // two stacked chevrons: "you can climb here"
  private climbHint = (() => {
    const g = new THREE.Group();
    const m = new THREE.MeshBasicMaterial({ color: '#ffffff', transparent: true, opacity: 0.85, fog: true });
    for (const y of [0, 0.22]) {
      const c = new THREE.Mesh(new THREE.ConeGeometry(0.17, 0.2, 4, 1, true), m);
      c.position.y = y;
      g.add(c);
    }
    g.visible = false;
    return g;
  })();
  private lights: { list: Light[]; mesh: THREE.InstancedMesh } | null = null;
  private culled: { o: THREE.Object3D; x: number; z: number; r: number; reach: number }[] = [];
  private pose: P.CatPose = { sit: 0, lie: 0, groom: 0, air: 0, up: false };
  // the map: the camera rises over the district, north up; drag to move it, pinch or buttons to zoom
  map = { on: false, k: 0, x: 0, z: 0, h: 170 };

  constructor(level: LevelDef, aspect: number) {
    const s = this.scene;
    s.background = new THREE.Color(FOG);
    s.fog = new THREE.Fog(FOG, 300, 18000); // a light haze: the far shores are still in view
    this.camera = new THREE.PerspectiveCamera(aspect < 1 ? 68 : 52, aspect, 0.5, 30000);
    s.add(this.skyMesh, this.skylineMesh);
    s.add(new THREE.HemisphereLight('#ffe3c6', '#8c7a68', 2.3));
    const sun = new THREE.DirectionalLight('#ffd2a6', 2.8);
    sun.position.copy(SUN).multiplyScalar(100);
    // shadows in a square around the cat; the light follows it every frame
    sun.castShadow = true;
    sun.shadow.mapSize.set(2048, 2048);
    const sc = sun.shadow.camera;
    sc.left = -45; sc.right = 45; sc.top = 45; sc.bottom = -45; sc.near = 1; sc.far = 400;
    sun.shadow.bias = -0.0004;
    sun.shadow.normalBias = 0.06;
    s.add(sun, sun.target);
    this.sun = sun;
    this.city = cityFor(level);
    s.add(this.city.group);
    // the town nearby casts and catches shadows; the far city does not
    for (const o of this.city.group.children) {
      if (o.userData.far) continue;
      o.castShadow = true;
      o.receiveShadow = true;
    }
    // with the real city all around, the painted skyline is not needed
    if (getWorld(level).region) this.skylineMesh.visible = false;
    s.add(this.dynamic);
    // the town's blocks far beyond the fog are skipped each frame
    for (const o of this.city.group.children) {
      const m = o as THREE.Mesh;
      const im = o as THREE.InstancedMesh;
      // an instanced mesh is culled by the sphere around all its copies, and only if it says how far
      const bs = im.isInstancedMesh ? (o.userData.reach ? im.boundingSphere : null) : m.geometry?.boundingSphere;
      if (!bs || bs.radius > 260) continue;
      this.culled.push({ o, x: bs.center.x, z: bs.center.z, r: bs.radius, reach: o.userData.reach ?? 1000 });
    }
  }

  // The top of the street under (x, y): the ground's height, and the kerb on a pavement.
  gnd(x: number, y: number) {
    const w = this.game?.world;
    if (!w) return GROUND;
    return heightAt(w, x, y) + (onWalk(w, x, y) ? 0.15 + CURB + 0.02 : GROUND);
  }

  // Creates the meshes for one run of the level.
  setGame(g: Game) {
    this.game = g;
    this.dynamic.clear();
    const add = (o: THREE.Object3D) => {
      this.dynamic.add(o);
      return o;
    };
    this.cat = P.makeCat(g.cat.skin, 1.7);
    add(this.cat.root);
    this.dogs = g.dogs.map((d) => {
      const a = P.makeDog();
      add(a.root);
      const alert = new THREE.Mesh(new THREE.OctahedronGeometry(0.14), P.lambert('#ff4b3a', '#8a1a10'));
      alert.position.set(0.3, 1.25, 0);
      a.root.add(alert);
      return { a, px: d.x, py: d.y, h: 0, alert };
    });
    this.kittens = g.kittens.map((k) => {
      const a = P.makeCat(k.skin, 1.05);
      add(a.root);
      return { a, px: k.x, py: k.y, h: Math.random() * 6 };
    });
    this.friends = g.friends.map((f) => {
      const p = H.makePerson(f.type);
      add(p.root);
      p.root.position.set(f.x, this.gnd(f.x, f.y), f.y);
      return Object.assign(p, { h: Math.random() * 6 });
    });
    this.fish = g.fish.map((f) => {
      const o = P.makeFish();
      add(o.root);
      o.root.position.set(f.x, this.gnd(f.x, f.y), f.y);
      return o;
    });
    this.cars = g.cars.map((c) => add(P.makeCar(c.color)) as THREE.Group);
    for (const p of g.perches) {
      if (p.kind === 'car' || p.kind === 'bin') continue; // part of the town's own meshes
      const o = add(P.makePerch(p.kind, p.hl, p.hw, p.h));
      o.position.set(p.x, this.gnd(p.x, p.y), p.y);
      o.rotation.y = -Math.atan2(p.ay, p.ax);
    }
    this.walkers = g.walkers.map((w) => {
      const p = H.makePerson(w.type);
      add(p.root);
      p.marker.visible = false;
      H.setNear(p, false);
      if (w.mood === 'shoo') p.talkMove = 'Idle_No_Loop';
      return Object.assign(p, { h: w.heading, st: w.st as string });
    });
    this.treats = [];
    // windows with a neighbour leaning out and a basket on a rope
    this.baskets = g.baskets.map((b) => {
      const wx = b.x - b.nx * 0.55, wy = b.y - b.ny * 0.55;
      const g0 = heightAt(g.world, b.x, b.y);
      const sill = g0 + b.sill;
      const ry = -Math.atan2(b.ny, b.nx);
      const at = (o: number, y: number, along = 0) => new THREE.Vector3(wx + b.nx * o - b.ny * along, y, wy + b.ny * o + b.nx * along);
      const win = new THREE.Group();
      const box = (w: number, h: number, d: number, col: string, p: THREE.Vector3) => {
        const m = new THREE.Mesh(new THREE.BoxGeometry(d, h, w), P.lambert(col));
        m.position.copy(p);
        m.rotation.y = ry;
        m.castShadow = true;
        win.add(m);
        return m;
      };
      box(1.05, 1.45, 0.04, '#2e241f', at(0.03, sill + 0.55)); // the open window
      for (const s2 of [1, -1]) box(0.5, 1.5, 0.05, '#55704d', at(0.07, sill + 0.55, s2 * 0.8)); // shutters
      // a small wooden balcony in front of the window; it hides the legs
      box(1.3, 0.95, 0.08, '#9a7350', at(0.45, sill - 0.5));
      box(1.42, 0.07, 0.2, '#6b4e36', at(0.45, sill + 0.0));
      box(1.42, 0.07, 0.14, '#6b4e36', at(0.47, sill - 0.96));
      for (let i = 0; i < 5; i++) box(0.045, 0.86, 0.02, '#7a5a3e', at(0.5, sill - 0.5, -0.5 + i * 0.25));
      // geraniums along the rail
      for (const s2 of [-0.5, 0.5]) {
        const pot = box(0.16, 0.14, 0.14, '#b4553a', at(0.5, sill + 0.1, s2));
        pot.castShadow = false;
        for (let k2 = 0; k2 < 5; k2++) {
          const f = new THREE.Mesh(new THREE.IcosahedronGeometry(0.05, 0), P.lambert(k2 % 2 ? '#d8343f' : '#4f7d36'));
          f.position.copy(at(0.5 + Math.sin(k2 * 2.1) * 0.05, sill + 0.22 + (k2 % 2) * 0.04, s2 + Math.cos(k2 * 2.1) * 0.06));
          win.add(f);
        }
      }
      add(win);
      const who = H.makePerson(b.who);
      who.idleMove = 'Idle_Rail_Loop';
      who.talkMove = 'Idle_Rail_Call';
      who.marker.visible = false;
      who.root.position.copy(at(0.2, sill - 0.95)); // hands on the rail, feet hidden behind the balcony
      who.root.rotation.y = ry;
      add(who.root);
      const rope = new THREE.Mesh(new THREE.CylinderGeometry(0.012, 0.012, 1, 5), P.lambert('#cdb48a'));
      add(rope);
      const basket = P.makeBasket();
      basket.rotation.y = ry;
      add(basket);
      const item = P.makeErrand(b.want);
      item.position.set(b.item.x, this.gnd(b.item.x, b.item.y), b.item.y);
      add(item);
      const mark = new THREE.Mesh(new THREE.OctahedronGeometry(0.13), P.lambert('#ffd36e', '#8a5a10'));
      add(mark);
      return { basket, rope, item, mark, who, top: sill };
    });
    this.mouth = null;
    this.npcs = (g.story?.npcs ?? []).map((n) => {
      const p = H.makePerson(n.type);
      add(p.root);
      p.root.position.set(n.x, this.gnd(n.x, n.y), n.y);
      (p.marker as THREE.Mesh).material = P.lambert('#ffd36e', '#8a5a10');
      return Object.assign(p, { h: Math.random() * 6 });
    });
    this.ribbon = null;
    if (g.story?.ribbon) {
      this.ribbon = add(P.makeRibbon()) as THREE.Group;
      this.ribbon.position.set(g.story.ribbon.x, this.gnd(g.story.ribbon.x, g.story.ribbon.y), g.story.ribbon.y);
    }
    this.nest = g.nest ? (add(P.makeNest()) as THREE.Group) : null;
    if (this.nest && g.nest) this.nest.position.set(g.nest.x, this.gnd(g.nest.x, g.nest.y), g.nest.y);
    add(this.beacon);
    add(this.climbHint);
    this.catY = this.gnd(g.cat.x, g.cat.y);

    // traffic lights: three lamps per head, lit in turn by the game clock
    const list = furnitureOf(g.world).lights;
    this.lights = null;
    if (list.length) {
      const mesh = new THREE.InstancedMesh(new THREE.CircleGeometry(0.1, 10), new THREE.MeshBasicMaterial({ fog: true }), list.length * 3);
      const m = new THREE.Matrix4(), q = new THREE.Quaternion(), e = new THREE.Euler(), one = new THREE.Vector3(1, 1, 1);
      list.forEach((l, i) => {
        const ax = Math.cos(l.a), az = Math.sin(l.a);
        const y = this.gnd(l.x, l.y) + 3.0;
        q.setFromEuler(e.set(0, Math.atan2(ax, az), 0));
        for (let k = 0; k < 3; k++) {
          m.compose(new THREE.Vector3(l.x + ax * 0.2, y + 0.3 - k * 0.3, l.y + az * 0.2), q, one);
          mesh.setMatrixAt(i * 3 + k, m);
          mesh.setColorAt(i * 3 + k, new THREE.Color('#222'));
        }
      });
      mesh.computeBoundingSphere();
      add(mesh);
      this.lights = { list, mesh };
    }

    // ferries inside the map go back and forth between two far apart points of open water
    this.boats = [];
    const rnd = mulberry(g.level.seed + 5);
    const boat = (o: THREE.Object3D, ax: number, az: number, bx: number, bz: number, mps: number, len: number, beam: number) => {
      add(o);
      const wake = P.makeWake();
      add(wake);
      const d = Math.hypot(bx - ax, bz - az);
      this.boats.push({ g: o, wake, ax, az, bx, bz, t: rnd() * 2, speed: mps / d, len, beam, bob: rnd() * 6 });
    };
    const w = this.city.water;
    if (w.length >= 4) {
      const pairs: [number, number, number, number, number][] = [];
      for (let i = 0; i < 200; i++) {
        const a = Math.floor(rnd() * (w.length / 2)) * 2, b = Math.floor(rnd() * (w.length / 2)) * 2;
        const d = Math.hypot(w[a] - w[b], w[a + 1] - w[b + 1]);
        if (d > 150) pairs.push([w[a], w[a + 1], w[b], w[b + 1], d]);
      }
      pairs.sort((p, q) => q[4] - p[4]);
      pairs.slice(0, 3).forEach((p, i) => {
        if (i < 2) boat(P.makeFerry(), p[0], p[1], p[2], p[3], 5, 30, 7);
        else boat(P.makeMotorboat(), p[0], p[1], p[2], p[3], 7, 7, 2.6);
      });
    }
    // the Bosphorus and the Golden Horn around the map: ships, ferries, yachts and motor boats
    const W = g.world;
    if (W.region) {
      const wet = (x: number, z: number) => (regionAt(W, x, z) ?? 1) <= -2;
      const clear = (x: number, z: number, r: number) => wet(x, z) && wet(x + r, z) && wet(x - r, z) && wet(x, z + r) && wet(x, z - r);
      const inMap = (x: number, z: number) => x > -60 && z > -60 && x < W.w + 60 && z < W.h + 60;
      const cx = W.w / 2, cz = W.h / 2;
      let made = 0;
      for (let tries = 0; tries < 6000 && made < 40; tries++) {
        const kind = made % 6; // 0 ship, 1-2 ferry, 3 yacht, 4-5 motor boat
        const ang = rnd() * Math.PI * 2, rad = 300 + rnd() * 6000;
        const ax = cx + Math.cos(ang) * rad, az = cz + Math.sin(ang) * rad;
        const room = kind === 0 ? 150 : 90;
        if (!clear(ax, az, room)) continue;
        const dir = rnd() * Math.PI * 2, L = kind === 0 ? 2500 + rnd() * 3500 : 700 + rnd() * 2800;
        const bx = ax + Math.cos(dir) * L, bz = az + Math.sin(dir) * L;
        let ok = true;
        for (let s2 = 0; s2 <= L && ok; s2 += 50) {
          const x = ax + Math.cos(dir) * s2, z = az + Math.sin(dir) * s2;
          ok = clear(x, z, room * 0.7) && !inMap(x, z);
        }
        if (!ok) continue;
        const before = this.boats.length;
        if (kind === 0) boat(P.makeShip(['#7a2e2a', '#2f4a6a', '#3d3d42'][made % 3]), ax, az, bx, bz, 5, 120, 18);
        else if (kind <= 2) boat(P.makeFerry(), ax, az, bx, bz, 7, 30, 7);
        else if (kind === 3) boat(P.makeSailboat(), ax, az, bx, bz, 3, 10, 3);
        else boat(P.makeMotorboat(['#e8e4da', '#f2c14e', '#3d6fb6'][made % 3]), ax, az, bx, bz, 11, 7, 2.6);
        // larger than life, so they can be made out across the water
        for (let i = before; i < this.boats.length; i++) {
          this.boats[i].g.scale.setScalar(1.7);
          this.boats[i].len *= 1.7;
          this.boats[i].beam *= 1.7;
        }
        made++;
      }
    }
    this.gulls = Array.from({ length: 7 }, () => {
      const gl = P.makeGull();
      add(gl.root);
      return { g: gl, r: 10 + rnd() * 30, a: rnd() * 6.28, y: 14 + rnd() * 18, s: (0.15 + rnd() * 0.2) * (rnd() < 0.5 ? 1 : -1) };
    });

    this.dynamic.traverse((o) => {
      if ((o as THREE.Mesh).isMesh && !((o as THREE.Mesh).material as THREE.Material).transparent) {
        o.castShadow = true;
        o.receiveShadow = true;
      }
    });

    // start looking toward the first goal
    const t = nextTarget(g);
    this.cam.yaw = t ? Math.atan2(t.y - g.cat.y, t.x - g.cat.x) : 0;
    g.cat.heading = this.cam.yaw;
    this.dist = this.cam.dist;
  }

  // Puts one of every kind of person in a row in front of the cat; used for screenshots in tests.
  debugLineup() {
    const g = this.game;
    if (!g) return;
    const types = ['teyze', 'abla', 'simitci', 'balikci', 'amca'] as const;
    const fx = Math.cos(this.cam.yaw), fz = Math.sin(this.cam.yaw);
    types.forEach((t, i) => {
      const p = H.makePerson(t);
      const side = (i - 2.5) * 0.75;
      const px = g.cat.x + fx * 3 - fz * side, pz = g.cat.y + fz * 3 + fx * side;
      p.root.position.set(px, this.gnd(px, pz), pz);
      p.root.rotation.y = -(this.cam.yaw + Math.PI);
      p.marker.visible = false;
      this.dynamic.add(p.root);
    });
  }

  // Debug: three cars side by side in front of the camera, turned three-quarters on.
  debugCars() {
    const g = this.game;
    if (!g) return;
    const fx = Math.cos(this.cam.yaw), fz = Math.sin(this.cam.yaw);
    ['#e0533d', '#f2c14e', '#4a8fd8'].forEach((c, i) => {
      const car = P.makeCar(c);
      const side = (i - 1) * 2.6;
      const px = g.cat.x + fx * 9 - fz * side, pz = g.cat.y + fz * 9 + fx * side;
      car.position.set(px, this.gnd(px, pz), pz);
      car.rotation.y = -(this.cam.yaw + Math.PI * 0.72);
      this.dynamic.add(car);
    });
  }

  // Joystick (x right, y down on screen) to a world direction relative to the camera.
  stickToWorld(dx: number, dy: number): [number, number] {
    const f = [Math.cos(this.cam.yaw), Math.sin(this.cam.yaw)];
    const r = [-Math.sin(this.cam.yaw), Math.cos(this.cam.yaw)];
    return [f[0] * -dy + r[0] * dx, f[1] * -dy + r[1] * dx];
  }

  drag(dx: number, dy: number, t: number) {
    this.cam.yaw += dx * 0.008;
    this.cam.pitch = Math.max(0.08, Math.min(1.1, this.cam.pitch + dy * 0.005));
    this.cam.lastDrag = t;
  }

  update(dt: number, t: number, stick: { dx: number; dy: number }) {
    const g = this.game;
    if (!g) return;
    const c = g.cat;

    // cat
    // the cat steps up and down kerbs and slopes smoothly
    const floorY = this.gnd(c.x, c.y);
    this.catY = Math.abs(floorY - this.catY) > 2 ? floorY : this.catY + (floorY - this.catY) * Math.min(1, dt * 16);
    this.cat.root.position.set(c.x, this.catY + c.z, c.y);
    this.cat.root.rotation.y = -c.heading;
    // nose up against the wall while climbing a pipe
    this.tilt += ((c.climb >= 0 ? 1.1 : 0) - this.tilt) * Math.min(1, dt * 12);
    this.cat.root.rotation.z = this.tilt;
    P.animate(this.cat, c.phase * 1.1, c.climb >= 0 || c.mantle ? 0.8 : Math.min(1, c.speed / 6), t);
    // standing still for a while the cat sits, washes a paw, then lies down
    const ps = this.pose, ease = Math.min(1, dt * 6);
    ps.sit += ((c.idle > 2.5 && c.idle < 16 ? 1 : 0) - ps.sit) * ease;
    ps.groom += ((c.idle > 6 && c.idle < 10 ? 1 : 0) - ps.groom) * ease;
    ps.lie += ((c.idle > 16 ? 1 : 0) - ps.lie) * Math.min(1, dt * 3);
    ps.air += ((c.grounded ? 0 : 1) - ps.air) * Math.min(1, dt * 14);
    ps.up = c.vz > 0;
    P.posePet(this.cat, ps, t);
    this.cat.root.children[1].position.y = 0.03 + (floorUnder(g, c.x, c.y, c.z) - c.z) / 1.7; // the shadow stays on what is below
    this.cat.root.children[1].visible = c.climb < 0;
    // a small arrow over the nearest pipe the cat could climb
    {
      let best = -1, bd = 7;
      if (c.climb < 0 && c.z < 1.2) {
        for (const k of climbsNear(g.world, c.x, c.y, 7)) {
          const cl = roofsOf(g.world).climbs[k];
          const d = Math.hypot(cl.x - c.x, cl.y - c.y);
          if (d < bd) { bd = d; best = k; }
        }
      }
      this.climbHint.visible = best >= 0;
      if (best >= 0) {
        const cl = roofsOf(g.world).climbs[best];
        this.climbHint.position.set(cl.x + cl.nx * 0.35, cl.bottom + 1.6 + Math.sin(t * 3) * 0.12, cl.y + cl.ny * 0.35);
        this.climbHint.rotation.y = t * 1.5;
      }
    }
    this.cat.root.visible = c.inv <= 0 || Math.floor(t * 12) % 2 === 0;

    // dogs
    g.dogs.forEach((d, i) => {
      const o = this.dogs[i];
      const mx = d.x - o.px, my = d.y - o.py;
      const moving = Math.hypot(mx, my) > 0.002;
      if (moving) o.h = Math.atan2(my, mx);
      o.px = d.x;
      o.py = d.y;
      o.a.root.position.set(d.x, this.gnd(d.x, d.y), d.y);
      o.a.root.rotation.y = -o.h;
      P.lieDown(o.a, d.st === 'sleep');
      P.animate(o.a, d.phase, moving ? (d.st === 'chase' ? 1 : 0.6) : 0, t + i);
      o.alert.visible = d.st === 'chase';
      o.alert.rotation.y = t * 4;
    });

    // kittens
    g.kittens.forEach((k, i) => {
      const o = this.kittens[i];
      const mx = k.x - o.px, my = k.y - o.py;
      const moving = Math.hypot(mx, my) > 0.002;
      if (moving) o.h = Math.atan2(my, mx);
      o.px = k.x;
      o.py = k.y;
      o.a.root.visible = k.state !== 'hidden';
      o.a.root.position.set(k.x, this.gnd(k.x, k.y) + (k.z ?? 0) + (k.state === 'wait' ? Math.abs(Math.sin(t * 3 + i)) * 0.15 : 0), k.y);
      o.a.root.rotation.y = -o.h;
      P.animate(o.a, k.phase * 1.4, moving ? 1 : 0, t + i * 2);
    });

    // neighbours turn toward the cat
    g.friends.forEach((f, i) => {
      const o = this.friends[i];
      const want = Math.atan2(c.y - f.y, c.x - f.x);
      if (Math.hypot(c.x - f.x, c.y - f.y) < 12) {
        let dh = want - o.h;
        dh = Math.atan2(Math.sin(dh), Math.cos(dh));
        o.h += dh * Math.min(1, dt * 3);
      }
      o.root.rotation.y = -o.h;
      H.drive(o, dt, 0, f.prog > 0 && !f.done);
      o.marker.visible = !f.done;
      o.marker.position.y = 2.15 + Math.sin(t * 3 + i) * 0.08;
      o.marker.rotation.y = t * 2;
      o.marker.scale.setScalar(1 + f.prog * 0.8);
    });

    g.fish.forEach((f, i) => {
      const o = this.fish[i];
      o.root.visible = !f.got && !f.hidden;
      o.root.position.y = this.gnd(f.x, f.y) + (f.z ?? 0);
      o.fish.position.y = 0.6 + Math.sin(t * 2.5 + f.bob) * 0.12;
      o.fish.rotation.y = t * 1.6 + f.bob;
      o.ring.scale.setScalar(1 + Math.sin(t * 3 + f.bob) * 0.08);
    });

    g.cars.forEach((car, i) => {
      const o = this.cars[i];
      o.position.set(car.x, this.gnd(car.x, car.y), car.y);
      o.rotation.y = -Math.atan2(car.hy, car.hx);
    });

    // people out on the streets: rough models far off, the fine ones close by
    const cam = this.camera.position;
    g.walkers.forEach((w, i) => {
      const o = this.walkers[i];
      const far = Math.hypot(w.x - cam.x, w.y - cam.z);
      o.root.visible = far < 140;
      if (!o.root.visible) return;
      H.setNear(o, far < 25);
      o.root.position.set(w.x, this.gnd(w.x, w.y), w.y);
      let dh = w.heading - o.h;
      dh = Math.atan2(Math.sin(dh), Math.cos(dh));
      o.h += dh * Math.min(1, dt * 8);
      o.root.rotation.y = -o.h;
      if (w.st !== o.st) {
        if (w.st === 'feed') H.gesture(o, 'PickUp_Table'); // bends down to leave the bowl
        if (o.st === 'chase' && w.done) H.gesture(o, 'Yes');
        o.st = w.st;
      }
      const speed = !w.moving ? 0 : w.st === 'chase' ? 3.6 : w.st === 'back' ? 1.6 : w.speed;
      H.drive(o, dt, speed, w.st === 'watch' || w.st === 'shoo');
    });
    while (this.treats.length < g.treats.length) {
      const b = P.makeBowl();
      const tr = g.treats[this.treats.length];
      b.position.set(tr.x, this.gnd(tr.x, tr.y), tr.y);
      this.dynamic.add(b);
      this.treats.push(b);
    }
    g.treats.forEach((tr, i) => { this.treats[i].visible = !tr.got; });

    // baskets: down at jumping height until the errand is done, then pulled up to the window
    g.baskets.forEach((b, i) => {
      const o = this.baskets[i];
      const g0 = heightAt(g.world, b.x, b.y);
      const low = g0 + BASKET_Z;
      const k = b.st === 'done' ? Math.min(1, b.t / 2.5) : 0;
      const y = low + (o.top - 0.35 - low) * (k * k * (3 - 2 * k));
      o.basket.position.set(b.x, y + Math.sin(t * 1.3 + i) * 0.02, b.y);
      o.basket.rotation.z = Math.sin(t * 1.1 + i) * 0.04;
      const top = o.top + 0.1, bottom = y + 0.27;
      o.rope.position.set(b.x, (top + bottom) / 2, b.y);
      o.rope.scale.y = Math.max(0.05, top - bottom);
      o.item.visible = b.st === 'wait' || b.st === 'asked';
      o.item.rotation.y = t * 0.8;
      // a gold marker over what to fetch, then over the basket
      o.mark.visible = b.st === 'asked' || b.st === 'carried';
      const mx = b.st === 'carried' ? b.x : b.item.x, my = b.st === 'carried' ? b.y : b.item.y;
      o.mark.position.set(mx, (b.st === 'carried' ? y + 0.75 : this.gnd(mx, my) + 0.85) + Math.sin(t * 3) * 0.08, my);
      o.mark.rotation.y = t * 2;
      H.setNear(o.who, Math.hypot(b.x - cam.x, b.y - cam.z) < 25);
      H.drive(o.who, dt, 0, b.st === 'asked' || (b.st === 'done' && b.t < 3));
    });
    // the errand in the cat's mouth
    if (c.carry >= 0 && !this.mouth) {
      this.mouth = P.makeErrand(g.baskets[c.carry].want);
      this.mouth.children[this.mouth.children.length - 1].visible = false; // no shadow in the air
      this.mouth.scale.setScalar(0.4);
      this.mouth.position.set(0.1, -0.075, 0);
      this.mouth.rotation.y = Math.PI / 2;
      this.cat.head.add(this.mouth);
    } else if (c.carry < 0 && this.mouth) {
      this.cat.head.remove(this.mouth);
      this.mouth = null;
    }

    // people in the story turn toward the cat; the one you need now wears a gold marker
    const st = g.story;
    const step = st && !st.done ? st.def.steps[st.i] : null;
    st?.npcs.forEach((n, i) => {
      const o = this.npcs[i];
      if (Math.hypot(c.x - n.x, c.y - n.y) < 14) {
        let dh = Math.atan2(c.y - n.y, c.x - n.x) - o.h;
        dh = Math.atan2(Math.sin(dh), Math.cos(dh));
        o.h += dh * Math.min(1, dt * 3);
      }
      o.root.rotation.y = -o.h;
      H.setNear(o, Math.hypot(n.x - cam.x, n.y - cam.z) < 25);
      H.drive(o, dt, 0, Math.hypot(c.x - n.x, c.y - n.y) < 4);
      o.marker.visible = !!step && (step.kind === 'talk' || step.kind === 'deliver') && step.npc?.name === n.name;
      o.marker.position.y = 2.15 + Math.sin(t * 3 + i) * 0.08;
      o.marker.rotation.y = t * 2;
    });
    if (this.ribbon && st?.ribbon) {
      this.ribbon.visible = !st.ribbon.got;
      this.ribbon.children[0].rotation.y = t * 1.5;
      this.ribbon.children[0].position.y = 0.45 + Math.sin(t * 2.5) * 0.08;
    }

    if (this.nest) this.nest.children[2].visible = !g.story || g.kittens.some((k) => k.state === 'follow');
    const tg = nextTarget(g);
    this.beacon.visible = !!tg && !g.over && hintOn(g);
    if (tg) this.beacon.position.set(tg.x, this.gnd(tg.x, tg.y), tg.y);

    for (const f of this.boats) {
      f.t += dt * f.speed;
      const k = (Math.sin(f.t * Math.PI) + 1) / 2;
      const x = f.ax + (f.bx - f.ax) * k, z = f.az + (f.bz - f.az) * k;
      const v = Math.cos(f.t * Math.PI), dir = v >= 0 ? 1 : -1;
      const yaw = -Math.atan2((f.bz - f.az) * dir, (f.bx - f.ax) * dir);
      f.g.position.set(x, Math.sin(t * 0.8 + f.bob) * 0.08 * Math.sqrt(f.len / 10), z);
      f.g.rotation.y = yaw;
      f.g.rotation.x = Math.sin(t * 0.6 + f.bob) * 0.015;
      // the foam trail grows with speed and fades when the boat turns round at the end of its lane
      const sp = Math.abs(v);
      f.wake.visible = sp > 0.05;
      f.wake.position.set(x, 0.09, z);
      f.wake.rotation.y = yaw;
      f.wake.scale.set(f.len * (1.2 + 2.8 * sp), 1, f.beam * 3.2);
    }
    // the sea slowly drifts
    const wm = (materials().water as THREE.MeshPhongMaterial).map;
    if (wm) wm.offset.set((t * 0.011) % 1, (t * 0.006) % 1);
    for (const gl of this.gulls) {
      gl.a += dt * gl.s;
      gl.g.root.position.set(c.x + Math.cos(gl.a) * gl.r, this.catY + gl.y + Math.sin(t + gl.r) * 1.5, c.y + Math.sin(gl.a) * gl.r);
      gl.g.root.rotation.y = -(gl.a + (gl.s > 0 ? Math.PI / 2 : -Math.PI / 2));
      gl.g.root.rotation.x = gl.s > 0 ? -0.25 : 0.25;
      const flap = Math.sin(t * 7 + gl.r) * 0.5;
      gl.g.wings[0].rotation.x = -flap;
      gl.g.wings[1].rotation.x = flap;
    }

    if (this.lights) {
      const { list, mesh } = this.lights;
      const col = new THREE.Color();
      const OFF = ['#3a1512', '#3a2e10', '#10301a'], ON = ['#ff3b2f', '#ffc21f', '#3dff7a'];
      list.forEach((l, i) => {
        const st = lightState(l.group, g.t);
        const lit = st === 'r' ? 0 : st === 'y' ? 1 : 2;
        for (let k = 0; k < 3; k++) mesh.setColorAt(i * 3 + k, col.set(k === lit ? ON[k] : OFF[k]));
      });
      if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
    }

    // the sun's shadow square moves with the cat, in whole texels so shadow edges do not crawl
    {
      const tx = Math.round(c.x / 2) * 2, tz = Math.round(c.y / 2) * 2, ty = this.catY;
      this.sun.target.position.set(tx, ty, tz);
      this.sun.position.set(tx + SUN.x * 150, ty + SUN.y * 150, tz + SUN.z * 150);
      this.sun.target.updateMatrixWorld();
    }

    // the camera turns only when the player drags it: walking never swings it around
    const want = this.cam.dist * this.zoom;
    // pull in when a building is in the way
    const back = [-Math.cos(this.cam.yaw), -Math.sin(this.cam.yaw)];
    let free = want;
    const w = g.world;
    const eye = this.catY + 0.6 + c.z;
    for (let s = 0.8; s < want * Math.cos(this.cam.pitch); s += 0.4) {
      const sx = c.x + back[0] * s, sy = c.y + back[1] * s;
      // a building is in the way only where it stands taller than the line to the camera
      if (topAt(w, sx, sy, false) > eye + s * Math.tan(this.cam.pitch) - 0.2 && !this.isWaterAt(sx, sy)) {
        free = Math.max(2.6, s - 0.4) / Math.cos(this.cam.pitch);
        break;
      }
    }
    this.dist += (Math.min(want, free) - this.dist) * Math.min(1, dt * (free < this.dist ? 12 : 3));
    const d = this.dist;
    const tx = c.x, ty = this.catY + 0.6 + c.z * (c.z > 2 ? 1 : 0.8), tz = c.y;
    this.camera.position.set(
      tx + back[0] * d * Math.cos(this.cam.pitch),
      ty + d * Math.sin(this.cam.pitch) + 0.6,
      tz + back[1] * d * Math.cos(this.cam.pitch),
    );
    // never under the ground when the street climbs behind the cat
    const camFloor = heightAt(w, this.camera.position.x, this.camera.position.z) + 0.8;
    if (this.camera.position.y < camFloor) this.camera.position.y = camFloor;
    // look a little past the cat so the street ahead and the sky fill the screen
    const ahead = 3.5 * (1 - Math.min(1, (this.cam.pitch - 0.2) * 1.4));
    this.camera.lookAt(tx - back[0] * ahead, ty + 0.9, tz - back[1] * ahead);
    const m = this.map;
    m.k += ((m.on ? 1 : 0) - m.k) * Math.min(1, dt * 4);
    if (m.k > 0.001) {
      const e = m.k * m.k * (3 - 2 * m.k);
      const from = this.camera.position.clone();
      const look = new THREE.Vector3(tx - back[0] * ahead, ty + 0.9, tz - back[1] * ahead);
      this.camera.position.lerpVectors(from, new THREE.Vector3(m.x, m.h, m.z + m.h * 0.28), e);
      this.camera.lookAt(look.lerp(new THREE.Vector3(m.x, 0, m.z), e));
      const fog = this.scene.fog as THREE.Fog;
      fog.near = 70 + e * 400;
      fog.far = 340 + e * 1400;
    }
    if (this.debugCam) {
      const [x, y, z, lx, ly, lz] = this.debugCam;
      this.camera.position.set(x, y, z);
      this.camera.lookAt(lx, ly, lz);
    }
    const cp = this.camera.position, all = this.map.k > 0.01;
    for (const b of this.culled) b.o.visible = all || Math.hypot(b.x - cp.x, b.z - cp.z) - b.r < b.reach;
    this.skyMesh.position.copy(this.camera.position);
    this.skylineMesh.position.set(this.camera.position.x, 55, this.camera.position.z);
  }

  setMap(on: boolean) {
    const g = this.game;
    if (on && g) {
      this.map.x = g.cat.x;
      this.map.z = g.cat.y;
    }
    this.map.on = on;
  }
  mapDrag(dx: number, dy: number, screenH: number) {
    const k = (this.map.h * 1.3) / screenH; // metres per point, roughly
    const w = this.game!.world;
    this.map.x = Math.max(0, Math.min(w.w, this.map.x - dx * k));
    this.map.z = Math.max(0, Math.min(w.h, this.map.z - dy * k));
  }
  mapZoom(f: number) {
    this.map.h = Math.max(45, Math.min(520, this.map.h * f));
  }
  // Pins for the map, in screen points: the cat, the goal, the story's people and places, the dogs.
  // What people are saying, at their heads on the screen.
  bubbles(W: number, H: number) {
    const g = this.game;
    if (!g || !g.says.length) return [];
    const v = new THREE.Vector3();
    const out: { x: number; y: number; text: string; a: number }[] = [];
    for (const q of g.says) {
      if (Math.hypot(q.x - this.camera.position.x, q.y - this.camera.position.z) > 30) continue;
      v.set(q.x, this.gnd(q.x, q.y) + 2.05, q.y).project(this.camera);
      if (v.z > 1 || Math.abs(v.x) > 1.1 || Math.abs(v.y) > 1.1) continue;
      out.push({ x: ((v.x + 1) / 2) * W, y: ((1 - v.y) / 2) * H, text: q.text, a: Math.min(1, (2.6 - q.t) * 3) });
    }
    return out;
  }

  mapPins(W: number, H: number) {
    const g = this.game;
    if (!g) return [];
    const v = new THREE.Vector3();
    const out: { x: number; y: number; kind: 'cat' | 'goal' | 'npc' | 'card' | 'unknown' | 'dog' | 'place'; label: string }[] = [];
    const put = (x: number, y: number, kind: (typeof out)[number]['kind'], label: string) => {
      v.set(x, this.gnd(x, y), y).project(this.camera);
      if (v.z > 1 || Math.abs(v.x) > 1.05 || Math.abs(v.y) > 1.05) return;
      out.push({ x: ((v.x + 1) / 2) * W, y: ((1 - v.y) / 2) * H, kind, label });
    };
    const st = g.story;
    if (st) {
      st.def.steps.forEach((s, i) => {
        if (!s.card) return;
        const found = st.cards.includes(s.card);
        if (found || i <= st.i) put(st.targets[i].x, st.targets[i].y, found ? 'card' : 'place', CARDS[s.card]?.title ?? '');
      });
      for (const s of st.side) put(s.x, s.y, s.found ? 'card' : 'unknown', s.found ? CARDS[s.card]?.title ?? '' : '?');
      const seen = new Set<string>();
      const tgn = nextTarget(g);
      for (const n of st.npcs) {
        if (seen.has(n.name)) continue;
        seen.add(n.name);
        // the person you are looking for wears the goal colour instead of a second pin on top
        put(n.x, n.y, tgn && Math.hypot(tgn.x - n.x, tgn.y - n.y) < 2 ? 'goal' : 'npc', n.name);
      }
    } else for (const l of g.landmarks) put(l.tx, l.ty, l.found ? 'card' : 'unknown', l.found ? l.label : '?');
    for (const d of g.dogs) put(d.x, d.y, 'dog', '');
    const tg = nextTarget(g);
    if (tg && st && !st.npcs.some((n) => Math.hypot(tg.x - n.x, tg.y - n.y) < 2)) put(tg.x, tg.y, 'goal', tg.label);
    put(g.cat.x, g.cat.y, 'cat', '');
    return out;
  }

  private waterCache = new Map<number, boolean>();
  private isWaterAt(x: number, y: number) {
    const key = Math.floor(y) * 100000 + Math.floor(x);
    let v = this.waterCache.get(key);
    if (v === undefined) {
      const data = this.game!.world.data;
      const { size, cols, rows, cells } = data.ground;
      const ci = Math.min(rows - 1, Math.max(0, Math.floor(y / size))) * cols + Math.min(cols - 1, Math.max(0, Math.floor(x / size)));
      const polys = cells[ci]?.water ?? [];
      v = polys.some((rings) => pointIn(x, y, rings[0]));
      this.waterCache.set(key, v);
    }
    return v;
  }

  // Direction to the next goal relative to where the camera looks: 0 = straight ahead, radians clockwise.
  targetBearing() {
    const g = this.game;
    const tg = g && nextTarget(g);
    if (!g || !tg) return null;
    const a = Math.atan2(tg.y - g.cat.y, tg.x - g.cat.x) - this.cam.yaw;
    return { angle: Math.atan2(Math.sin(a), Math.cos(a)), dist: Math.hypot(tg.y - g.cat.y, tg.x - g.cat.x), label: tg.label };
  }
}

function pointIn(x: number, y: number, r: number[]) {
  let c = false;
  for (let i = 0, j = r.length - 2; i < r.length; j = i, i += 2) {
    const yi = r[i + 1], yj = r[j + 1];
    if (yi > y !== yj > y && x < ((r[j] - r[i]) * (y - yi)) / (yj - yi) + r[i]) c = !c;
  }
  return c;
}
