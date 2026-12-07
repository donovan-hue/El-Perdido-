/* ============================================================
   RutaPesada · router.js — Ruteo tipo A-star / Dijkstra dependiente del horario
   ============================================================ */

const KMH_MS = 1000 / 3600;

/* Velocidades por clase (km/h) para el formato v2 (derivadas de la clase). */
const SPEED_BY_CLASS = {
  motorway: 95, motorway_link: 45, trunk: 80, trunk_link: 45, primary: 70, primary_link: 40,
  secondary: 55, secondary_link: 35, tertiary: 45, tertiary_link: 30,
};
/* Pesos de costo por clase: >1 desincentiva el paso por vialidades urbanas. */
const CLASS_W = {
  motorway: 1, motorway_link: 1, trunk: 1.02, trunk_link: 1.02, primary: 1.3, primary_link: 1.25,
  secondary: 1.55, secondary_link: 1.5, tertiary: 1.8, tertiary_link: 1.7,
};
/* Modo "evitar ciudades": penaliza más fuerte el trazo urbano. */
const CLASS_W_AVOID = {
  motorway: 1, motorway_link: 1, trunk: 1.02, trunk_link: 1.02, primary: 1.9, primary_link: 1.8,
  secondary: 2.4, secondary_link: 2.2, tertiary: 2.8, tertiary_link: 2.5,
};
const URBAN_CLS = new Set(["primary", "primary_link", "secondary", "secondary_link", "tertiary", "tertiary_link"]);

/** Decodifica coordenadas polyline (precisión 5) a [[lat,lon],…]. */
function decodePolyline(str, precision = 5) {
  const factor = 10 ** precision;
  const pts = [];
  let i = 0, lat = 0, lon = 0;
  while (i < str.length) {
    let b, shift = 0, result = 0;
    do { b = str.charCodeAt(i++) - 63; result |= (b & 0x1f) << shift; shift += 5; } while (b >= 0x20);
    lat += (result & 1) ? ~(result >> 1) : (result >> 1);
    result = 0; shift = 0;
    do { b = str.charCodeAt(i++) - 63; result |= (b & 0x1f) << shift; shift += 5; } while (b >= 0x20);
    lon += (result & 1) ? ~(result >> 1) : (result >> 1);
    pts.push([lat / factor, lon / factor]);
  }
  return pts;
}

/**
 * Reconstruye geometría, nombres y velocidades desde el formato compacto.
 * Soporta v2 (nodos polyline, aristas array [a,b,n,c,d,m,f]) y v1 (aristas objeto).
 */
function expandNet(net) {
  if (typeof net.nodes === "string") net.nodes = decodePolyline(net.nodes);
  if (net.edges.length && net.edges[0].g === undefined) {
    for (let i = 0; i < net.edges.length; i++) {
      const raw = net.edges[i];
      if (Array.isArray(raw)) {
        const e = {
          a: raw[0], b: raw[1], n: raw[2], c: raw[3], d: raw[4], m: raw[5],
          lib: !!(raw[6] & 1), toll: !!(raw[6] & 2), r: "",
        };
        e.n = e.n >= 0 ? (net.names[e.n] || "") : "";
        e.c = net.classes[e.c];
        e.k = SPEED_BY_CLASS[e.c] || 40;
        e.g = [net.nodes[e.a], net.nodes[e.b]];
        net.edges[i] = e;
      } else {
        const e = raw;
        e.g = [net.nodes[e.a], net.nodes[e.b]];
        e.n = (net.names && e.n >= 0) ? (net.names[e.n] || "") : "";
        e.r = "";
        if (net.classes) e.c = net.classes[e.c];
        if (e.lib === undefined) e.lib = false;
      }
    }
  }
  return net;
}

/** Factor de costo según clase y modo (normal | avoid). */
function costFactor(e, mode) {
  const tbl = mode === "avoid" ? CLASS_W_AVOID : CLASS_W;
  let w = tbl[e.c] !== undefined ? tbl[e.c] : 1;
  if (e.lib) w *= 0.85; // libramientos y anillos viales: corredores de evasión
  return w;
}

/** Construye la lista de adyacencia dirigida del grafo. */
function attachAdjacency(net) {
  expandNet(net);
  const adj = new Array(net.nodes.length);
  for (let i = 0; i < adj.length; i++) adj[i] = [];
  net.edges.forEach((e, ei) => {
    if (e.d !== -1) adj[e.a].push({ e: ei, to: e.b, rev: false }); // d=0 bidireccional, d=1 solo a→b
    if (e.d !== 1) adj[e.b].push({ e: ei, to: e.a, rev: true });  // d=-1 solo b→a
  });
  net.adj = adj;
  return net;
}

/* ---------- cola de prioridad ---------- */
class Heap {
  constructor() { this.a = []; }
  push(item) {
    const a = this.a; a.push(item);
    let i = a.length - 1;
    while (i > 0) {
      const p = (i - 1) >> 1;
      if (a[p].k <= item.k) break;
      a[i] = a[p]; i = p;
    }
    a[i] = item;
  }
  pop() {
    const a = this.a, top = a[0], last = a.pop();
    if (a.length) {
      let i = 0;
      a[0] = last;
      for (;;) {
        const l = 2 * i + 1, r = l + 1;
        let s = i;
        if (l < a.length && a[l].k < a[s].k) s = l;
        if (r < a.length && a[r].k < a[s].k) s = r;
        if (s === i) break;
        [a[i], a[s]] = [a[s], a[i]]; i = s;
      }
    }
    return top;
  }
  get size() { return this.a.length; }
}

/* ---------- utilidades ---------- */
function haversine(a, b) {
  const R = 6371000, dLat = (b[0] - a[0]) * Math.PI / 180, dLon = (b[1] - a[1]) * Math.PI / 180;
  const la1 = a[0] * Math.PI / 180, la2 = b[0] * Math.PI / 180;
  const h = Math.sin(dLat / 2) ** 2 + Math.cos(la1) * Math.cos(la2) * Math.sin(dLon / 2) ** 2;
  return 2 * R * Math.asin(Math.sqrt(h));
}

function bearing(p1, p2) {
  const la1 = p1[0] * Math.PI / 180, la2 = p2[0] * Math.PI / 180, dLo = (p2[1] - p1[1]) * Math.PI / 180;
  const y = Math.sin(dLo) * Math.cos(la2);
  const x = Math.cos(la1) * Math.sin(la2) - Math.sin(la1) * Math.cos(la2) * Math.cos(dLo);
  return (Math.atan2(y, x) * 180 / Math.PI + 360) % 360;
}

function travelStartBearing(edge, rev) {
  const g = edge.g, n = g.length;
  return rev ? bearing(g[n - 1], g[n - 2] || g[n - 1]) : bearing(g[0], g[1] || g[0]);
}
function travelEndBearing(edge, rev) {
  const g = edge.g, n = g.length;
  return rev ? bearing(g[1] || g[0], g[0]) : bearing(g[n - 2] || g[0], g[n - 1]);
}

function fmtDist(m) {
  return m < 950 ? `${Math.round(m / 10) * 10} m` : `${(m / 1000).toFixed(1)} km`;
}
function fmtMin(min) {
  const h = Math.floor(min / 60), m = Math.round(min % 60);
  return h ? `${h} h ${m} min` : `${m} min`;
}

/* ---------- índice de grilla para snap ---------- */
function buildGrid(net) {
  const grid = new Map();
  net.nodes.forEach((n, i) => {
    const key = `${Math.floor(n[0] * 200)}:${Math.floor(n[1] * 200)}`;
    if (!grid.has(key)) grid.set(key, []);
    grid.get(key).push(i);
  });
  return grid;
}

function nearestNode(net, grid, lat, lon) {
  let best = -1, bestD = Infinity;
  const la = Math.floor(lat * 200), lo = Math.floor(lon * 200);
  for (let dy = -3; dy <= 3; dy++) {
    for (let dx = -3; dx <= 3; dx++) {
      const cell = grid.get(`${la + dy}:${lo + dx}`);
      if (!cell) continue;
      for (const i of cell) {
        const d = haversine([lat, lon], net.nodes[i]);
        if (d < bestD) { bestD = d; best = i; }
      }
    }
  }
  if (best === -1) { // fallback global
    net.nodes.forEach((n, i) => {
      const d = haversine([lat, lon], n);
      if (d < bestD) { bestD = d; best = i; }
    });
  }
  return { idx: best, dist: bestD };
}

/* ---------- snap a nodo permitido (evita destinos dentro de zonas vedadas) ---------- */
function nodeAllowed(net, nodeIdx, opts) {
  const links = net.adj[nodeIdx];
  if (!links || !links.length) return false;
  const ctx = { profile: opts.profile, exempt: opts.exempt, day: 1, minutes: opts.minutes };
  return links.some(l => evalEdge(net.edges[l.e], ctx).status !== "blocked");
}

function nearestAllowedNode(net, grid, lat, lon, opts) {
  const first = nearestNode(net, grid, lat, lon);
  if (first.idx >= 0 && nodeAllowed(net, first.idx, opts)) return { ...first, walk: first.dist };
  // expandir búsqueda: revisar todos los nodos cercanos en anillos
  let best = -1, bestD = Infinity;
  const la = Math.floor(lat * 200), lo = Math.floor(lon * 200);
  for (let ring = 1; ring <= 25 && best === -1; ring++) {
    for (let dy = -ring; dy <= ring; dy++) {
      for (let dx = -ring; dx <= ring; dx++) {
        if (Math.max(Math.abs(dx), Math.abs(dy)) !== ring) continue;
        const cell = grid.get(`${la + dy}:${lo + dx}`);
        if (!cell) continue;
        for (const i of cell) {
          if (!nodeAllowed(net, i, opts)) continue;
          const d = haversine([lat, lon], net.nodes[i]);
          if (d < bestD) { bestD = d; best = i; }
        }
      }
    }
  }
  return { idx: best, dist: bestD, walk: bestD };
}

/* ---------- ruteo principal ---------- */
function findRoute(net, grid, from, to, opts) {
  const src = nearestAllowedNode(net, grid, from[0], from[1], opts);
  const dst = nearestAllowedNode(net, grid, to[0], to[1], opts);
  if (src.idx < 0 || dst.idx < 0) return { ok: false, reason: "Fuera de la red vial modelada." };
  if (src.idx === dst.idx) return { ok: false, reason: "Origen y destino son el mismo punto." };

  const run = (allowWindows) => dijkstra(net, src.idx, dst.idx, opts, allowWindows, "normal");
  let r = run(true);
  const alt = run(false); // ruta suponiendo salida después de la veda

  if (alt.ok && (!r.ok || alt.distance_m * 1.3 < r.distance_m)) {
    // el rodeo por corredores para "matar tiempo" no vale la pena: mejor salir a las 9:00
    alt.waitSuggestion = true;
    if (r.ok) {
      alt.warnings.push({
        rule: "espera", level: "warn", label: "Recomendado: salir a las 9:00 h",
        msg: `La ruta legal inmediata obliga a un rodeo de ${fmtDist(r.distance_m)} por corredores. Saliendo a las 9:00 h la ruta baja a ${fmtDist(alt.distance_m)} y evita la veda.`,
      });
    } else {
      alt.warnings.push({
        rule: "espera", level: "warn", label: "Salida recomendada después de las 9:00",
        msg: "No existe ruta legal a esta hora: la veda 6:00–9:00 bloquea las vialidades necesarias. La ruta mostrada es válida saliendo a partir de las 9:00 h.",
      });
    }
    r = alt;
  } else if (!r.ok) {
    r = alt.ok ? alt : r;
  }

  // si la ruta mostrada es "saliendo a las 9:00", los avisos de veda ya no aplican
  if (r.ok && r.waitSuggestion) {
    r.warnings = r.warnings.filter(w => w.rule === "espera" || (w.rule !== "veda-amg" && w.rule !== "lopez-sur"));
  }

  /* --- sugerencia de libramientos (evitar travesías urbanas) --- */
  if (r.ok && !opts.avoidCities) {
    const altLib = dijkstra(net, src.idx, dst.idx, opts, true, "avoid");
    if (altLib.ok) {
      const urbA = r.distance_m ? r.urban_m / r.distance_m : 0;
      const urbC = altLib.distance_m ? altLib.urban_m / altLib.distance_m : 0;
      if (urbA >= 0.20 && urbC <= urbA * 0.5 && altLib.distance_m <= r.distance_m * 1.18) {
        altLib.libSuggestion = true;
        r.altLib = altLib;
        const extra = altLib.distance_m - r.distance_m;
        r.warnings.push({
          rule: "libramientos", level: "info",
          label: "Ruta alternativa por libramientos disponible",
          msg: `Tu ruta usa ${fmtDist(r.urban_m)} de vialidades urbanas. La alternativa (línea punteada) ${extra > 0 ? `añade ${fmtDist(extra)} pero ` : ""}evita travesías de ciudad por libramientos y anillos viales. Activa "Evitar ciudades" para trazarla como ruta principal.`,
        });
      }
    }
  } else if (r.ok && opts.avoidCities && r.distance_m && r.urban_m / r.distance_m > 0.25) {
    r.warnings.push({
      rule: "libramientos", level: "info",
      label: "Tramo urbano inevitable",
      msg: "No existe un libramiento completo que evite las vialidades urbanas de este corredor; la ruta ya aplica la máxima penalización a calles de ciudad.",
    });
  }

  if (r.ok) {
    // caminatas de acceso si el punto solicitado no es accesible para la unidad
    const walkLabel = (w, tipo) => w > 2000
      ? `${tipo} a ${fmtDist(w)} de la red de carreteras`
      : `${tipo} · caminata de ${fmtDist(w)}`;
    const walkMsg = (w) => w > 2000
      ? "El punto solicitado queda fuera de la red modelada de carreteras y vialidades principales; la ruta inicia/termina en el enlace vial más cercano. Considera una unidad local para la última milla."
      : "La unidad no puede llegar exactamente al punto (zona vedada o restringida). La ruta usa la vialidad legal más cercana; considera una unidad menor para la entrega.";
    if (src.walk > 300) {
      r.warnings.push({
        rule: "acceso", level: "warn", label: walkLabel(src.walk, "Acceso restringido en el origen"),
        msg: walkMsg(src.walk),
      });
    }
    if (dst.walk > 300) {
      r.warnings.push({
        rule: "acceso", level: "warn", label: walkLabel(dst.walk, "Última milla restringida"),
        msg: walkMsg(dst.walk),
      });
    }
    r.walkTotal = src.walk + dst.walk;
  }
  return r;
}

function dijkstra(net, src, dst, opts, allowWindows, costMode = "normal") {
  const N = net.nodes.length;
  const dist = new Float64Array(N).fill(Infinity);
  const arrive = new Float64Array(N).fill(Infinity); // segundos absolutos
  const parent = new Int32Array(N).fill(-1);
  const pEdge = new Int32Array(N).fill(-1);
  const heap = new Heap();
  dist[src] = 0; arrive[src] = opts.minutes * 60;
  heap.push({ n: src, k: 0 });

  const blockedEdges = new Set();

  while (heap.size) {
    const cur = heap.pop();
    if (cur.n === dst) break;
    if (cur.k > dist[cur.n]) continue;

    for (const link of net.adj[cur.n]) {
      const e = net.edges[link.e];
      if (blockedEdges.has(link.e)) continue;

      // --- evaluación de reglas en el momento de ingresar a la arista ---
      const tAbs = arrive[cur.n];
      const minutes = (((tAbs % 86400) + 86400) % 86400) / 60;
      const ctx = { profile: opts.profile, exempt: opts.exempt, day: 1, minutes };
      const ev = evalEdge(e, ctx);
      let blocked = ev.status === "blocked";
      if (blocked && allowWindows === false) {
        // al ignorar ventanas horarias: solo cuentan prohibiciones 24/7
        const onlyWindows = ev.hits.filter(h => h.level === "blocked")
          .every(h => h.rule === "veda-amg" || h.rule === "lopez-sur");
        if (onlyWindows) blocked = false;
      }
      if (blocked) { blockedEdges.add(link.e); continue; }

      // --- costo ---
      let sec = (e.m / (e.k * KMH_MS)) * costFactor(e, costMode);
      if (ev.status === "warn") sec *= 1.6; // preferir evitar corredores/avisos
      if (link.rev) sec *= 1.02;
      if (pEdge[cur.n] >= 0) {
        const pe = net.edges[pEdge[cur.n]];
        const prevRev = (cur.n === pe.a); // llegamos recorriendo pe desde b→a
        const b1 = travelEndBearing(pe, prevRev);
        const b2 = travelStartBearing(e, link.rev);
        let delta = Math.abs(b1 - b2); if (delta > 180) delta = 360 - delta;
        if (delta > 25) sec += (delta > 120 ? 25 : 10); // penalización de giro
      }
      const nd = dist[cur.n] + sec;
      if (nd < dist[link.to]) {
        dist[link.to] = nd;
        arrive[link.to] = tAbs + sec;
        parent[link.to] = cur.n;
        pEdge[link.to] = link.e;
        heap.push({ n: link.to, k: nd });
      }
    }
  }

  if (dist[dst] === Infinity) return { ok: false };

  // reconstruir
  const pathEdges = [], pathNodes = [];
  for (let v = dst; v !== src; v = parent[v]) {
    pathNodes.push(v);
    pathEdges.push(pEdge[v]);
    if (parent[v] === -1) return { ok: false };
  }
  pathNodes.push(src);
  pathEdges.reverse(); pathNodes.reverse();

  // geometría orientada + tiempo real de viaje + métricas urbana/libramiento
  const coords = [];
  const oriented = [];
  let realSec = 0, urban_m = 0, lib_m = 0, toll_m = 0;
  for (let i = 0; i < pathEdges.length; i++) {
    const e = net.edges[pathEdges[i]];
    const fwd = e.a === pathNodes[i];
    const g = fwd ? e.g : [...e.g].reverse();
    realSec += e.m / (e.k * KMH_MS);
    if (e.lib) lib_m += e.m;
    else if (URBAN_CLS.has(e.c)) urban_m += e.m;
    if (e.toll) toll_m += e.m;
    oriented.push({ edge: e, fwd, geom: g, atMin: arrive[pathNodes[i]] / 60 });
    for (const p of g) {
      const last = coords[coords.length - 1];
      if (!last || last[0] !== p[0] || last[1] !== p[1]) coords.push(p);
    }
  }

  // avisos agregados
  const warnMap = new Map();
  for (const o of oriented) {
    const ctx = { profile: opts.profile, exempt: opts.exempt, day: 1, minutes: o.atMin };
    const ev = evalEdge(o.edge, ctx);
    for (const h of ev.hits) {
      if (h.level === "info") continue;
      const key = h.rule + "|" + h.level;
      if (!warnMap.has(key)) warnMap.set(key, { ...h, count: 0 });
      warnMap.get(key).count++;
    }
  }

  const instructions = buildInstructions(oriented, opts);
  let meters = 0;
  for (const o of oriented) meters += o.edge.m;

  return {
    ok: true,
    pathEdges, coords,
    distance_m: meters,
    duration_sec: realSec,
    duration_min: realSec / 60,
    urban_m, lib_m, toll_m,
    warnings: [...warnMap.values()],
    instructions,
    snap: { src, dst },
  };
}

/* ---------- indicaciones ---------- */
function buildInstructions(oriented, opts) {
  const steps = [];
  let cur = null;
  for (let i = 0; i < oriented.length; i++) {
    const o = oriented[i];
    const name = o.edge.n || o.edge.r || (o.edge.lib ? "Libramiento / anillo vial" : "Conexión vial");
    if (!cur || cur.name !== name) {
      let maneuver = "continue";
      if (cur) {
        const b1 = bearing(cur.geom[Math.max(0, cur.geom.length - 2)], cur.geom[cur.geom.length - 1]);
        const b2 = bearing(o.geom[0], o.geom[1] || o.geom[0]);
        let d = b2 - b1; if (d > 180) d -= 360; if (d < -180) d += 360;
        if (d > 120 || d < -120) maneuver = "uturn";
        else if (d > 45) maneuver = "right";
        else if (d > 20) maneuver = "slight-right";
        else if (d < -45) maneuver = "left";
        else if (d < -20) maneuver = "slight-left";
        else if (name.includes("LIBRAMIENTO") || name.includes("PERIFERICO")) maneuver = "merge";
      }
      cur = { name, maneuver, dist: 0, cls: o.edge.c, geom: o.geom };
      steps.push(cur);
    }
    cur.dist += o.edge.m;
    cur.geom = o.geom;
  }
  const MAN = {
    depart: "Sal", continue: "Continúa", merge: "Incorpórate", left: "Gira a la izquierda",
    right: "Gira a la derecha", "slight-left": "Leve giro a la izquierda",
    "slight-right": "Leve giro a la derecha", uturn: "Haz un cambio de sentido",
    arrive: "Llegas a tu destino",
  };
  const out = steps.map((s, i) => ({
    type: i === 0 ? "depart" : s.maneuver,
    text: i === 0 ? `Sal hacia ${s.name}` : `${MAN[s.maneuver] || "Continúa"} por ${s.name}`,
    name: s.name, dist_m: s.dist, cls: s.cls,
  }));
  out.push({ type: "arrive", text: "Llegas a tu destino", name: "", dist_m: 0 });
  return out;
}
