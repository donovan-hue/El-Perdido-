#!/usr/bin/env python3
"""
RutaPesada - Constructor de la red vial para unidades de carga pesada (ZMG).
Lee el PBF de OpenStreetMap (Geofabrik), extrae las vialidades principales de la
Zona Metropolitana de Guadalajara y genera data/network.json.

Uso:  python3 tools/build_network.py data/mexico-latest.osm.pbf data/network.json
"""
import json
import math
import sys
from collections import Counter, defaultdict

import osmium

# --- Área de la Zona Metropolitana de Guadalajara (con margen) ---
BBOX = {"lat_min": 20.40, "lat_max": 20.87, "lon_min": -103.76, "lon_max": -103.13}

CLASSES = {
    "motorway": 90, "motorway_link": 50,
    "trunk": 70, "trunk_link": 45,
    "primary": 50, "primary_link": 40,
    "secondary": 45, "secondary_link": 35,
    "tertiary": 35, "tertiary_link": 30,
}


def in_bbox(lat, lon):
    return (BBOX["lat_min"] <= lat <= BBOX["lat_max"] and
            BBOX["lon_min"] <= lon <= BBOX["lon_max"])


class NodeCollector(osmium.SimpleHandler):
    """Pass 1: coordenadas de todos los nodos dentro del bbox."""

    def __init__(self):
        super().__init__()
        self.coords = {}  # ref -> (lat, lon)

    def node(self, n):
        loc = n.location
        if loc.valid():
            lat, lon = loc.lat, loc.lon
            if in_bbox(lat, lon):
                self.coords[n.id] = (lat, lon)


class WayCollector(osmium.SimpleHandler):
    """Pass 2: vialidades del bbox cuyos nodos ya tenemos."""

    def __init__(self, coords):
        super().__init__()
        self.coords = coords
        self.ways = []

    def way(self, w):
        hw = w.tags.get("highway")
        if hw not in CLASSES:
            return
        refs = [n.ref for n in w.nodes]
        # recortar al tramo contiguo que cae dentro del bbox
        runs, cur = [], []
        for r in refs:
            if r in self.coords:
                cur.append(r)
            else:
                if len(cur) >= 2:
                    runs.append(cur)
                cur = []
        if len(cur) >= 2:
            runs.append(cur)
        if not runs:
            return
        oneway = w.tags.get("oneway", "no")
        if w.tags.get("junction") in ("roundabout", "circular"):
            oneway = "yes"
        if oneway in ("yes", "1", "true"):
            d = 1
        elif oneway == "-1":
            d = -1
        else:
            d = 0
        name = w.tags.get("name") or w.tags.get("name:es") or ""
        ref = w.tags.get("ref") or ""
        ms = w.tags.get("maxspeed", "")
        try:
            maxspeed = int(str(ms).split()[0]) if str(ms).strip().split()[0].isdigit() else 0
        except Exception:
            maxspeed = 0
        for run in runs:
            self.ways.append({
                "name": name, "ref": ref, "cls": hw, "d": d,
                "maxspeed": maxspeed or 0, "refs": run,
            })


# ---------- utilidades geométricas ----------

def hav(a, b):
    lat1, lon1, lat2, lon2 = math.radians(a[0]), math.radians(a[1]), math.radians(b[0]), math.radians(b[1])
    dlat, dlon = lat2 - lat1, lon2 - lon1
    h = math.sin(dlat / 2) ** 2 + math.cos(lat1) * math.cos(lat2) * math.sin(dlon / 2) ** 2
    return 2 * 6371000 * math.asin(math.sqrt(h))


def path_len(pts):
    return sum(hav(pts[i], pts[i + 1]) for i in range(len(pts) - 1))


def _perp(p, a, b):
    (lat, lon), (lat1, lon1), (lat2, lon2) = p, a, b
    # distancia aproximada en metros del punto a la recta
    dx, dy = (lon2 - lon1) * 111320 * math.cos(math.radians(lat1)), (lat2 - lat1) * 110540
    if dx == 0 and dy == 0:
        return hav(p, a)
    t = ((lon - lon1) * 111320 * math.cos(math.radians(lat1)) * dx + (lat - lat1) * 110540 * dy) / (dx * dx + dy * dy)
    t = max(0, min(1, t))
    proj = (lat1 + t * (lat2 - lat1), lon1 + t * (lon2 - lon1))
    return hav(p, proj)


def simplify(pts, tol=6.0):
    if len(pts) <= 2:
        return pts
    dmax, idx = 0.0, 0
    for i in range(1, len(pts) - 1):
        d = _perp(pts[i], pts[0], pts[-1])
        if d > dmax:
            dmax, idx = d, i
    if dmax > tol:
        return simplify(pts[:idx + 1], tol)[:-1] + simplify(pts[idx:], tol)
    return [pts[0], pts[-1]]


def main(pbf_path, out_path):
    print("Pass 1: recolectando nodos del bbox ...")
    nc = NodeCollector()
    nc.apply_file(pbf_path)
    print(f"  nodos en bbox: {len(nc.coords):,}")

    print("Pass 2: recolectando vialidades ...")
    wc = WayCollector(nc.coords)
    wc.apply_file(pbf_path)
    print(f"  tramos: {len(wc.ways):,}")

    # nodos de intersección (usados por 2+ tramos o extremos)
    cnt = Counter()
    for w in wc.ways:
        for r in w["refs"]:
            cnt[r] += 1
    junctions = {r for r, c in cnt.items() if c >= 2}

    nodes = []            # [lat, lon]
    node_idx = {}         # ref -> índice

    def ref_idx(r):
        if r not in node_idx:
            node_idx[r] = len(nodes)
            nodes.append(nc.coords[r])
        return node_idx[r]

    edges = []
    for w in wc.ways:
        refs = w["refs"]
        # cortar en intersecciones
        cuts = [0]
        for i in range(1, len(refs) - 1):
            if refs[i] in junctions:
                cuts.append(i)
        cuts.append(len(refs) - 1)
        for k in range(len(cuts) - 1):
            i, j = cuts[k], cuts[k + 1]
            run = refs[i:j + 1]
            if len(run) < 2:
                continue
            pts = [nc.coords[r] for r in run]
            simp = simplify(pts, 6.0)
            if len(simp) < 2:
                simp = [pts[0], pts[-1]]
            length = path_len(simp)
            if length < 8:
                continue
            a, b = ref_idx(run[0]), ref_idx(run[-1])
            if a == b and length < 200:
                continue
            speed = w["maxspeed"] if 20 <= w["maxspeed"] <= 110 else CLASSES[w["cls"]]
            edges.append({
                "a": a, "b": b,
                "n": w["name"], "r": w["ref"], "c": w["cls"],
                "d": w["d"], "m": round(length), "k": speed,
                "g": [[round(la, 5), round(lo, 5)] for la, lo in simp],
            })

    print(f"  nodos grafo: {len(nodes):,}  aristas: {len(edges):,}")

    out = {
        "meta": {
            "generator": "RutaPesada build_network.py",
            "source": "OpenStreetMap / Geofabrik",
            "bbox": [BBOX["lat_min"], BBOX["lon_min"], BBOX["lat_max"], BBOX["lon_max"]],
        },
        "nodes": [[round(la, 5), round(lo, 5)] for la, lo in nodes],
        "edges": edges,
    }
    with open(out_path, "w") as f:
        json.dump(out, f, separators=(",", ":"))
    import os
    print(f"  escrito {out_path} ({os.path.getsize(out_path)/1e6:.1f} MB)")


if __name__ == "__main__":
    main(sys.argv[1], sys.argv[2])
