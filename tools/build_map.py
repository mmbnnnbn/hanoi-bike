"""Turn an OpenStreetMap extract into data/hanoi.json, the small file the page loads.

    python tools/build_map.py            rebuild from the saved extract (tools/osm-extract.json.gz)
    python tools/build_map.py --download fetch a fresh extract from OpenStreetMap first

Needs numpy. Map data (c) OpenStreetMap contributors, ODbL.
Output units are decimetres (0.1 m): x grows east, z grows south, (0, 0) is ORIGIN.
"""
import gzip
import json
import math
import sys
import urllib.parse
import urllib.request
from pathlib import Path

import numpy as np

ROOT = Path(__file__).resolve().parent.parent
RAW = ROOT / "tools" / "osm-extract.json.gz"
OUT = ROOT / "data" / "hanoi.json"

S, W, N, E = 21.0225, 105.8440, 21.0400, 105.8580
ORIGIN = (21.0312, 105.8510)
MARGIN = 300  # metres of real city drawn beyond the edge of the ride, so the streets do not end in a desert
BOX = f"({S},{W},{N},{E})"
WIDE = f"({S - 0.0028},{W - 0.003},{N + 0.0028},{E + 0.0052})"  # further to the east, to take in the river bank
QUERY = "[out:json][timeout:90];(" + "".join(
    f"{q}{WIDE if q.startswith(('way', 'relation')) else BOX};"
    for q in (
        'way["building"]', 'relation["building"]', 'way["highway"]', 'way["natural"]',
        'relation["natural"]', 'way["leisure"]', 'way["landuse"~"^(grass|flowerbed|construction)$"]',
        'node["natural"="tree"]', 'node["name"]', 'way["railway"]', 'way["barrier"~"^(wall|fence)$"]', 'way["place"="square"]',
    )
) + ");out body geom;"

M_LAT = 111320.0
M_LON = M_LAT * math.cos(math.radians(ORIGIN[0]))

# road class -> (kind, usual width in metres). Kinds: 0 main road, 1 street, 2 lane, 3 footpath, 4 crossing
ROADS = {
    "primary": (0, 12), "primary_link": (0, 7), "secondary": (0, 10), "secondary_link": (0, 6),
    "tertiary": (1, 8), "residential": (1, 6.5), "living_street": (1, 5), "pedestrian": (1, 8),
    "service": (2, 4), "footway": (3, 2.2), "path": (3, 2),
}
# Buildings the page draws with its own model instead of a plain block.
LANDMARKS = {
    "Tháp Rùa": "turtle", "Nhà thờ Lớn": "cathedral", "Nhà hát Lớn": "opera",
    "Ô Quan Chưởng": "gate", "Đền Ngọc Sơn": "temple", "Đền Bạch Mã": "whiteHorse",
    "Nhà hát Múa rối nước Thăng Long": "puppet", "Tháp Bút": "penTower", "Tháp Hòa Phong": "hoaPhong",
}


# Outlines that are not houses: the statue's plinth and the walled yard in front of the red bridge.
NOT_HOUSES = {704153598, 1220021897}


def xz(p):
    return round((p["lon"] - ORIGIN[1]) * M_LON * 10), round((ORIGIN[0] - p["lat"]) * M_LAT * 10)


def area2(ring):
    return sum(a[0] * b[1] - b[0] * a[1] for a, b in zip(ring, ring[1:] + ring[:1]))


def clean_ring(points):
    """Drop repeated points and make every ring run the same way round."""
    ring = [p for i, p in enumerate(points) if p != points[i - 1]]
    return ring if area2(ring) > 0 else ring[::-1]


def join_rings(ways):
    """Relations store an outline as loose pieces; stitch them end to end."""
    pieces = [[xz(p) for p in w["geometry"] if p] for w in ways]
    rings = []
    while pieces:
        ring = pieces.pop()
        while ring[0] != ring[-1]:
            for i, piece in enumerate(pieces):
                if piece[0] == ring[-1]:
                    ring += pieces.pop(i)[1:]
                    break
                if piece[-1] == ring[-1]:
                    ring += pieces.pop(i)[::-1][1:]
                    break
            else:
                break
        if len(ring) > 3:
            rings.append(clean_ring(ring))
    return rings


def outlines(e):
    if e["type"] == "way":
        ring = clean_ring([xz(p) for p in e["geometry"]])
        return ([ring] if len(ring) > 2 else []), []
    parts = {"outer": [], "inner": []}
    for m in e["members"]:
        if m["type"] == "way" and m["role"] in parts:
            parts[m["role"]].append(m)
    return join_rings(parts["outer"]), join_rings(parts["inner"])


def number(text, default=0.0):
    try:
        return float(str(text).split()[0].replace(",", "."))
    except (ValueError, IndexError):
        return default


CELL = 5  # occupancy grid: one cell is 0.5 m
X0, Z0 = xz({"lat": N, "lon": W})
X1, Z1 = xz({"lat": S, "lon": E})
grid = np.zeros(((Z1 - Z0) // CELL + 1, (X1 - X0) // CELL + 1), np.int32)


def stamp(ring, value):
    """Write `value` into every grid cell whose centre is inside the outline."""
    xs, zs = zip(*ring)
    c0, c1 = max(0, (min(xs) - X0) // CELL), min(grid.shape[1], (max(xs) - X0) // CELL + 1)
    r0, r1 = max(0, (min(zs) - Z0) // CELL), min(grid.shape[0], (max(zs) - Z0) // CELL + 1)
    if c0 >= c1 or r0 >= r1:
        return
    gx = X0 + (np.arange(c0, c1) + 0.5) * CELL
    gz = (Z0 + (np.arange(r0, r1) + 0.5) * CELL)[:, None]
    inside = np.zeros((r1 - r0, c1 - c0), bool)
    for (ax, az), (bx, bz) in zip(ring, ring[1:] + ring[:1]):
        if az != bz:
            inside ^= ((az > gz) != (bz > gz)) & (gx < (bx - ax) * (gz - az) / (bz - az) + ax)
    grid[r0:r1, c0:c1][inside] = value


def at(x, z):
    c, r = int((x - X0) // CELL), int((z - Z0) // CELL)
    return int(grid[r, c]) if 0 <= r < grid.shape[0] and 0 <= c < grid.shape[1] else 0


def along(line, step):
    """Points every `step` along a line, each with the line's direction there."""
    for (ax, az), (bx, bz) in zip(line, line[1:]):
        length = math.hypot(bx - ax, bz - az)
        for i in range(int(length // step) + 1):
            t = min(1, (i + 0.5) * step / length) if length else 0
            yield ax + (bx - ax) * t, az + (bz - az) * t, (bx - ax) / (length or 1), (bz - az) / (length or 1)


def near_box(p, far=MARGIN * 10):
    return X0 - far <= p[0] <= X1 + far and Z0 - far <= p[1] <= Z1 + far


def as_box(ring):
    """The smallest rectangle round an outline: plenty for houses you only see from a distance."""
    p = np.array(ring, float)
    best = None
    for (ax, az), (bx, bz) in zip(ring, ring[1:] + ring[:1]):
        length = math.hypot(bx - ax, bz - az)
        ux, uz = (bx - ax) / length, (bz - az) / length
        s, t = p @ (ux, uz), p @ (-uz, ux)
        area = np.ptp(s) * np.ptp(t)
        if best is None or area < best[0]:
            corners = [(s.min(), t.min()), (s.max(), t.min()), (s.max(), t.max()), (s.min(), t.max())]
            best = area, [(round(a * ux - b * uz), round(a * uz + b * ux)) for a, b in corners]
    return clean_ring(best[1])


def chance(x, z):
    return (int(x) * 73856093 ^ int(z) * 19349663) * 2654435761 % 2**32 / 2**32


def inside_box(p):
    return X0 <= p[0] <= X1 and Z0 <= p[1] <= Z1


# What each real shop on the map sells, as one of the game's shop kinds (see SHOPS in js/textures.js). Business names are not used.
KINDS = {"pho": 0, "cafe": 1, "restaurant": 2, "beer": 3, "convenience": 4, "silk": 5, "bakery": 6, "lantern": 7, "tea": 8, "repair": 9,
         "shoes": 10, "dessert": 11, "medicine": 12, "wood": 13, "clothes": 14, "food": 15, "gifts": 16, "jewelry": 17, "beauty": 18, "travel": 19}
TRADE = {
    "cafe": "cafe", "coffee": "cafe", "restaurant": "food", "fast_food": "restaurant", "food_court": "food", "bar": "beer", "pub": "beer", "nightclub": "beer", "ice_cream": "dessert", "pharmacy": "medicine",
    "convenience": "convenience", "supermarket": "convenience", "department_store": "clothes", "variety_store": "convenience", "beverages": "convenience", "alcohol": "convenience", "wine": "convenience", "dairy": "convenience", "grocery": "convenience", "greengrocer": "convenience", "tobacco": "convenience",
    "clothes": "clothes", "baby_goods": "clothes", "outdoor": "clothes", "bag": "clothes", "fashion_accessories": "clothes", "tailor": "silk", "shoes": "shoes", "bakery": "bakery", "pastry": "bakery", "confectionery": "dessert", "chocolate": "dessert", "tea": "tea",
    "gift": "gifts", "art": "gifts", "ceramics": "gifts", "books": "gifts", "jewelry": "jewelry", "watches": "jewelry", "massage": "beauty", "beauty": "beauty", "hairdresser": "beauty", "cosmetics": "beauty", "perfumery": "beauty", "tattoo": "beauty",
    "motorcycle": "repair", "motorcycle_repair": "repair", "bicycle": "repair", "bicycle_rental": "repair", "motorcycle_rental": "repair", "tyres": "repair", "hardware": "repair", "travel_agency": "travel", "ticket": "travel",
}


SOUTH = 2300  # beyond this lies the French-built part, with wide streets, garden walls and big trees


def guess_street_sides(buildings, roads, rails, road_edge, keep_clear, landmarks, trees):
    """Some blocks have houses that nobody has drawn on the map yet. Fill bare street sides: row houses in the old quarter, garden walls in the south."""
    taken = (grid > 0) | (road_edge < 1.2)

    def block(x, z, metres):
        c, r, n = int((x - X0) // CELL), int((z - Z0) // CELL), int(metres * 10 / CELL)
        taken[max(0, r - n):r + n + 1, max(0, c - n):c + n + 1] = True

    houses = grid.copy()
    for ring in keep_clear:
        stamp(ring, -1)
    taken |= grid < 0
    grid[:] = houses
    for line, metres in [(r["line"], r["width"] / 2 + 0.8) for r in roads if r["kind"] in (2, 3)] + [(line, 5) for line in rails]:
        for x, z, _, _ in along(line, 10):
            block(x, z, metres)
    for x, z in trees:
        block(x, z, 1)
    for ring in landmarks.values():
        block(*(sum(c) / len(ring) for c in zip(*ring)), 60)

    def free(x, z, dx, dz, nx, nz, half, depth):
        for s in range(-half, half + 1, 5):
            for o in range(2, depth + 1, 5):
                c, r = int((x + dx * s + nx * o - X0) // CELL), int((z + dz * s + nz * o - Z0) // CELL)
                if not (0 <= r < grid.shape[0] and 0 <= c < grid.shape[1]) or taken[r, c]:
                    return False
        return True

    walls, count = [], 0
    for road in roads:
        if road["kind"] > 1 or road["width"] < 3.5:
            continue
        for x, z, dx, dz in along(road["line"], 42):
            for side in (-1, 1):
                nx, nz, o = -dz * side, dx * side, road["width"] * 5 + 32
                px, pz = x + nx * o, z + nz * o
                luck = chance(px, pz)
                if pz > SOUTH:
                    if free(px, pz, dx, dz, nx, nz, 21, 50):
                        walls.append([0, [(round(px - dx * 21), round(pz - dz * 21)), (round(px + dx * 21), round(pz + dz * 21))]])
                    continue
                depth = next((d for d in (130 + int(luck * 50), 70) if free(px, pz, dx, dz, nx, nz, 20, d + 8)), 0)
                if not depth:
                    continue
                corners = [(-21, 0), (21, 0), (21, depth), (-21, depth)]
                ring = clean_ring([(round(px + dx * s + nx * t), round(pz + dz * s + nz * t)) for s, t in corners])
                buildings.append({"ring": ring, "levels": round(1.6 + luck * 3.2), "size": abs(area2(ring)) / 200, "open": 0})
                stamp(ring, len(buildings))
                np.logical_or(taken, grid == len(buildings), out=taken)
                count += 1
    return walls, count


def guess_trees(real, roads, road_edge, keep_clear, landmarks):
    """Only part of Hanoi's trees are on the map. Add likely ones: along pavements with room for them, and in yards inside the blocks."""
    taken = np.zeros(grid.shape, bool)  # too close to another tree

    def claim(x, z, metres):
        c, r, n = int((x - X0) // CELL), int((z - Z0) // CELL), int(metres * 10 / CELL)
        taken[max(0, r - n):r + n + 1, max(0, c - n):c + n + 1] = True

    for x, z in real:
        claim(x, z, 6)
    for ring in landmarks.values():
        claim(*(sum(c) / len(ring) for c in zip(*ring)), 45)
    walls = grid > 0
    for ring in keep_clear:
        stamp(ring, -1)  # the grid is not used for houses after this
    clear, walls = grid < 0, walls | (grid < 0)
    room = ~walls  # at least 3 m from any wall
    for axis in (0, 1):
        room = np.logical_and.reduce([np.roll(room, k, axis) for k in range(-6, 7)])
    out = []

    def free(x, z):
        c, r = int((x - X0) // CELL), int((z - Z0) // CELL)
        return 0 <= r < grid.shape[0] and 0 <= c < grid.shape[1] and not taken[r, c] and not walls[r, c] and not clear[r, c] and (r, c)

    for r in roads:
        if r["kind"] > 1 or r["width"] < 4.5:
            continue
        for x, z, dx, dz in along(r["line"], 95):
            for side in (-1, 1):
                nx, nz, o = -dz * side, dx * side, r["width"] * 5 + 10
                px, pz, spot = x + nx * o, z + nz * o, None
                if chance(px, pz) < (0.85 if pz > SOUTH else 0.4) and (spot := free(px, pz)) and road_edge[spot] > 0.7 and free(px + nx * 18, pz + nz * 18):
                    out.append((round(px), round(pz)))
                    claim(px, pz, 6)
    for r in range(0, grid.shape[0], 14):
        for c in range(0, grid.shape[1], 14):
            x, z = X0 + c * CELL + chance(c, r) * 40, Z0 + r * CELL + chance(r, c) * 40
            spot = free(x, z)
            if spot and room[spot] and road_edge[spot] > 5 and chance(x, z) < 0.35:
                out.append((round(x), round(z)))
                claim(x, z, 9)
    return out


def main():
    if "--download" in sys.argv:
        body = urllib.parse.urlencode({"data": QUERY}).encode()
        request = urllib.request.Request("https://overpass-api.de/api/interpreter", body, {"User-Agent": "osm-extract-script/1.0"})
        raw = urllib.request.urlopen(request, timeout=120).read()
        json.loads(raw)  # refuse to save an error page over a good extract
        RAW.write_bytes(gzip.compress(raw, 9))
    source = json.loads(gzip.decompress(RAW.read_bytes()))
    elements = source["elements"]

    buildings, landmarks, water, islands, grass, trees = [], {}, [], [], [], []
    roads, rails, names, shops = [], [], [], []
    far_houses, far_roads, woods, fences, squares, parks = [], [], [], [], [], []

    for e in elements:
        t = e.get("tags", {})
        if e["type"] == "node":
            if t.get("natural") == "tree" and inside_box(xz(e)):
                trees.append(xz(e))
            trade = "pho" if t.get("cuisine", "").startswith("pho") else TRADE.get(t.get("shop")) or TRADE.get(t.get("amenity"))
            if trade and inside_box(xz(e)):
                shops += [*xz(e), KINDS[trade]]
            continue
        if "building" in t:
            if e["id"] in NOT_HOUSES:
                continue
            for ring in outlines(e)[0]:
                cx, cz = (sum(c) / len(ring) for c in zip(*ring))
                if not inside_box((cx, cz)):
                    if near_box((cx, cz), MARGIN * 10) and abs(area2(ring)) / 200 > 25 and t["building"] not in ("roof", "construction", "bridge"):
                        guess = chance(cx, cz)
                        far_houses.append([max(1, round(number(t.get("building:levels")) or 2 + guess * 3.6)), as_box(ring)])
                    continue
                if t.get("name") in LANDMARKS:
                    landmarks[LANDMARKS[t["name"]]] = ring
                    continue
                if t["building"] in ("roof", "construction", "bridge") or t.get("man_made") == "bridge" or t.get("location") == "underground":
                    continue
                size = abs(area2(ring)) / 200  # square metres
                if size < 6:
                    continue
                levels = 3 if t.get("name") == "Chợ Đồng Xuân" else number(t.get("building:levels")) or number(t.get("height")) / 3.4
                if not levels:  # most houses have no height on the map: guess, the same way every time
                    guess = (e["id"] * 2654435761 % 2**32) / 2**32
                    levels = 1 + guess * 2 if size < 25 else 2 + guess * 3.6 if size < 200 else 2.5 + guess * 4
                buildings.append({"ring": ring, "levels": max(1, round(levels)), "size": size, "open": 0})
        elif t.get("natural") == "water":
            outer, inner = outlines(e)
            water += outer
            islands += inner
        elif t.get("natural") in ("wood", "scrub", "grassland", "wetland"):
            woods += outlines(e)[0]
        elif t.get("barrier") or t.get("landuse") == "construction":  # building sites have a tall metal fence round them
            line = [xz(p) for p in e["geometry"]]
            if any(inside_box(p) for p in line):
                fences.append([int("landuse" in t), line])
        elif t.get("place") == "square" or t.get("highway") and t.get("area") == "yes":
            squares += outlines(e)[0]
        elif t.get("leisure") in ("park", "playground", "pitch"):
            parks += outlines(e)[0]
        elif t.get("landuse") in ("grass", "flowerbed") or t.get("leisure") == "garden":
            grass += outlines(e)[0]
        elif t.get("natural") == "tree_row":
            trees += [(round(x), round(z)) for x, z, _, _ in along([xz(p) for p in e["geometry"]], 80) if inside_box((x, z))]
        elif t.get("railway") == "rail":
            rails.append([xz(p) for p in e["geometry"]])
        elif t.get("highway") in ROADS and t.get("area") != "yes":
            kind, width = ROADS[t["highway"]]
            if t.get("footway") == "crossing":
                kind, width = 4, 3
            elif t.get("footway") == "sidewalk" or t.get("indoor") == "yes":
                continue
            if t.get("bridge") == "yes" or number(t.get("layer")) != 0 and t.get("tunnel") != "building_passage":
                continue  # shortcut: the world is flat, so flyovers and underpasses are left out
            name = t.get("name", "")
            if name and name not in names:
                names.append(name)
            line = [xz(p) for p in e["geometry"]]
            if kind < 2 and not all(inside_box(p) for p in line) and any(near_box(p) for p in line):
                far_roads.append([width, line])
            if e["geometry"] and t.get("oneway") == "-1":
                line.reverse()
            piece = []
            for p in line + [None]:  # keep only the stretches inside the box
                if p and inside_box(p):
                    piece.append(p)
                    continue
                if len(piece) > 1:
                    roads.append({"kind": kind, "width": width, "name": names.index(name) if name else -1,
                                  "oneway": int(t.get("oneway") in ("yes", "-1")), "line": piece})
                piece = []

    for i, b in enumerate(buildings):
        stamp(b["ring"], i + 1)

    # A road that runs through a building is a covered passage: open its ground floor.
    for r in roads:
        if r["kind"] <= 2:
            for x, z, _, _ in along(r["line"], 10):
                if at(x, z):
                    buildings[at(x, z) - 1]["open"] = 1
    solid = np.array([0] + [0 if b["open"] else 1 for b in buildings])
    grid[:] = np.where(solid[grid], grid, 0)

    # Narrow each road until it fits between the houses on both sides.
    for r in roads:
        if r["kind"] == 4:
            continue
        gaps = []
        for x, z, dx, dz in along(r["line"], 40):
            gap = 0
            while gap < r["width"] * 10 and not at(x - dz * gap, z + dx * gap) and not at(x + dz * gap, z - dx * gap):
                gap += 5
            gaps.append(gap)
        fits = sorted(gaps)[len(gaps) // 4] * 2 / 10 - (1.6 if r["kind"] < 2 else 0.2)
        r["width"] = round(max(1.6, min(r["width"], fits)), 1)

    # Distance from any cell to the nearest road edge, by painting roads into a second grid.
    road_edge = np.full(grid.shape, 99.0, np.float32)
    reach = 26  # cells, 13 m
    oz, ox = np.mgrid[-reach:reach + 1, -reach:reach + 1]
    disc = np.hypot(oz, ox) * CELL / 10
    for r in roads:
        if r["kind"] > 1:
            continue
        for x, z, _, _ in along(r["line"], 15):
            c, q = int((x - X0) // CELL), int((z - Z0) // CELL)
            r0, r1, c0, c1 = max(0, q - reach), min(grid.shape[0], q + reach + 1), max(0, c - reach), min(grid.shape[1], c + reach + 1)
            if r0 < r1 and c0 < c1:
                part = road_edge[r0:r1, c0:c1]
                np.minimum(part, disc[r0 - q + reach:r1 - q + reach, c0 - c + reach:c1 - c + reach] - r["width"] / 2, out=part)

    def edge_distance(x, z):
        c, q = int((x - X0) // CELL), int((z - Z0) // CELL)
        return float(road_edge[q, c]) if 0 <= q < grid.shape[0] and 0 <= c < grid.shape[1] else 99.0

    keep_clear = squares + parks + water + grass + woods + [f[1] for f in fences if f[0]]
    walls, guessed_houses = guess_street_sides(buildings, roads, rails, road_edge, keep_clear, landmarks, trees)
    fences += walls

    # Mark each wall: 0 touches a neighbour, 1 open, 2 shop front, 3 shop front with room for parked bikes.
    out_buildings = []
    for i, b in enumerate(buildings):
        ring, flags = b["ring"], ""
        for (ax, az), (bx, bz) in zip(ring, ring[1:] + ring[:1]):
            length = math.hypot(bx - ax, bz - az)
            nx, nz = (bz - az) / length, -(bx - ax) / length  # points out of the building
            mx, mz = (ax + bx) / 2, (az + bz) / 2
            neighbour = at(mx + nx * 8, mz + nz * 8)
            flag = "1"
            if neighbour and neighbour != i + 1:
                flag = "0"
            elif length > 18:
                here, ahead = edge_distance(mx, mz), edge_distance(mx + nx * 20, mz + nz * 20)
                if here < 9 and ahead < here - 0.8 and not at(mx + nx * 20, mz + nz * 20):
                    flag = "3" if here > 2.4 else "2"
            flags += flag
        flat = [c for p in ring for c in p]
        out_buildings.append([b["levels"], b["open"], flags, flat])

    trees = [t for t in dict.fromkeys(trees) if not at(*t)]
    guessed = guess_trees(trees, roads, road_edge, squares + water + [f[1] for f in fences if f[0]], landmarks)
    flat = lambda ring: [c for p in ring for c in p]
    data = {
        "source": "OpenStreetMap contributors, ODbL 1.0", "date": source["osm3s"]["timestamp_osm_base"],
        "bounds": [X0, Z0, X1, Z1], "names": names, "buildings": out_buildings,
        "roads": [[r["kind"], r["width"], r["name"], r["oneway"], flat(r["line"])] for r in roads],
        "water": [flat(r) for r in water], "islands": [flat(r) for r in islands], "grass": [flat(r) for r in grass],
        "rails": [flat(r) for r in rails], "trees": flat(trees), "guessedTrees": flat(guessed),
        "woods": [flat(r) for r in woods], "fences": [[k, flat(line)] for k, line in fences],
        "farHouses": [[n, flat(r)] for n, r in far_houses], "farRoads": [[w, flat(line)] for w, line in far_roads],
        "shops": shops, "landmarks": {k: flat(v) for k, v in landmarks.items()},
    }
    OUT.write_text(json.dumps(data, ensure_ascii=False, separators=(",", ":")), encoding="utf8")

    fronts = sum(b[2].count("2") + b[2].count("3") for b in out_buildings)
    assert len(out_buildings) > 5000 and fronts > 2000 and set(landmarks) == set(LANDMARKS.values()), "map looks incomplete"
    assert all(area2(b["ring"]) > 0 for b in buildings), "an outline runs the wrong way round"
    print(f"{len(out_buildings)} buildings ({guessed_houses} of them guessed, {len(walls)} pieces of guessed wall, {sum(b['open'] for b in buildings)} with a passage), {fronts} shop fronts, "
          f"{len(roads)} roads, {len(trees)} trees and {len(guessed)} guessed ones, {len(far_houses)} houses beyond the edge, {len(woods)} woods, {len(fences)} fences, {OUT.stat().st_size / 1e6:.2f} MB")


if __name__ == "__main__":
    main()
