import { Skia } from '@shopify/react-native-skia';
import type { SkCanvas, SkFont, SkPaint } from '@shopify/react-native-skia';
import type { Game } from './engine';
import { nextTarget } from './engine';
import type { CatSkin } from './levels';
import { Scene, Layer, LAYERS, Bld } from './scene';
import { C, isoX, isoY } from './iso';
import { fill, stroke, drawCat, drawDog, drawPerson, drawFish, drawNest, drawHeart } from './sprites';

export const SPRITE = 0.17; // sprite pixels to metres

const GROUND: Record<Layer, string> = {
  water: '#3b8fc6', green: '#a3cf79', pitch: '#6db457', plaza: '#e4d2ae',
  street: '#c3b294', path: '#e0cfae', steps: '#cdb48a', main: '#5e636b',
};

const groundPaints = {} as Record<Layer, SkPaint>;
function gp(k: Layer) {
  if (!groundPaints[k]) {
    const p = Skia.Paint();
    p.setColor(Skia.Color(GROUND[k]));
    p.setAntiAlias(true);
    groundPaints[k] = p;
  }
  return groundPaints[k];
}

let colorPaint: SkPaint | null = null;
function cp(color: Float32Array | string, alpha: number) {
  if (!colorPaint) {
    colorPaint = Skia.Paint();
    colorPaint.setAntiAlias(true);
  }
  colorPaint.setColor(typeof color === 'string' ? Skia.Color(color) : color);
  colorPaint.setAlphaf(alpha);
  return colorPaint;
}

export interface Camera { x: number; y: number; S: number }
export interface Preview { skin: CatSkin; x: number; y: number; t: number }

type Item = { d: number; k: number; i: number };

function drawBuilding(c: SkCanvas, b: Bld, a: number) {
  c.drawPath(b.dark, cp(b.wallDark, a));
  c.drawPath(b.light, cp(b.wall, a));
  if (b.win) c.drawPath(b.win, cp('#2c3e50', 0.75 * a));
  c.drawPath(b.roof, cp(b.roofC, a));
  c.drawPath(b.edge, stroke('#3b2a20', 0.18, 0.35 * a));
  for (const d of b.domes) {
    const rx = d.r * 1.22, ry = d.r * 0.71;
    // drum, then a lead dome with a light cap and a gold finial
    c.drawOval(Skia.XYWHRect(d.X - rx, d.Y - ry, rx * 2, ry * 2), cp('#cfc6b4', a));
    const top = d.Y - d.r * 0.25;
    const p = Skia.PathBuilder.Make()
      .arcToOval(Skia.XYWHRect(d.X - rx * 0.92, top - d.r * 0.85, rx * 1.84, d.r * 1.7), 180, 180, true)
      .arcToOval(Skia.XYWHRect(d.X - rx * 0.92, top - ry * 0.92, rx * 1.84, ry * 1.84), 0, 180, false).close().build();
    c.drawPath(p, cp('#7f8e9c', a));
    c.drawPath(p, stroke('#55626e', 0.3, a));
    c.drawOval(Skia.XYWHRect(d.X - rx * 0.55, top - d.r * 0.72, rx * 0.6, d.r * 0.32), cp('#b9c6d1', 0.9 * a));
    c.drawLine(d.X, top - d.r * 0.85, d.X, top - d.r * 1.15, stroke('#d4a73a', 0.45, a));
  }
  if (b.cone) {
    const k = b.cone;
    const p = Skia.PathBuilder.Make().moveTo(k.X - k.rx, k.Y).lineTo(k.X, k.Y - k.top).lineTo(k.X + k.rx, k.Y)
      .arcToOval(Skia.XYWHRect(k.X - k.rx, k.Y - k.ry, k.rx * 2, k.ry * 2), 0, 180, false).close().build();
    c.drawPath(p, cp(b.roofC, a));
  }
  for (const m of b.minarets) {
    const w = 1.5;
    c.drawRect(Skia.XYWHRect(m.X - w / 2, m.Y - m.h, w, m.h), cp('#efe9dc', a));
    c.drawRect(Skia.XYWHRect(m.X, m.Y - m.h, w / 2, m.h), cp('#d6cfc0', a));
    c.drawRect(Skia.XYWHRect(m.X - 1.2, m.Y - m.h * 0.78, 2.4, 0.9), cp('#cfc7b6', a));
    const p = Skia.PathBuilder.Make().moveTo(m.X - w / 2, m.Y - m.h).lineTo(m.X, m.Y - m.h - 6).lineTo(m.X + w / 2, m.Y - m.h).close().build();
    c.drawPath(p, cp('#7d8b98', a));
  }
}

function drawTree(c: SkCanvas, X: number, Y: number) {
  c.drawOval(Skia.XYWHRect(X - 2.4, Y - 0.9, 4.8, 1.8), fill('#000000', 0.15));
  c.drawRect(Skia.XYWHRect(X - 0.3, Y - 3, 0.6, 3), fill('#6b4a2b'));
  c.drawCircle(X, Y - 4.2, 2.4, fill('#4f8f3a'));
  c.drawCircle(X - 0.7, Y - 4.9, 1.3, fill('#6fb14f'));
}

function drawCar(c: SkCanvas, x: number, y: number, hx: number, hy: number, color: string) {
  const nx = -hy, ny = hx;
  const L = 2.1, Wd = 0.95;
  const corners = [[L, Wd], [L, -Wd], [-L, -Wd], [-L, Wd]].map(([a, b]) => [x + hx * a + nx * b, y + hy * a + ny * b]);
  c.drawOval(Skia.XYWHRect(isoX(x, y) - 2.6, isoY(x, y) - 1.3, 5.2, 2.6), fill('#000000', 0.2));
  const box = (pts: number[][], z0: number, z1: number, col: string, dark: string) => {
    let a2 = 0;
    for (let i = 0; i < 4; i++) a2 += pts[i][0] * pts[(i + 1) % 4][1] - pts[(i + 1) % 4][0] * pts[i][1];
    const sg = a2 > 0 ? 1 : -1;
    for (let i = 0; i < 4; i++) {
      const [ax, ay] = pts[i], [bx, by] = pts[(i + 1) % 4];
      const ex = bx - ax, ey = by - ay;
      const ox = sg * ey, oy = -sg * ex; // outward normal, same rule as buildings
      if (ox + oy <= 0) continue;
      const p = Skia.PathBuilder.Make().moveTo(isoX(ax, ay), isoY(ax, ay, z0)).lineTo(isoX(bx, by), isoY(bx, by, z0))
        .lineTo(isoX(bx, by), isoY(bx, by, z1)).lineTo(isoX(ax, ay), isoY(ax, ay, z1)).close().build();
      c.drawPath(p, fill(ox - oy > 0 ? col : dark));
    }
    const top = Skia.PathBuilder.Make();
    pts.forEach(([px, py], i) => (i ? top.lineTo(isoX(px, py), isoY(px, py, z1)) : top.moveTo(isoX(px, py), isoY(px, py, z1))));
    c.drawPath(top.close().build(), fill(col));
  };
  box(corners, 0.3, 1.2, color, '#555b63');
  const cab = [[0.9, 0.8], [0.9, -0.8], [-1.2, -0.8], [-1.2, 0.8]].map(([a, b]) => [x + hx * a + nx * b, y + hy * a + ny * b]);
  box(cab, 1.2, 1.9, '#9fc3dc', '#6f8ea6');
}

export function drawWorld(
  c: SkCanvas, scene: Scene, g: Game | null, cam: Camera, vw: number, vh: number, time: number,
  font: SkFont | null, preview?: Preview,
) {
  const S = cam.S;
  const shake = g && g.shake > 0 ? Math.sin(time * 70) * g.shake * 1.2 : 0;
  const CX = isoX(cam.x, cam.y), CY = isoY(cam.x, cam.y);
  const left = CX - vw / 2 / S, right = CX + vw / 2 / S, top = CY - vh / 2 / S, bottom = CY + vh / 2 / S;
  c.drawColor(Skia.Color('#1f5f8f'));
  c.save();
  c.translate(vw / 2, vh / 2);
  c.scale(S, S);
  c.translate(-CX + shake, -CY);
  c.drawPath(scene.land, fill('#f0e6d0'));

  const vis = scene.chunks.filter((k) => k.maxX >= left && k.minX <= right && k.maxY >= top && k.minY <= bottom + 40);
  for (const l of LAYERS) for (const k of vis) if (k.layers[l]) c.drawPath(k.layers[l]!, gp(l));
  if (scene.lanes) c.drawPath(scene.lanes, stroke('#f4f1e8', 0.25, 0.8));

  // Landmark targets glow on the ground.
  if (g) {
    for (const l of g.landmarks) {
      if (l.found) continue;
      const r = 12 + Math.sin(time * 3) * 0.8;
      c.drawOval(Skia.XYWHRect(isoX(l.tx, l.ty) - r * 1.22, isoY(l.tx, l.ty) - r * 0.71, r * 2.44, r * 1.42), stroke('#2fb4ff', 0.5, 0.85));
    }
  }

  // Everything that stands up is sorted back to front.
  const items: Item[] = [];
  const seen = new Set<number>();
  const blds = scene.blds;
  for (const k of vis) {
    for (const i of k.blds) {
      const b = blds[i];
      if (b.maxX < left || b.minX > right || b.maxY < top || b.minY > bottom || seen.has(i)) continue;
      seen.add(i);
      items.push({ d: b.d, k: 0, i });
    }
    for (const i of k.trees) items.push({ d: scene.trees[i] + scene.trees[i + 1], k: 1, i });
  }
  // The neighbourhood just below the screen still sends tall buildings up into it.
  for (const k of scene.chunks) {
    if (vis.includes(k) || k.maxX < left || k.minX > right || k.minY > bottom + 80 || k.maxY < top) continue;
    for (const i of k.blds) {
      const b = blds[i];
      if (seen.has(i) || b.maxX < left || b.minX > right || b.minY > bottom || b.maxY < top) continue;
      seen.add(i);
      items.push({ d: b.d, k: 0, i });
    }
  }

  let catX = 0, catY = 0, catD = 0;
  if (g) {
    const cat = g.cat;
    catX = isoX(cat.x, cat.y);
    catY = isoY(cat.x, cat.y);
    catD = cat.x + cat.y;
    items.push({ d: catD, k: 2, i: 0 });
    g.fish.forEach((f, i) => !f.got && items.push({ d: f.x + f.y, k: 3, i }));
    g.friends.forEach((f, i) => items.push({ d: f.x + f.y, k: 4, i }));
    g.kittens.forEach((f, i) => items.push({ d: f.x + f.y, k: 5, i }));
    g.dogs.forEach((f, i) => items.push({ d: f.x + f.y, k: 6, i }));
    g.cars.forEach((f, i) => items.push({ d: f.x + f.y, k: 7, i }));
    if (g.nest) items.push({ d: g.nest.x + g.nest.y - 0.5, k: 8, i: 0 });
  } else if (preview) {
    catX = isoX(preview.x, preview.y);
    catY = isoY(preview.x, preview.y);
    catD = preview.x + preview.y;
    items.push({ d: catD, k: 2, i: 0 });
  }
  items.sort((a, b) => a.d - b.d);

  const sprite = (X: number, Y: number, face: number, draw: () => void) => {
    c.save();
    c.translate(X, Y);
    c.scale(face * SPRITE, SPRITE);
    draw();
    c.restore();
  };

  for (const it of items) {
    if (it.k === 0) {
      const b = blds[it.i];
      const covers = b.d > catD && catX > b.minX && catX < b.maxX && catY - 3 > b.minY && catY < b.maxY + 1;
      drawBuilding(c, b, covers ? 0.35 : 1);
    } else if (it.k === 1) {
      const x = scene.trees[it.i], y = scene.trees[it.i + 1];
      drawTree(c, isoX(x, y), isoY(x, y));
    } else if (it.k === 2) {
      if (g) {
        const cat = g.cat;
        if (cat.inv > 0 && Math.floor(time * 12) % 2 === 0) continue;
        sprite(catX, catY, cat.face, () => drawCat(c, cat.skin, cat.phase, cat.moving));
      } else if (preview) {
        sprite(catX, catY, 1, () => drawCat(c, preview.skin, preview.t * 6, true));
      }
    } else if (g && it.k === 3) {
      const f = g.fish[it.i];
      sprite(isoX(f.x, f.y), isoY(f.x, f.y), 1, () => drawFish(c, time + f.bob));
    } else if (g && it.k === 4) {
      const f = g.friends[it.i];
      const X = isoX(f.x, f.y), Y = isoY(f.x, f.y);
      sprite(X, Y, f.face, () => drawPerson(c, f.type));
      if (f.done) drawHeart(c, X, Y - 7 + Math.sin(time * 3) * 0.3, 0.8);
      else if (f.prog > 0) {
        c.drawOval(Skia.XYWHRect(X - 1.2, Y - 8.4, 2.4, 2.4), stroke('#ffffff', 0.35, 0.4));
        c.drawPath(Skia.PathBuilder.Make().addArc(Skia.XYWHRect(X - 1.2, Y - 8.4, 2.4, 2.4), -90, 360 * f.prog).build(), stroke('#ff5d8f', 0.4));
      }
    } else if (g && it.k === 5) {
      const k = g.kittens[it.i];
      c.save();
      c.translate(isoX(k.x, k.y), isoY(k.x, k.y));
      c.scale(k.face * SPRITE * 0.6, SPRITE * 0.6);
      drawCat(c, k.skin, k.phase, k.state === 'follow', k.state !== 'follow');
      c.restore();
    } else if (g && it.k === 6) {
      const d = g.dogs[it.i];
      sprite(isoX(d.x, d.y), isoY(d.x, d.y), d.face, () => drawDog(c, d.phase, d.st === 'sleep'));
    } else if (g && it.k === 7) {
      const car = g.cars[it.i];
      drawCar(c, car.x, car.y, car.hx, car.hy, car.color);
    } else if (g && it.k === 8 && g.nest) {
      sprite(isoX(g.nest.x, g.nest.y), isoY(g.nest.x, g.nest.y), 1, () => drawNest(c));
    }
  }
  c.restore();

  // ---- screen-space labels
  const toScreen = (x: number, y: number, z = 0): [number, number] =>
    [(isoX(x, y) - CX + shake) * S + vw / 2, (isoY(x, y, z) - CY) * S + vh / 2];
  if (!g || !font) return;
  const label = (text: string, sx: number, sy: number, bg: string, fg = '#ffffff') => {
    const w = font.measureText(text).width;
    const h = font.getSize();
    c.drawRRect(Skia.RRectXY(Skia.XYWHRect(sx - w / 2 - 8, sy - h - 4, w + 16, h + 10), 9, 9), fill(bg, 0.92));
    c.drawText(text, sx - w / 2, sy, fill(fg), font);
  };
  for (const l of g.landmarks) {
    if (l.found) continue;
    const [sx, sy] = toScreen(l.x, l.y, 22);
    if (sx > -100 && sx < vw + 100 && sy > -40 && sy < vh + 40) label(l.label, sx, sy, '#0b2236');
  }
  for (const d of g.dogs) {
    const [sx, sy] = toScreen(d.x, d.y, 4.5);
    if (d.st === 'sleep') label('z z', sx, sy, '#ffffff', '#0b2236');
    else if (d.st === 'chase') label('!', sx, sy, '#e63946');
  }
  for (const f of g.floaters) {
    const [sx, sy] = toScreen(f.x, f.y, 4 + f.t * 5);
    const w = font.measureText(f.text).width;
    c.drawText(f.text, sx - w / 2, sy, fill(f.color, Math.max(0, 1 - f.t / 1.2)), font);
  }
  // Arrow at the screen edge toward the next thing to do.
  const tgt = nextTarget(g);
  if (tgt) {
    const [sx, sy] = toScreen(tgt.x, tgt.y);
    const m = 46;
    if (sx < m || sx > vw - m || sy < m + 90 || sy > vh - m - 120) {
      const cx = vw / 2, cy = vh / 2;
      const dx = sx - cx, dy = sy - cy;
      const k = Math.min((vw / 2 - m) / Math.abs(dx || 1), (vh / 2 - m - 110) / Math.abs(dy || 1));
      const ax = cx + dx * k, ay = cy + dy * k;
      const ang = Math.atan2(dy, dx);
      c.save();
      c.translate(ax, ay);
      c.drawCircle(0, 0, 19, fill('#0b2236', 0.85));
      c.rotate((ang * 180) / Math.PI, 0, 0);
      c.drawPath(Skia.PathBuilder.Make().moveTo(12, 0).lineTo(-6, -8).lineTo(-2, 0).lineTo(-6, 8).close().build(), fill('#f4a63a'));
      c.restore();
      const dist = Math.round(Math.hypot(tgt.x - g.cat.x, tgt.y - g.cat.y));
      const txt = `${tgt.label} ${dist} m`;
      const w = font.measureText(txt).width;
      const lx = Math.max(w / 2 + 10, Math.min(vw - w / 2 - 10, ax));
      label(txt, lx, ay + (ay > cy ? -30 : 44), '#0b2236', '#f4a63a');
    }
  }
}

export { C };
