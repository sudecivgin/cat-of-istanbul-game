import { Skia, FillType } from '@shopify/react-native-skia';
import type { SkPicture } from '@shopify/react-native-skia';
import type { MapData } from './world';
import { fill } from './sprites';

// A flat, north-up picture of a neighbourhood for the district cards.
const cache = new Map<string, SkPicture>();

export function miniMap(id: string, data: MapData, w: number, h: number): SkPicture {
  const key = `${id}:${w}x${h}`;
  const hit = cache.get(key);
  if (hit) return hit;
  const k = Math.max(w / data.w, h / data.h);
  const rec = Skia.PictureRecorder();
  const c = rec.beginRecording(Skia.XYWHRect(0, 0, w, h));
  c.drawRect(Skia.XYWHRect(0, 0, w, h), fill('#eadcc2'));
  c.save();
  c.translate((w - data.w * k) / 2, (h - data.h * k) / 2);
  c.scale(k, k);
  const layer = (name: string, color: string) => {
    const b = Skia.PathBuilder.Make();
    for (const cell of data.ground.cells) {
      for (const rings of cell[name] ?? []) {
        for (const r of rings) {
          b.moveTo(r[0], r[1]);
          for (let i = 2; i < r.length; i += 2) b.lineTo(r[i], r[i + 1]);
          b.close();
        }
      }
    }
    b.setFillType(FillType.EvenOdd);
    c.drawPath(b.build(), fill(color));
  };
  layer('water', '#3b8fc6');
  layer('green', '#a3cf79');
  layer('street', '#d6c8ad');
  layer('main', '#8a8f96');
  const b = Skia.PathBuilder.Make();
  for (const [, , r] of data.buildings) {
    b.moveTo(r[0], r[1]);
    for (let i = 2; i < r.length; i += 2) b.lineTo(r[i], r[i + 1]);
    b.close();
  }
  c.drawPath(b.build(), fill('#c8674a'));
  c.restore();
  const pic = rec.finishRecordingAsPicture();
  cache.set(key, pic);
  return pic;
}
