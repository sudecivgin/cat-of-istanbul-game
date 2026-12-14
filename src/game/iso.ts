// Isometric projection. World units are metres: x grows east, y grows south.
// Iso units are also metres, drawn as a 2:1 diamond; z lifts a point up the screen.
export const C = Math.cos(Math.PI / 6);

export const isoX = (x: number, y: number) => (x - y) * C;
export const isoY = (x: number, y: number, z = 0) => (x + y) * 0.5 - z;

// Screen direction (dx right, dy down) to a world direction of the same heading.
export function screenToWorldDir(dx: number, dy: number): [number, number] {
  const a = dx / C;
  const b = 2 * dy;
  const x = (a + b) / 2;
  const y = (b - a) / 2;
  const l = Math.hypot(x, y) || 1;
  return [x / l, y / l];
}

export function mulberry(seed: number) {
  let a = seed | 0;
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
