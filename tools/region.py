"""Adds the land and sea of the wider city around a map: hills, the Bosphorus, the Golden Horn,
the Sea of Marmara. From the same open elevation tiles as tools/elevation.py, at a coarse grid.

Usage: python3 tools/region.py assets/maps/balat.json
"""
import base64, json, math, sys, zlib

import numpy as np

from elevation import tile, blur

Z = 12
STEP = 100.0  # metres between grid points
SPAN = 26000.0  # the square covered, centred on the map


def main(path):
    m = json.load(open(path, encoding="utf-8"))
    W, H = m["w"], m["h"]
    maxlat, minlon = m["origin"]
    ky = 110574
    minlat = maxlat - H / ky
    kx = 111320 * math.cos(math.radians((minlat + maxlat) / 2))
    x0, y0 = W / 2 - SPAN / 2, H / 2 - SPAN / 2
    n = int(SPAN / STEP) + 1
    zt = 2 ** Z
    tiles = {}
    h = np.zeros((n, n))
    for r in range(n):
        for c in range(n):
            x, y = x0 + c * STEP, y0 + r * STEP
            lat, lon = maxlat - y / ky, minlon + x / kx
            px = (lon + 180) / 360 * zt * 256 - 0.5
            py = (1 - math.asinh(math.tan(math.radians(lat))) / math.pi) / 2 * zt * 256 - 0.5
            ix, iy = int(math.floor(px)), int(math.floor(py))
            tx, ty = px - ix, py - iy
            v = 0.0
            for dx, dy, w in ((0, 0, (1 - tx) * (1 - ty)), (1, 0, tx * (1 - ty)), (0, 1, (1 - tx) * ty), (1, 1, tx * ty)):
                gx, gy = ix + dx, iy + dy
                key = (gx // 256, gy // 256)
                if key not in tiles:
                    tiles[key] = tile(*key, z=Z)
                v += tiles[key][gy % 256, gx % 256] * w
            h[r, c] = v
    land = h > 0.5
    hl = blur(np.maximum(h, 0), 1.0)
    # keep the shoreline where the data puts it: sea stays below zero, land above
    out = np.where(land, np.maximum(hl, 1.0), np.minimum(h, -2.0))
    q = np.clip(np.round(out), -32768, 32767).astype("<i2")
    m["region"] = {"x0": x0, "y0": y0, "step": STEP, "n": n, "data": base64.b64encode(zlib.compress(q.tobytes(), 9)).decode()}
    with open(path, "w", encoding="utf-8") as f:
        json.dump(m, f, ensure_ascii=False, separators=(",", ":"))
    print(f"{path}: region {n}x{n} at {STEP:.0f} m, land {land.mean() * 100:.0f}%, highest {h.max():.0f} m")


if __name__ == "__main__":
    main(sys.argv[1])
