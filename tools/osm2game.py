"""Convert an OpenStreetMap .osm export into a compact JSON map for the game.

Usage: python3 tools/osm2game.py data/osm/balat.osm assets/maps/balat.json

Coordinates are metres from the north-west corner of the export's bounds:
x grows east, y grows south.
"""
import json
import math
import sys
import base64
import xml.etree.ElementTree as ET
import zlib

import numpy as np
from PIL import Image, ImageDraw

from shapely.geometry import LineString, MultiLineString, Point, Polygon, box
from shapely.ops import polygonize, unary_union

MAIN = {"primary", "primary_link", "secondary", "secondary_link", "tertiary", "tertiary_link", "trunk", "trunk_link"}
STREET = {"residential", "living_street", "unclassified", "service", "road"}
PATH = {"pedestrian", "footway", "path", "cycleway", "steps", "track"}
GREEN_LEISURE = {"park", "garden", "playground"}
GREEN_LANDUSE = {"grass", "forest", "meadow", "village_green", "recreation_ground", "cemetery"}


def load(path):
    root = ET.parse(path).getroot()
    b = root.find("bounds").attrib
    bounds = tuple(float(b[k]) for k in ("minlat", "minlon", "maxlat", "maxlon"))
    nodes, ways, rels, pts = {}, {}, [], []
    for el in root:
        tags = {t.get("k"): t.get("v") for t in el.findall("tag")}
        if el.tag == "node":
            nodes[el.get("id")] = (float(el.get("lat")), float(el.get("lon")))
            if tags:
                pts.append((el.get("id"), tags))
        elif el.tag == "way":
            ways[el.get("id")] = ([n.get("ref") for n in el.findall("nd")], tags)
        elif el.tag == "relation":
            mem = [(m.get("type"), m.get("ref"), m.get("role")) for m in el.findall("member")]
            rels.append((mem, tags))
    return bounds, nodes, ways, rels, pts


def main(src, dst):
    (minlat, minlon, maxlat, maxlon), nodes, ways, rels, pts = load(src)
    lat0 = (minlat + maxlat) / 2
    kx = 111320 * math.cos(math.radians(lat0))
    ky = 110574

    def xy(nid):
        lat, lon = nodes[nid]
        return ((lon - minlon) * kx, (maxlat - lat) * ky)

    W, H = (maxlon - minlon) * kx, (maxlat - minlat) * ky
    frame = box(0, 0, W, H)

    def coords(ids):
        return [xy(n) for n in ids if n in nodes]

    def flat(cs):
        out = []
        for x, y in cs:
            out += [round(x, 1), round(y, 1)]
        return out

    def polys(geom):
        if geom.is_empty:
            return []
        if geom.geom_type == "Polygon":
            return [geom]
        if hasattr(geom, "geoms"):
            return [g for g in geom.geoms if g.geom_type == "Polygon"]
        return []

    def lines(geom):
        if geom.is_empty:
            return []
        if geom.geom_type == "LineString":
            return [geom]
        if hasattr(geom, "geoms"):
            out = []
            for g in geom.geoms:
                out += lines(g)
            return out
        return []

    def area_poly(ids):
        cs = coords(ids)
        if len(cs) < 4 or ids[0] != ids[-1]:
            return None
        p = Polygon(cs)
        if not p.is_valid:
            p = p.buffer(0)
        return p

    # Multipolygon relations: gather outer rings by joining member ways.
    def rel_polys(mem):
        segs = [LineString(coords(ways[r][0])) for t, r, role in mem
                if t == "way" and r in ways and role in ("outer", "") and len(coords(ways[r][0])) > 1]
        inner = [LineString(coords(ways[r][0])) for t, r, role in mem
                 if t == "way" and r in ways and role == "inner" and len(coords(ways[r][0])) > 1]
        outer = unary_union(list(polygonize(unary_union(segs)))) if segs else Polygon()
        holes = unary_union(list(polygonize(unary_union(inner)))) if inner else Polygon()
        return outer.difference(holes) if not holes.is_empty else outer

    out = {"name": src.rsplit("/", 1)[-1].split(".")[0], "w": round(W, 1), "h": round(H, 1),
           "origin": [maxlat, minlon], "buildings": [], "roads": [], "water": [], "green": [],
           "plaza": [], "pitch": [], "trees": [], "pois": []}

    # ---- water: sea from coastline + inland water polygons
    coast = []
    for wid, (ids, tags) in ways.items():
        if tags.get("natural") == "coastline":
            cs = coords(ids)
            if len(cs) > 1:
                coast.append(LineString(cs))
    water = []
    if coast:
        clipped = []
        for c in coast:
            clipped += lines(c.intersection(frame))
        faces = list(polygonize(unary_union(clipped + [frame.exterior])))
        segs = []
        for c in coast:
            cs = list(c.coords)
            segs += list(zip(cs, cs[1:]))
        for f in faces:
            p = f.representative_point()
            best, side = 1e18, 0
            for (ax, ay), (bx, by) in segs:
                d = LineString([(ax, ay), (bx, by)]).distance(p)
                if d < best:
                    best = d
                    side = (bx - ax) * (p.y - ay) - (by - ay) * (p.x - ax)
            # OSM coastline has land on the left; with y pointing south, water is where side > 0.
            if side > 0:
                water.append(f)
    for wid, (ids, tags) in ways.items():
        if tags.get("natural") == "water" or tags.get("waterway") == "riverbank":
            p = area_poly(ids)
            if p:
                water.append(p)
    for mem, tags in rels:
        if tags.get("natural") == "water" and tags.get("type") == "multipolygon":
            water.append(rel_polys(mem))
    sea = unary_union(water).intersection(frame) if water else Polygon()
    geo = {"water": sea}
    for p in polys(sea.simplify(0.8)):
        out["water"].append([flat(p.exterior.coords)] + [flat(i.coords) for i in p.interiors])

    # ---- areas
    area_geoms = {"green": [], "plaza": [], "pitch": []}

    def add_area(key, p):
        for q in polys(p.intersection(frame).simplify(0.5)):
            if q.area > 8:
                area_geoms[key].append(q)

    for wid, (ids, tags) in ways.items():
        p = None
        if tags.get("leisure") in GREEN_LEISURE or tags.get("landuse") in GREEN_LANDUSE:
            p = area_poly(ids)
            key = "green"
        elif tags.get("leisure") == "pitch":
            p = area_poly(ids)
            key = "pitch"
        elif (tags.get("highway") in ("pedestrian", "footway") and tags.get("area") == "yes") or "area:highway" in tags \
                or tags.get("place") == "square":
            p = area_poly(ids)
            key = "plaza"
        if p is not None and not p.is_empty:
            add_area(key, p)

    for key, gs in area_geoms.items():
        geo[key] = unary_union(gs) if gs else Polygon()

    # trees scattered through parks on a jittered grid
    import random
    rnd = random.Random(7)
    for q in polys(geo["green"]):
        x0, y0, x1, y1 = q.bounds
        x = x0 + 4
        while x < x1:
            y = y0 + 4
            while y < y1:
                tx, ty = x + rnd.uniform(-3, 3), y + rnd.uniform(-3, 3)
                if rnd.random() < 0.7 and q.contains(Point(tx, ty).buffer(2.5)):
                    out["trees"] += [round(tx, 1), round(ty, 1)]
                y += 9
            x += 9

    # ---- buildings
    def height(tags, seed):
        h = tags.get("height", "").replace("m", "").strip()
        try:
            return max(3.0, float(h))
        except ValueError:
            pass
        try:
            return max(1, float(tags.get("building:levels", ""))) * 3.2 + 1
        except ValueError:
            pass
        kind = tags.get("building")
        if kind in ("shed", "garage", "kiosk", "roof"):
            return 3.5
        return 3.2 * (2 + seed % 4) + 1  # 2–5 storeys, typical for old Istanbul streets

    def kind_of(tags):
        b = tags.get("building", "")
        rel = tags.get("religion")
        if b == "mosque" or (tags.get("amenity") == "place_of_worship" and rel == "muslim"):
            return "mosque"
        if b in ("church", "cathedral", "chapel") or (tags.get("amenity") == "place_of_worship" and rel == "christian"):
            return "church"
        if b == "synagogue" or rel == "jewish":
            return "synagogue"
        if b in ("tower",) or tags.get("man_made") == "tower":
            return "tower"
        if b == "minaret" or tags.get("man_made") == "minaret" or tags.get("tower:type") == "minaret":
            return "minaret"
        if b in ("school", "university") or tags.get("amenity") in ("school", "university"):
            return "school"
        return "house"

    bpolys = []

    def add_building(p, tags, seed):
        h = round(height(tags, seed), 1)
        k = kind_of(tags)
        name = tags.get("name:tr") or tags.get("name", "")
        for q in polys(p.intersection(frame).simplify(0.3)):
            if q.area < 6 and k != "minaret":
                continue
            bpolys.append(q)
            rec = [h, k, flat(q.exterior.coords[:-1])]
            if name:
                rec.append(name)
            out["buildings"].append(rec)

    for wid, (ids, tags) in ways.items():
        if "building" in tags and tags.get("building") != "no" or "building:part" in tags and tags.get("man_made") == "minaret":
            p = area_poly(ids)
            if p is not None and not p.is_empty:
                add_building(p, tags, int(wid))
    for mem, tags in rels:
        if "building" in tags and tags.get("type") == "multipolygon":
            add_building(rel_polys(mem), tags, len(mem) * 7)

    # ---- roads
    for wid, (ids, tags) in ways.items():
        hw = tags.get("highway")
        if not hw or tags.get("area") == "yes":
            continue
        cls = "main" if hw in MAIN else "street" if hw in STREET else "steps" if hw == "steps" else "path" if hw in PATH else None
        if cls is None:
            continue
        cs = coords(ids)
        if len(cs) < 2:
            continue
        for ln in lines(LineString(cs).intersection(frame)):
            ln = ln.simplify(0.4)
            if ln.length > 1:
                out["roads"].append([cls, flat(ln.coords)])

    # ---- paved surfaces: road centre lines buffered to their real width.
    # Main roads and streets get a raised pavement on both sides of the carriageway.
    half = {"main": 4.6, "street": 2.4, "path": 1.6, "steps": 1.6}
    walk_half = {"main": 6.4, "street": 3.4}
    road_geoms = {}
    walks = []
    for cls, w in half.items():
        geoms = []
        for c, fl in out["roads"]:
            if c == cls:
                ln = LineString(list(zip(fl[0::2], fl[1::2])))
                geoms.append(ln.buffer(w, cap_style=1, join_style=1, resolution=4))
                if cls in walk_half:
                    walks.append(ln.buffer(walk_half[cls], cap_style=2, join_style=1, resolution=4))
        road_geoms[cls] = unary_union(geoms) if geoms else Polygon()
        geo[cls] = road_geoms[cls].intersection(frame).simplify(0.3) if geoms else Polygon()
    carriage = unary_union([road_geoms["main"], road_geoms["street"]])
    blocked_area = unary_union(bpolys + [sea]) if bpolys else sea
    walk = unary_union(walks).difference(carriage).difference(blocked_area) if walks else Polygon()
    walk = unary_union([q for q in polys(walk.intersection(frame)) if q.area > 1.5]).simplify(0.2) if not walk.is_empty else walk
    geo["walk"] = walk

    # ---- collision grid, 1 m cells: 1 = building or water
    gw, gh = int(math.ceil(W)), int(math.ceil(H))
    img = Image.new("1", (gw, gh), 0)
    dr = ImageDraw.Draw(img)
    for rings in out["water"]:
        dr.polygon(list(zip(rings[0][0::2], rings[0][1::2])), fill=1)
        for hole in rings[1:]:
            dr.polygon(list(zip(hole[0::2], hole[1::2])), fill=0)
    for b in out["buildings"]:
        fl = b[2]
        if len(fl) >= 6:
            dr.polygon(list(zip(fl[0::2], fl[1::2])), fill=1)
    bits = np.packbits(np.array(img, dtype=np.uint8), axis=1)
    out["grid"] = {"w": gw, "h": gh, "data": base64.b64encode(zlib.compress(bits.tobytes(), 9)).decode()}
    # pavement mask at the same 1 m cells, so creatures can step up onto it
    img = Image.new("1", (gw, gh), 0)
    dr = ImageDraw.Draw(img)
    for q in polys(geo["walk"]):
        dr.polygon(list(q.exterior.coords), fill=1)
        for i in q.interiors:
            dr.polygon(list(i.coords), fill=0)
    bits = np.packbits(np.array(img, dtype=np.uint8), axis=1)
    out["walk"] = {"w": gw, "h": gh, "data": base64.b64encode(zlib.compress(bits.tobytes(), 9)).decode()}

    # ---- point features
    for nid, tags in pts:
        if nid not in nodes:
            continue
        x, y = xy(nid)
        if not (0 <= x <= W and 0 <= y <= H):
            continue
        if tags.get("natural") == "tree":
            out["trees"] += [round(x, 1), round(y, 1)]
        name = tags.get("name:tr") or tags.get("name")
        kind = tags.get("amenity") or tags.get("tourism") or tags.get("historic") or tags.get("man_made")
        if name and kind in ("ferry_terminal", "place_of_worship", "attraction", "monument", "tower", "fountain",
                             "museum", "viewpoint", "school", "library"):
            out["pois"].append({"n": name, "k": kind, "x": round(x, 1), "y": round(y, 1)})

    # ---- ground layers cut into 100 m chunks so the game only draws what is on screen
    C = 100.0
    cols, rows = int(math.ceil(W / C)), int(math.ceil(H / C))
    cells = []
    for r in range(rows):
        for c in range(cols):
            cell = box(c * C - 0.3, r * C - 0.3, (c + 1) * C + 0.3, (r + 1) * C + 0.3)
            entry = {}
            for key, g in geo.items():
                if g.is_empty:
                    continue
                part = g.intersection(cell)
                rings = [[flat(p.exterior.coords)] + [flat(i.coords) for i in p.interiors] for p in polys(part) if p.area > 0.5]
                if rings:
                    entry[key] = rings
            cells.append(entry)
    out["ground"] = {"size": C, "cols": cols, "rows": rows, "cells": cells}
    del out["water"], out["green"], out["plaza"], out["pitch"]

    with open(dst, "w", encoding="utf-8") as f:
        json.dump(out, f, ensure_ascii=False, separators=(",", ":"))
    print(f"{dst}: {len(out['buildings'])} buildings, {len(out['roads'])} roads, {len(out['trees']) // 2} trees, "
          f"{len(out['pois'])} pois, {W:.0f}x{H:.0f} m")


if __name__ == "__main__":
    main(sys.argv[1], sys.argv[2])
