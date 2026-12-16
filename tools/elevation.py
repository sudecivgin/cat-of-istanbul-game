"""Adds ground heights to a game map from open elevation tiles (Terrarium PNGs on AWS Open Data).

Usage: python3 tools/elevation.py assets/maps/balat.json

The heights are smoothed (the 30 m source data is noisy in a dense city) and brought down to
sea level along the shore, then stored as a grid of decimetres in the map's "elev" field.
"""
import base64, io, json, math, os, sys, urllib.request, zlib

import numpy as np
from PIL import Image, ImageDraw

Z = 15
STEP = 8.0  # metres between grid points
URL = "https://s3.amazonaws.com/elevation-tiles-prod/terrarium/{z}/{x}/{y}.png"
CACHE = os.path.join(os.path.expanduser("~"), ".cache", "cat-of-istanbul-dem")


def tile(x, y, z=Z):
    os.makedirs(CACHE, exist_ok=True)
    path = os.path.join(CACHE, f"{z}-{x}-{y}.png")
    if not os.path.exists(path):
        with urllib.request.urlopen(URL.format(z=z, x=x, y=y), timeout=60) as r:
            data = r.read()
        with open(path, "wb") as f:
            f.write(data)
    a = np.asarray(Image.open(path).convert("RGB"), dtype=np.float64)
    return a[..., 0] * 256 + a[..., 1] + a[..., 2] / 256 - 32768


def blur(a, sigma):
    r = int(sigma * 3)
    k = np.exp(-0.5 * (np.arange(-r, r + 1) / sigma) ** 2)
    k /= k.sum()
    p = np.pad(a, r, mode="edge")
    p = np.apply_along_axis(lambda v: np.convolve(v, k, mode="valid"), 0, p)
    return np.apply_along_axis(lambda v: np.convolve(v, k, mode="valid"), 1, p)


def main(path):
    m = json.load(open(path, encoding="utf-8"))
    W, H = m["w"], m["h"]
    maxlat, minlon = m["origin"]
    ky = 110574
    minlat = maxlat - H / ky
    kx = 111320 * math.cos(math.radians((minlat + maxlat) / 2))
    cols, rows = int(math.ceil(W / STEP)) + 1, int(math.ceil(H / STEP)) + 1
    n = 2 ** Z
    tiles = {}
    h = np.zeros((rows, cols))
    for r in range(rows):
        for c in range(cols):
            lat = maxlat - (r * STEP) / ky
            lon = minlon + (c * STEP) / kx
            fx = (lon + 180) / 360 * n * 256
            fy = (1 - math.asinh(math.tan(math.radians(lat))) / math.pi) / 2 * n * 256
            px, py = fx - 0.5, fy - 0.5
            x0, y0 = int(math.floor(px)), int(math.floor(py))
            tx, ty = px - x0, py - y0
            v = 0.0
            for dx, dy, w in ((0, 0, (1 - tx) * (1 - ty)), (1, 0, tx * (1 - ty)), (0, 1, (1 - tx) * ty), (1, 1, tx * ty)):
                gx, gy = x0 + dx, y0 + dy
                key = (gx // 256, gy // 256)
                if key not in tiles:
                    tiles[key] = tile(*key)
                v += tiles[key][gy % 256, gx % 256] * w
            h[r, c] = v
    h = np.maximum(h, 0)

    # water from the map, at the grid's resolution
    img = Image.new("L", (cols, rows), 0)
    dr = ImageDraw.Draw(img)
    for cell in m["ground"]["cells"]:
        for rings in cell.get("water", []):
            dr.polygon([(rings[0][i] / STEP, rings[0][i + 1] / STEP) for i in range(0, len(rings[0]), 2)], fill=255)
    water = np.asarray(img) > 127
    # distance from the water in grid cells, by growing the water one ring at a time
    dist = np.full(h.shape, 99.0)
    front = water.copy()
    dist[front] = 0
    for d in range(1, 12):
        grown = front.copy()
        grown[1:] |= front[:-1]
        grown[:-1] |= front[1:]
        grown[:, 1:] |= front[:, :-1]
        grown[:, :-1] |= front[:, 1:]
        dist[grown & ~front] = d
        front = grown
    h[water] = 0
    h = blur(h, 2.0)
    # the shore comes down to the water: 1 m above it at the edge, real heights from about 50 m inland
    t = np.clip((dist * STEP - 6) / 45, 0, 1)
    ramp = t * t * (3 - 2 * t)
    h = np.where(water, 0, 1.0 + (np.maximum(h - 1.0, 0)) * ramp)
    h = blur(h, 1.0)
    h[water] = 0

    dm = np.clip(np.round(h * 10), 0, 65535).astype("<u2")
    m["elev"] = {"step": STEP, "cols": cols, "rows": rows, "data": base64.b64encode(zlib.compress(dm.tobytes(), 9)).decode()}
    with open(path, "w", encoding="utf-8") as f:
        json.dump(m, f, ensure_ascii=False, separators=(",", ":"))
    land = h[~water]
    print(f"{path}: elevation {cols}x{rows}, land {land.min():.1f}–{land.max():.1f} m, mean {land.mean():.1f} m")


if __name__ == "__main__":
    main(sys.argv[1])
