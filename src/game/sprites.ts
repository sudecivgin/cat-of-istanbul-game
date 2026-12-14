import { Skia, PaintStyle, StrokeCap } from '@shopify/react-native-skia';
import type { SkCanvas, SkPaint } from '@shopify/react-native-skia';
import type { CatSkin } from './levels';
import type { FriendType } from './engine';

// Sprites are drawn in small "sprite pixels" around the feet, facing right.
const fills = new Map<string, SkPaint>();
const strokes = new Map<string, SkPaint>();

export function fill(color: string, alpha = 1) {
  const key = color + alpha;
  let p = fills.get(key);
  if (!p) {
    p = Skia.Paint();
    p.setAntiAlias(true);
    p.setColor(Skia.Color(color));
    if (alpha < 1) p.setAlphaf(alpha);
    fills.set(key, p);
  }
  return p;
}

export function stroke(color: string, width: number, alpha = 1) {
  const key = `${color}|${width}|${alpha}`;
  let p = strokes.get(key);
  if (!p) {
    p = Skia.Paint();
    p.setAntiAlias(true);
    p.setColor(Skia.Color(color));
    p.setStyle(PaintStyle.Stroke);
    p.setStrokeWidth(width);
    p.setStrokeCap(StrokeCap.Round);
    if (alpha < 1) p.setAlphaf(alpha);
    strokes.set(key, p);
  }
  return p;
}

const R = (x: number, y: number, w: number, h: number) => Skia.XYWHRect(x, y, w, h);
const oval = (c: SkCanvas, x: number, y: number, rx: number, ry: number, p: SkPaint) => c.drawOval(R(x - rx, y - ry, rx * 2, ry * 2), p);
const poly = (c: SkCanvas, pts: number[], p: SkPaint) => {
  const b = Skia.PathBuilder.Make().moveTo(pts[0], pts[1]);
  for (let i = 2; i < pts.length; i += 2) b.lineTo(pts[i], pts[i + 1]);
  c.drawPath(b.close().build(), p);
};

export function shadow(c: SkCanvas, rx: number, ry = rx * 0.32) {
  oval(c, 0, 0, rx, ry, fill('#000000', 0.2));
}

export function drawCat(c: SkCanvas, s: CatSkin, phase: number, moving: boolean, sitting = false) {
  shadow(c, 13);
  const tw = Math.sin(phase * 0.45) * 4;
  const body = fill(s.body);
  c.drawPath(Skia.PathBuilder.Make().moveTo(-10, -9).quadTo(-22, -12 + tw, -17, -23 + tw).build(), stroke(s.body, 4));
  if (sitting) {
    oval(c, -1, -10, 10, 10, body);
    oval(c, 1, -7, 6, 6, fill(s.belly));
  } else {
    const lp = moving ? Math.sin(phase) * 2.5 : 0;
    const leg = fill(s.dark);
    [-8, -4, 5, 9].forEach((x, i) => c.drawRect(R(x + (i % 2 ? lp : -lp), -6, 3, 6), leg));
    oval(c, 0, -10, 12, 7, body);
    oval(c, 1, -7, 7, 3.4, fill(s.belly));
    if (s.stripes) {
      const st = stroke(s.dark, 1.6);
      [-6, -2, 2].forEach((x) => c.drawLine(x, -16, x + 1, -11, st));
    }
  }
  const hx = sitting ? 4 : 11, hy = sitting ? -22 : -18;
  c.drawCircle(hx, hy, 7.5, body);
  poly(c, [hx - 5, hy - 4, hx - 3.5, hy - 12, hx + 0.5, hy - 6], body);
  poly(c, [hx + 1, hy - 6, hx + 5, hy - 12, hx + 6.5, hy - 3], body);
  poly(c, [hx - 3.8, hy - 5, hx - 3, hy - 9.5, hx - 0.8, hy - 6], fill('#f0a3a3'));
  c.drawCircle(hx + 2.2, hy - 1, 1.5, fill(s.eye));
  c.drawCircle(hx + 5.8, hy - 1, 1.5, fill(s.eye2 ?? s.eye));
  c.drawCircle(hx + 2.4, hy - 1, 0.7, fill('#111111'));
  c.drawCircle(hx + 6, hy - 1, 0.7, fill('#111111'));
  c.drawCircle(hx + 7.4, hy + 1.6, 0.9, fill('#e07a8a'));
}

export function drawDog(c: SkCanvas, phase: number, sleeping: boolean) {
  const fur = fill('#a0703f'), dark = fill('#6b4423'), muzzle = fill('#c89a64');
  if (sleeping) {
    shadow(c, 18);
    oval(c, 0, -6, 17, 6.5, fur);
    c.drawCircle(15, -6, 7, fur);
    oval(c, 21, -5, 5, 3.5, muzzle);
    oval(c, 12, -4, 3.5, 6, dark);
    c.drawLine(13, -8, 17, -8, stroke('#3a2614', 1));
    return;
  }
  shadow(c, 17);
  const lp = Math.sin(phase) * 3;
  [-11, -6, 7, 12].forEach((x, i) => c.drawRect(R(x + (i % 2 ? lp : -lp), -9, 4, 9), dark));
  c.drawPath(Skia.PathBuilder.Make().moveTo(-14, -16).quadTo(-22, -22 + Math.sin(phase * 2) * 3, -19, -29).build(), stroke('#a0703f', 4));
  oval(c, 0, -15, 16, 7.5, fur);
  c.drawCircle(16, -22, 8, fur);
  oval(c, 22, -20, 6, 4, muzzle);
  c.drawCircle(26.5, -21, 1.6, fill('#222222'));
  oval(c, 11.5, -20, 3.5, 7, dark);
  c.drawCircle(18, -24, 1.4, fill('#222222'));
}

const OUTFIT: Record<FriendType, { body: string; extra: string }> = {
  teyze: { body: '#7b4f9e', extra: '#c23b5a' },
  abla: { body: '#d98b3a', extra: '#3e5f8f' },
  simitci: { body: '#e8e3d8', extra: '#8a5a2b' },
  balikci: { body: '#2f6690', extra: '#f2c14e' },
  amca: { body: '#6c757d', extra: '#3d3d3d' },
  cocuk: { body: '#ff8c42', extra: '#3a86ff' },
};

export function drawPerson(c: SkCanvas, type: FriendType) {
  const o = OUTFIT[type];
  const k = type === 'cocuk' ? 0.75 : 1;
  c.save();
  c.scale(k, k);
  shadow(c, 9);
  const skin = fill('#e9b48a');
  c.drawRect(R(-5, -10, 4, 10), fill('#2b2d42'));
  c.drawRect(R(1, -10, 4, 10), fill('#2b2d42'));
  c.drawRRect(Skia.RRectXY(R(-7, -32, 14, 24), 5, 5), fill(o.body));
  c.drawCircle(0, -38, 6.5, skin);
  if (type === 'teyze') {
    c.drawCircle(0, -39, 7.4, fill(o.extra));
    c.drawCircle(1.6, -37, 4.8, skin);
    c.drawRRect(Skia.RRectXY(R(-7, -33, 14, 6), 3, 3), fill(o.extra));
  } else if (type === 'simitci') {
    oval(c, 0, -46.5, 11, 2.6, fill(o.extra));
    const ring = stroke('#c98a3a', 1.8);
    [-6, 0, 6].forEach((x) => oval(c, x, -48.5, 2.6, 1.6, ring));
  } else if (type === 'balikci') {
    c.drawRect(R(-6.5, -45, 13, 4), fill(o.extra));
    c.drawLine(6, -24, 22, -50, stroke('#5a4632', 1.2));
  } else if (type === 'amca') {
    c.drawRect(R(-7, -45, 14, 4), fill(o.extra));
    c.drawLine(-1, -35.5, 4, -35.5, stroke('#555555', 1.6));
  } else {
    c.drawCircle(0, -42, 5, fill('#3b2a20'));
  }
  c.drawCircle(2.5, -38.5, 0.9, fill('#222222'));
  c.restore();
}

export function drawFish(c: SkCanvas, t: number) {
  shadow(c, 6, 2);
  const y = -6 + Math.sin(t * 3) * 1.6;
  oval(c, 0, y, 6.5, 3.6, fill('#7fa8c9'));
  poly(c, [5, y, 10, y - 4, 10, y + 4], fill('#5d87ab'));
  c.drawCircle(-3.5, y - 0.8, 0.9, fill('#10263a'));
  c.drawCircle(-1 + Math.sin(t * 5) * 2, y - 2, 0.8, fill('#ffffff', 0.9));
}

export function drawNest(c: SkCanvas) {
  shadow(c, 15);
  poly(c, [-13, -12, 13, -12, 13, 0, -13, 0], fill('#b98a52'));
  poly(c, [-13, -12, -7, -17, 18, -17, 13, -12], fill('#8e6538'));
  poly(c, [13, -12, 18, -17, 18, -5, 13, 0], fill('#a17444'));
  oval(c, 2, -14, 9, 2.4, fill('#d64545'));
}

export function drawHeart(c: SkCanvas, x: number, y: number, s: number, color = '#ff5d8f') {
  const b = Skia.PathBuilder.Make().moveTo(x, y + s * 0.9)
    .cubicTo(x - s * 1.4, y, x - s * 0.6, y - s * 1.1, x, y - s * 0.35)
    .cubicTo(x + s * 0.6, y - s * 1.1, x + s * 1.4, y, x, y + s * 0.9);
  c.drawPath(b.build(), fill(color));
}

export function emptyPicture() {
  const rec = Skia.PictureRecorder();
  rec.beginRecording(Skia.XYWHRect(0, 0, 1, 1));
  return rec.finishRecordingAsPicture();
}
