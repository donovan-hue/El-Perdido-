#!/usr/bin/env node
/**
 * RutaPesada · build.js — ejecutado por Vercel durante el despliegue.
 * Construye la red vial NACIONAL (toda la República Mexicana):
 *  - Carreteras federales (motorway/trunk/primary + ramps) en 6 tiles Overpass.
 *  - Calles urbanas (secondary/tertiary + ramps) en las principales zonas
 *    metropolitanas: ZMG, CDMX, Monterrey, Puebla, Tijuana, León, Juárez.
 *  - Detección de LIBRAMIENTOS / anillos viales (corredores de evasión urbana).
 * Genera el formato compacto v2 (nodos polyline + aristas array) y copia la
 * aplicación estática a public/. Si todo falla, red "lite" de respaldo.
 *
 * Uso: node build.js [--quick]        (--quick: solo corredor occidente/centro + ZMG)
 *      FORCE_REBUILD=1 node build.js  (ignora caché)
 */
const fs = require("fs");
const path = require("path");

const BUILD_VERSION = 2;

const CLASSES = ["motorway","motorway_link","trunk","trunk_link","primary","primary_link",
                 "secondary","secondary_link","tertiary","tertiary_link"];

/* espaciamiento de densificación por clase (m) */
const SPACING = { motorway: 250, motorway_link: 60, trunk: 300, trunk_link: 60,
  primary: 400, primary_link: 60, secondary: 90, secondary_link: 50,
  tertiary: 90, tertiary_link: 50 };

/* tiles nacionales: autopistas, autovías y carreteras primarias */
const NAT_TILES = [
  { id: "noroeste",    latMin: 22.4, latMax: 32.8,  lonMin: -118.6, lonMax: -105.5, cls: "motorway|trunk|primary" },
  { id: "norte",       latMin: 22.4, latMax: 32.8,  lonMin: -105.5, lonMax: -96.4,  cls: "motorway|trunk|primary" },
  { id: "occidente",   latMin: 18.6, latMax: 22.4,  lonMin: -107.5, lonMax: -99.5,  cls: "motorway|trunk|primary" },
  { id: "centro-este", latMin: 18.6, latMax: 22.4,  lonMin: -99.5,  lonMax: -86.6,  cls: "motorway|trunk|primary" },
  { id: "sur-oeste",   latMin: 14.2, latMax: 18.6,  lonMin: -106.0, lonMax: -100.5, cls: "motorway|trunk|primary" },
  { id: "sur-este",    latMin: 14.2, latMax: 18.6,  lonMin: -100.5, lonMax: -95.0,  cls: "motorway|trunk|primary" },
  { id: "sureste",     latMin: 14.2, latMax: 18.6,  lonMin: -95.0,  lonMax: -86.6,  cls: "motorway|trunk|primary" },
];

/* zonas metropolitanas: detalle urbano (secundarias/terciarias) */
const METRO_TILES = [
  { id: "zmg",      latMin: 20.45, latMax: 20.95,  lonMin: -103.72, lonMax: -103.02 },
  { id: "cdmx",     latMin: 19.02, latMax: 19.62,  lonMin: -99.40,  lonMax: -98.85 },
  { id: "mty",      latMin: 25.45, latMax: 25.85,  lonMin: -100.48, lonMax: -99.90 },
  { id: "puebla",   latMin: 18.85, latMax: 19.18,  lonMin: -98.38,  lonMax: -97.90 },
  { id: "tijuana",  latMin: 32.30, latMax: 32.62,  lonMin: -117.16, lonMax: -116.55 },
  { id: "leon",     latMin: 21.02, latMax: 21.28,  lonMin: -101.88, lonMax: -101.50 },
  { id: "juarez",   latMin: 31.50, latMax: 31.85,  lonMin: -106.60, lonMax: -106.20 },
];

const QUICK = process.argv.includes("--quick");

const MIRRORS = [
  "https://overpass-api.de/api/interpreter",
  "https://maps.mail.ru/osm/tools/overpass/api/interpreter",
  "https://overpass.kumi.systems/api/interpreter",
  "https://overpass.private.coffee/api/interpreter",
  "https://overpass.osm.jp/api/interpreter",
];
/* mirror que ya respondió bien: se intenta primero en los tiles siguientes */
let preferredMirror = null;

/* ---------------- libramientos ---------------- */
function isLib(label, ref) {
  const s = ((label || "") + " " + (ref || ""))
    .normalize("NFD").replace(/[\u0300-\u036f]/g, "").toUpperCase();
  return /\bLIB\b|LIBRAMIENTO|LIB\.|BYPASS|CIRCUNVALAC|SUPERLIB|ANILLO/.test(s);
}

/* ---------------- polyline (precisión 5) ---------------- */
function encodePolyline(pts, precision = 5) {
  const factor = 10 ** precision;
  let lastLat = 0, lastLon = 0, out = "";
  const enc = (v) => {
    let v2 = v < 0 ? ~(v << 1) : (v << 1);
    let s = "";
    while (v2 >= 0x20) { s += String.fromCharCode((0x20 | (v2 & 0x1f)) + 63); v2 >>>= 5; }
    return s + String.fromCharCode(v2 + 63);
  };
  for (const [lat, lon] of pts) {
    const la = Math.round(lat * factor), lo = Math.round(lon * factor);
    out += enc(la - lastLat) + enc(lo - lastLon);
    lastLat = la; lastLon = lo;
  }
  return out;
}

/* ---------------- geometría ---------------- */
const hav = (a, b) => {
  const R = 6371000, dLat = (b[0] - a[0]) * Math.PI / 180, dLon = (b[1] - a[1]) * Math.PI / 180;
  const la1 = a[0] * Math.PI / 180, la2 = b[0] * Math.PI / 180;
  const h = Math.sin(dLat / 2) ** 2 + Math.cos(la1) * Math.cos(la2) * Math.sin(dLon / 2) ** 2;
  return 2 * R * Math.asin(Math.sqrt(h));
};
const pathLen = (pts) => pts.reduce((s, _, i) => i ? s + hav(pts[i - 1], pts[i]) : 0, 0);

function perp(p, a, b) {
  const dx = (b[1] - a[1]) * 111320 * Math.cos(a[0] * Math.PI / 180);
  const dy = (b[0] - a[0]) * 110540;
  if (!dx && !dy) return hav(p, a);
  let t = ((p[1] - a[1]) * 111320 * Math.cos(a[0] * Math.PI / 180) * dx + (p[0] - a[0]) * 110540 * dy) / (dx * dx + dy * dy);
  t = Math.max(0, Math.min(1, t));
  return hav(p, [a[0] + t * (b[0] - a[0]), a[1] + t * (b[1] - a[1])]);
}
function simplify(pts, tol = 6) {
  if (pts.length <= 2) return pts;
  let dmax = 0, idx = 0;
  for (let i = 1; i < pts.length - 1; i++) {
    const d = perp(pts[i], pts[0], pts[pts.length - 1]);
    if (d > dmax) { dmax = d; idx = i; }
  }
  return dmax > tol
    ? simplify(pts.slice(0, idx + 1), tol).slice(0, -1).concat(simplify(pts.slice(idx), tol))
    : [pts[0], pts[pts.length - 1]];
}

/* ---------------- grafo ---------------- */
function buildFromWays(ways) {
  const cnt = new Map();
  for (const w of ways) for (const r of w.refs) if (r != null) cnt.set(r, (cnt.get(r) || 0) + 1);
  const junctions = new Set([...cnt.entries()].filter(([, c]) => c >= 2).map(([r]) => r));

  const nodes = [], nodeIdx = new Map(), names = [], nameIdx = new Map();
  const idxOf = (lat, lon) => {
    const key = lat + "," + lon;
    if (!nodeIdx.has(key)) { nodeIdx.set(key, nodes.length); nodes.push([lat, lon]); }
    return nodeIdx.get(key);
  };
  const nameOf = (label) => {
    if (!label) return -1;
    if (!nameIdx.has(label)) { nameIdx.set(label, names.length); names.push(label); }
    return nameIdx.get(label);
  };

  const edges = [];
  let libCount = 0;
  for (const w of ways) {
    const label = w.tags.name || w.tags["name:es"] || w.tags.ref || "";
    const cls = CLASSES.indexOf(w.tags.highway);
    if (cls < 0) continue;
    const lib = isLib(label, w.tags.ref) ? 1 : 0;
    const toll = (w.tags.toll === "yes" || w.tags.toll === "true") ? 2 : 0;
    const flag = lib | toll;
    let oneway = w.tags.oneway || "no";
    if (w.tags.junction === "roundabout" || w.tags.junction === "circular") oneway = "yes";
    const d = ["yes", "1", "true"].includes(oneway) ? 1 : oneway === "-1" ? -1 : 0;

    const cuts = [0];
    for (let i = 1; i < w.refs.length - 1; i++) if (junctions.has(w.refs[i])) cuts.push(i);
    cuts.push(w.refs.length - 1);

    for (let k = 0; k < cuts.length - 1; k++) {
      const run = w.refs.slice(cuts[k], cuts[k + 1] + 1);
      const pts = run.map(r => w.coord.get(r)).filter(Boolean);
      if (pts.length < 2) continue;
      const simp = simplify(pts, 6);
      if (pathLen(simp) < 8) continue;
      const spacing = SPACING[w.tags.highway] || 100;
      // densificar ~spacing metros
      const keep = [0];
      let last = 0;
      for (let i = 1; i < simp.length - 1; i++) {
        if (hav(simp[last], simp[i]) >= spacing) { keep.push(i); last = i; }
      }
      if (keep[keep.length - 1] !== simp.length - 1) keep.push(simp.length - 1);
      for (let i = 0; i < keep.length - 1; i++) {
        const p = simp[keep[i]], q = simp[keep[i + 1]];
        // subdividir tramos largos (carreteras rectas) para snap y geometría precisos
        const segLen = hav(p, q);
        const parts = Math.max(1, Math.min(Math.ceil(segLen / spacing), 800));
        for (let s = 0; s < parts; s++) {
          const t0 = s / parts, t1 = (s + 1) / parts;
          const pm = [p[0] + (q[0] - p[0]) * t0, p[1] + (q[1] - p[1]) * t0];
          const qm = [p[0] + (q[0] - p[0]) * t1, p[1] + (q[1] - p[1]) * t1];
          const a = idxOf(pm[0], pm[1]), b = idxOf(qm[0], qm[1]);
          if (a === b) continue;
          const e = [a, b, nameOf(label), cls, d, Math.round(hav(pm, qm))];
          if (flag) e.push(flag);
          if (lib) libCount++;
          edges.push(e);
        }
      }
    }
  }
  return {
    meta: {
      generator: "RutaPesada build.js (Overpass nacional)",
      source: "OpenStreetMap",
      buildVersion: BUILD_VERSION,
      ways: ways.length, nodes: nodes.length, edges: edges.length, libEdges: libCount,
    },
    classes: CLASSES, names, nodes, edges,
    libCount,
  };
}

/* ---------------- red lite de respaldo (ZMG) ---------------- */
function liteNetwork() {
  const N = [
    [20.7500,-103.5520],[20.7620,-103.4300],[20.7420,-103.3350],[20.7100,-103.2560],
    [20.6830,-103.1830],[20.6420,-103.1660],[20.5900,-103.2180],[20.5560,-103.2660],
    [20.5230,-103.3340],[20.5000,-103.4180],[20.5240,-103.4930],[20.5930,-103.5560],
    [20.6740,-103.5720],[20.6452,-103.3882],[20.5560,-103.4080],[20.6546,-103.3251],
    [20.6774,-103.3475],[20.6405,-103.2933],[20.6780,-103.3900],[20.6260,-103.2330],
    [20.5218,-103.3110],[20.6714,-103.3748],[20.7073,-103.4176],[20.5842,-103.3383],
    [20.6142,-103.3105],[20.6725,-103.3367],[20.6630,-103.3403],[20.6284,-103.3978],
  ];
  const chains = [
    { n: "Anillo Periférico", c: 2, idx: [0,1,2,3,4,5,6,7,8,9,10,11,12] },
    { n: "Av. López Mateos", c: 4, idx: [13,27,14] },
    { n: "Calzada Lázaro Cárdenas", c: 2, idx: [2,15,16,17] },
    { n: "Carretera a Zapotlanejo", c: 2, idx: [16,3,4] },
    { n: "Carretera a Chapala", c: 2, idx: [15,20,7] },
    { n: "Av. 8 de Julio", c: 4, idx: [21,16] },
    { n: "Av. Patria", c: 6, idx: [22,18,13] },
    { n: "Calzada Independencia", c: 4, idx: [16,25,26] },
    { n: "Av. Revolución", c: 6, idx: [24,17,18] },
    { n: "Carretera a Colima", c: 2, idx: [14,27] },
    { n: "Circuito Metropolitano Sur", c: 0, idx: [8,23,27,14] },
    { n: "Av. Toluca", c: 6, idx: [24,17] },
    { n: "Av. Vallarta", c: 4, idx: [16,18,22] },
    { n: "Libramiento Sur de Guadalajara", c: 0, idx: [7,23] },
  ];
  const names = chains.map(c => c.n);
  const edges = [];
  for (const ch of chains) {
    const lib = isLib(ch.n, "") ? 1 : 0;
    for (let i = 0; i < ch.idx.length - 1; i++) {
      const a = ch.idx[i], b = ch.idx[i + 1];
      const e = [a, b, chains.indexOf(ch), ch.c, 0, Math.round(hav(N[a], N[b]))];
      if (lib) e.push(1);
      edges.push(e);
    }
  }
  return {
    meta: { generator: "RutaPesada build.js (modo lite)", lite: true, buildVersion: BUILD_VERSION,
      source: "corredores embebidos", ways: chains.length, nodes: N.length, edges: edges.length, libEdges: 0 },
    classes: CLASSES, names, nodes: N, edges,
  };
}

/* ---------------- compactación v2 ---------------- */
function compactNet(raw) {
  return {
    meta: raw.meta,
    classes: CLASSES,
    names: raw.names,
    nodes: encodePolyline(raw.nodes),
    edges: raw.edges,
  };
}

/* ---------------- caché por tile (reanuda entre builds) ---------------- */
const TILE_CACHE_DIRS = [
  path.join(__dirname, "data", "tiles"),
  path.join(__dirname, ".vercel", "cache", "rutapesada", "tiles"),
];
function loadTileCache(id) {
  for (const dir of TILE_CACHE_DIRS) {
    const f = path.join(dir, id + ".json");
    if (!fs.existsSync(f)) continue;
    try {
      const d = JSON.parse(fs.readFileSync(f, "utf8"));
      if (!Array.isArray(d.ways)) continue;
      return d.ways.map(w => ({
        id: w.id, refs: w.refs, tags: w.tags,
        coord: new Map(w.geom.map(g => [g[0], [g[1], g[2]]])),
      }));
    } catch (_) { /* caché corrupta: ignorar */ }
  }
  return null;
}
function saveTileCache(id, ways) {
  const d = { id, savedAt: new Date().toISOString(), ways: ways.map(w => ({
    id: w.id, refs: w.refs, tags: w.tags,
    geom: [...w.coord.entries()].map(([r, c]) => [r, c[0], c[1]]),
  })) };
  const json = JSON.stringify(d);
  for (const dir of TILE_CACHE_DIRS) {
    try { fs.mkdirSync(dir, { recursive: true }); fs.writeFileSync(path.join(dir, id + ".json"), json); }
    catch (_) { /* sin caché no pasa nada */ }
  }
}

/* ---------------- descarga Overpass ---------------- */
async function fetchTile(tile, minWays, deadline) {
  const query = `[out:json][timeout:600];\nway["highway"~"^(${tile.cls})(_link)?$"](${tile.latMin},${tile.lonMin},${tile.latMax},${tile.lonMax});\nout geom;`;
  const order = preferredMirror
    ? [preferredMirror, ...MIRRORS.filter(m => m !== preferredMirror)]
    : MIRRORS;
  for (let mi = 0; mi < order.length; mi++) {
    if (Date.now() > deadline) break;
    const url = order[mi];
    for (let attempt = 0; attempt < 2; attempt++) {
      if (Date.now() > deadline) break;
      try {
        console.log(`  [${tile.id}] mirror: ${url}${attempt ? " (reintento)" : ""}`);
        const ctrl = new AbortController();
        const t = setTimeout(() => ctrl.abort(), Math.max(1000, Math.min(150000, deadline - Date.now())));
        const res = await fetch(url, {
          method: "POST",
          headers: { "Content-Type": "application/x-www-form-urlencoded", "User-Agent": "RutaPesada/2.0 (app build)" },
          body: "data=" + encodeURIComponent(query),
          signal: ctrl.signal,
        });
        clearTimeout(t);
        if (res.status === 429 || res.status === 504 || res.status === 502) {
          console.log(`  [${tile.id}] http ${res.status}, esperando 8 s…`);
          await new Promise(r => setTimeout(r, 8000));
          continue; // reintentar mismo mirror
        }
        const json = JSON.parse(await res.text());
        if (json.remark) throw new Error("overpass: " + String(json.remark).slice(0, 80));
        if (!Array.isArray(json.elements)) throw new Error("respuesta sin elementos");
        const ways = (json.elements || []).filter(e => e.type === "way" && e.geometry && e.nodes && e.tags && e.tags.highway);
        console.log(`  [${tile.id}] ${ways.length} vialidades`);
        if (ways.length < minWays) throw new Error("respuesta insuficiente (" + ways.length + ")");
        preferredMirror = url; // recordar el mirror que funciona
        return ways.map(w => ({
          id: w.id,
          refs: w.nodes,
          tags: w.tags,
          coord: new Map(w.geometry.map((g, i) => [w.nodes[i], [g.lat, g.lon]])),
        }));
      } catch (err) {
        console.log(`  [${tile.id}] falló:`, err.message);
        break; // siguiente mirror
      }
    }
  }
  return null;
}

/* ---------------- subdivisión adaptativa ----------------
   Si Overpass satura un tile completo (502/504 persistentes), se parte en
   cuadrantes más ligeros (hasta 4×4): consultas pequeñas pasan la cola. */
function splitQuad(tile) {
  const out = [];
  for (let r = 0; r < 2; r++) for (let c = 0; c < 2; c++) {
    out.push({
      ...tile,
      id: `${tile.id}#${r}${c}`,
      latMin: tile.latMin + (tile.latMax - tile.latMin) * r / 2,
      latMax: tile.latMin + (tile.latMax - tile.latMin) * (r + 1) / 2,
      lonMin: tile.lonMin + (tile.lonMax - tile.lonMin) * c / 2,
      lonMax: tile.lonMin + (tile.lonMax - tile.lonMin) * (c + 1) / 2,
    });
  }
  return out;
}

async function fetchTileDeep(tile, minWays, deadline, depth = 0) {
  const direct = await fetchTile(tile, depth === 0 ? minWays : 0, deadline);
  if (direct && direct.length) return { ways: direct, failed: 0 };
  if (direct && depth > 0) return { ways: [], failed: 0 }; // zona sin vialidades (respuesta válida)
  if (depth >= 2 || Date.now() > deadline) return { ways: null, failed: 1 };
  let ways = [], failed = 0, got = 0, empty = 0;
  for (const part of splitQuad(tile)) {
    const r = await fetchTileDeep(part, minWays, deadline, depth + 1);
    if (r.ways && r.ways.length) { got++; ways = ways.concat(r.ways); }
    else if (r.ways) empty++;
    else failed++;
  }
  if (got) return { ways, failed };
  return empty ? { ways: [], failed } : { ways: null, failed };
}

async function fetchNetwork() {
  // subdividir tiles nacionales en cuadrantes: consultas más ligeras = más confiables
  const subdivide = (tiles, cols = 2, rows = 2) => tiles.flatMap(t => {
    const out = [];
    for (let r = 0; r < rows; r++) for (let c = 0; c < cols; c++) {
      out.push({
        ...t,
        id: `${t.id}-${r}${c}`,
        latMin: t.latMin + (t.latMax - t.latMin) * r / rows,
        latMax: t.latMin + (t.latMax - t.latMin) * (r + 1) / rows,
        lonMin: t.lonMin + (t.lonMax - t.lonMin) * c / cols,
        lonMax: t.lonMin + (t.lonMax - t.lonMin) * (c + 1) / cols,
      });
    }
    return out;
  });
  const tiles = QUICK
    ? [NAT_TILES[2], NAT_TILES[3], METRO_TILES[0]]
    : [...METRO_TILES, ...subdivide(NAT_TILES)]; // metrópoli primero: lo que más usa el usuario
  const seen = new Map();
  const missing = [];
  const partial = [];
  const empty = [];
  const globalDeadline = Date.now() + 40 * 60 * 1000; // nunca superar 45 min de build
  let fromCache = 0;
  for (let i = 0; i < tiles.length; i++) {
    let tile = tiles[i];
    const isMetro = !tile.cls;
    if (isMetro) tile = { ...tile, cls: "secondary|tertiary" };
    console.log(`Tile ${i + 1}/${tiles.length}: ${tile.id}`);
    const minWays = isMetro ? 30 : 25;
    const cached = loadTileCache(tile.id);
    if (cached && (cached.length >= minWays || cached.length === 0)) {
      console.log(`  [${tile.id}] ${cached.length} vialidades (cache local)`);
      fromCache++;
      for (const w of cached) if (!seen.has(w.id)) seen.set(w.id, w);
      continue;
    }
    if (Date.now() > globalDeadline) {
      console.log(`  [${tile.id}] omitido: presupuesto global agotado`);
      missing.push(tile.id);
      continue;
    }
    const deadline = Math.min(Date.now() + 8 * 60 * 1000, globalDeadline);
    const res = await fetchTileDeep(tile, minWays, deadline);
    if (!res.ways) { missing.push(tile.id); continue; }
    if (res.failed) {
      partial.push(tile.id);
      console.log(`  [${tile.id}] parcial: ${res.failed} cuadrante(s) sin datos (se omite caché para reintentar)`);
    } else {
      if (!res.ways.length) {
        empty.push(tile.id);
        console.log(`  [${tile.id}] sin vialidades registradas en la zona (respuesta válida)`);
      }
      saveTileCache(tile.id, res.ways);
    }
    for (const w of res.ways) if (!seen.has(w.id)) seen.set(w.id, w);
  }
  return { ways: [...seen.values()], missing, partial, empty, fromCache };
}

/* ---------------- main ---------------- */
async function main() {
  const pub = path.join(__dirname, "public");
  fs.mkdirSync(path.join(pub, "data"), { recursive: true });
  fs.mkdirSync(path.join(__dirname, "data"), { recursive: true });

  // copiar estáticos (solo los que existan)
  for (const f of ["index.html", "README.md", "sw.js"]) {
    const src = path.join(__dirname, f);
    if (fs.existsSync(src)) fs.copyFileSync(src, path.join(pub, f));
  }
  for (const dir of ["css", "js"]) {
    const srcDir = path.join(__dirname, dir);
    if (!fs.existsSync(srcDir)) continue;
    fs.mkdirSync(path.join(pub, dir), { recursive: true });
    for (const f of fs.readdirSync(srcDir)) {
      fs.copyFileSync(path.join(srcDir, f), path.join(pub, dir, f));
    }
  }

  const outNet = path.join(pub, "data", "network.json");

  // reutilizar red cacheada si coincide la versión y fue completa
  if (!process.env.FORCE_REBUILD && fs.existsSync(outNet)) {
    try {
      const prev = JSON.parse(fs.readFileSync(outNet, "utf8"));
      if (prev.meta && prev.meta.buildVersion === BUILD_VERSION && prev.meta.complete) {
        console.log(`Red nacional cacheada (v${BUILD_VERSION}, ${prev.meta.nodes} nodos) — se reutiliza.`);
        fs.writeFileSync(path.join(__dirname, "data", "network.json"), fs.readFileSync(outNet));
        console.log("BUILD OK (cache)");
        return;
      }
    } catch (_) { /* reconstruir */ }
  }

  // red vial (nunca debe tumbar el build)
  let raw;
  try {
    console.log(QUICK ? "Descarga rápida (corredor centro-occidente + ZMG)…" : "Descargando red vial nacional desde Overpass…");
    const { ways, missing, partial, empty, fromCache } = await fetchNetwork();
    console.log("mem tras fetch:", Math.round(process.memoryUsage().rss / 1e6), "MB RSS,", ways.length, "vialidades");
    if (ways.length) {
      raw = buildFromWays(ways);
      console.log("mem tras grafo:", Math.round(process.memoryUsage().rss / 1e6), "MB RSS");
      raw.meta.complete = missing.length === 0 && partial.length === 0;
      raw.meta.missingTiles = missing;
      raw.meta.partialTiles = partial;
      raw.meta.emptyTiles = empty;
      raw.meta.tilesFromCache = fromCache || 0;
      raw.meta.fetchedAt = new Date().toISOString();
      console.log(`Red real: ${raw.nodes.length} nodos, ${raw.edges.length} aristas, ${raw.libCount} tramos de libramiento`);
      if (missing.length) console.log("AVISO tiles omitidos:", missing.join(", "));
      if (partial.length) console.log("AVISO tiles parciales:", partial.join(", "));
      if (empty.length) console.log("AVISO tiles sin vialidades:", empty.join(", "));
    } else {
      throw new Error("sin datos Overpass");
    }
  } catch (err) {
    console.log("AVISO:", err.message, "— usando red lite embebida");
    raw = liteNetwork();
    raw.meta.complete = false;
    raw.meta.missingTiles = ["(lite)"];
  }

  const net = compactNet(raw);
  const json = JSON.stringify(net);
  fs.writeFileSync(outNet, json);
  fs.writeFileSync(path.join(__dirname, "data", "network.json"), json);
  console.log("network.json:", (Buffer.byteLength(json) / 1e6).toFixed(2), "MB");

  // verificación de integridad: hashes MD5 de todos los archivos publicados
  const crypto = require("crypto");
  const walk = (dir) => fs.readdirSync(dir, { withFileTypes: true }).flatMap(d =>
    d.isDirectory() ? walk(path.join(dir, d.name)) : [path.join(dir, d.name)]);
  console.log("— MD5 de archivos publicados —");
  for (const f of walk(pub)) {
    const h = crypto.createHash("md5").update(fs.readFileSync(f)).digest("hex");
    console.log("MD5", h, path.relative(pub, f));
  }
  const hSelf = crypto.createHash("md5").update(fs.readFileSync(__filename)).digest("hex");
  console.log("MD5", hSelf, "build.js (fuente)");
  console.log("BUILD OK");
}

if (require.main === module) {
  main().catch(err => { console.error("BUILD FAILED:", err); process.exit(1); });
}

module.exports = { encodePolyline, buildFromWays, liteNetwork, compactNet, isLib, CLASSES };
