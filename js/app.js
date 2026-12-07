/* ============================================================
   RutaPesada · app.js — interfaz, mapa y capa de restricciones
   ============================================================ */

const $ = (s) => document.querySelector(s);
const $$ = (s) => [...document.querySelectorAll(s)];

const state = {
  net: null, grid: null,
  from: null, to: null,          // [lat, lon]
  fromLabel: "", toLabel: "",
  profile: "sencillo",
  exempt: false,
  day: new Date().getDay(),
  minutes: 630,
  pickMode: null,                // 'from' | 'to' | null
  showRestrictions: true,
  route: null, routeLegs: null,
  vias: [],                       // paradas intermedias: {lat,lon,label} | null
  fuel: { price: 24.9, kmpl: 3.2 },
};

const RULE_BASIS = {
  "veda-amg": {
    name: "Veda metropolitana AMG · 6:00–9:00 h",
    basis: "Ley de Movilidad del Estado de Jalisco — Plan de Regulación de Límites de Circulación y Seguridad Vial para el AMG (reforma 2019, vigente desde feb-2020). Sanción: 20–30 UMA.",
  },
  "lopez-sur": {
    name: "Operativo López Mateos Sur · 6:00–9:00 h",
    basis: "Plan Integral de Movilidad para el Sur de la Ciudad · Semov / Policía Vial del Estado (operativo reforzado 2023). Tramo: Plaza del Sol → San Agustín.",
  },
  centros: {
    name: "Veda en centros históricos · 24/7",
    basis: "Bandos de Policía y Buen Gobierno municipales (Guadalajara, Zapopan, Tlaquepaque, Tonalá, Tlajomulco): prohibido el ingreso de carga pesada a los centros históricos.",
  },
  sobredimensionado: {
    name: "Transporte sobredimensionado · permiso federal",
    basis: "Ley de Caminos Nacionales y su reglamento: la circulación con dimensiones o peso excepcionales requiere permiso federal, ruta autorizada y, en su caso, escolta. Aviso indicativo sin restricción local inventada.",
  },
  matpel: {
    name: "Materiales peligrosos (MATPEL) · NOM-002-SCT/2011",
    basis: "NOM-002-SCT/2011 (Sistema de identificación de unidades de autotransporte de carga que transportan materiales peligrosos): permiso federal, itinerario autorizado, señalamiento y personal certificado.",
  },
  hidalgo: {
    name: "Calle Hidalgo (Centro GDL) · 24/7",
    basis: "Bando de Policía y Buen Gobierno de Guadalajara: prohibida la circulación de carga pesada por Calle Hidalgo.",
  },
  "tunel-minerva": {
    name: "Túnel de la Minerva — verificación de altura",
    basis: "Señalización de la vialidad: el paso por el túnel está sujeto a altura libre y restricciones según configuración del vehículo.",
  },
  "cdmx-ch": {
    name: 'Perímetro "A" · Centro Histórico CDMX',
    basis: 'Aviso de la Secretaría de Movilidad, Gaceta Oficial de la CDMX 20-sep-2019 (modificado 15-dic-2021) y Reglamento de Tránsito de la CDMX arts. 25–26. Exentos con autorización Semovi/SSC: traslado de valores, revolvedoras y bombeo de concreto, volteo.',
  },
  "mty-horario": {
    name: "Tráileres en avenidas de la ZMM · lun–vie 6:30–9:30 y 18:00–20:00",
    basis: "Reglamento Homologado de Tránsito de la Zona Metropolitana de Monterrey (aplicación sostenida por autoridades municipales, confirmada por el Ayuntamiento de Monterrey en marzo 2025).",
  },
  "mty-transito": {
    name: "Polígono ZMM · carga de tránsito 6:00–22:00",
    basis: "Acuerdo por el que se establece un Polígono de Zona de Gestión y Demanda — Periódico Oficial del Estado de Nuevo León, 22-mar-2025 (vigente desde 1-abr-2025). Vías alternas: Anillo Periférico, Autopista Monterrey–Cadereyta y Libramiento Noreste. Aplica solo a unidades sin destino dentro del polígono.",
  },
  "puebla-carga": {
    name: "Carga en Centro y vialidades primarias de Puebla",
    basis: "Dictamen RES. 2020/117 del H. Ayuntamiento de Puebla (Cabildo 18-sep-2020, Gaceta Municipal): Lineamientos para la operación del transporte de carga y distribución de mercancías.",
  },
};

/* ================== MAPA ================== */
let map, tileLayer, routeLayer, markerLayer, restrLayer, zoneLayer;

function initMap() {
  map = L.map("map", {
    center: [23.6, -102.6], zoom: 6, zoomControl: true, zoomSnap: 0.5,
    preferCanvas: true, renderer: L.canvas({ padding: 0.5 }),
  });

  tileLayer = L.tileLayer("https://tile.openstreetmap.org/{z}/{x}/{y}.png", {
    maxZoom: 19,
    attribution: '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>',
  }).addTo(map);

  zoneLayer = L.layerGroup().addTo(map);
  restrLayer = L.layerGroup().addTo(map);
  routeLayer = L.layerGroup().addTo(map);
  markerLayer = L.layerGroup().addTo(map);

  drawZones();

  let t = null;
  map.on("moveend zoomend", () => {
    clearTimeout(t);
    t = setTimeout(refreshRestrictions, 220);
  });
  map.on("click", (e) => {
    if (state.pickMode) {
      setPoint(state.pickMode, e.latlng.lat, e.latlng.lng, "Punto fijado en el mapa");
      setPickMode(null);
    }
  });
}

function drawZones() {
  // Polígono AMG (área de la veda)
  L.polygon(AREA_AMG.poly, {
    color: "#f59e0b", weight: 1.5, dashArray: "8 8", fill: false, interactive: false,
  }).addTo(zoneLayer);

  // Centros históricos (veda total 24/7 para carga pesada)
  for (const c of CENTROS) {
    L.polygon(c.poly, {
      color: "#dc2626", weight: 2, dashArray: "6 6",
      fillColor: "#dc2626", fillOpacity: 0.08,
    }).bindTooltip(`🚫 ${c.name}`, { sticky: true, direction: "top" }).addTo(zoneLayer);
  }

  // Áreas con reglamento verificado (CDMX, Monterrey, Puebla)
  const EXTRA_AREAS = [
    { a: AREA_CDMX_CH, color: "#dc2626", icon: "🚫" },
    { a: AREA_ZMM, color: "#f59e0b", icon: "⚠️" },
    { a: AREA_PUEBLA, color: "#8b5cf6", icon: "🚫" },
  ];
  for (const { a, color, icon } of EXTRA_AREAS) {
    L.polygon(a.poly, {
      color, weight: 1.5, dashArray: "8 8", fill: false, interactive: false,
    }).addTo(zoneLayer);
    L.polygon(a.poly, {
      color, weight: 1, dashArray: "4 6", fillColor: color, fillOpacity: 0.05,
    }).bindTooltip(`${icon} ${a.name}`, { sticky: true, direction: "top" }).addTo(zoneLayer);
  }
}

/* ---- capa de restricciones (renderizado por viewport) ---- */
const CLS_BY_ZOOM = (z) => {
  if (z >= 13.5) return null; // todas
  if (z >= 12) return new Set(["motorway","motorway_link","trunk","trunk_link","primary","primary_link","secondary","secondary_link"]);
  if (z >= 9) return new Set(["motorway","motorway_link","trunk","trunk_link","primary","primary_link"]);
  return new Set(["motorway", "motorway_link", "trunk", "trunk_link"]); // vista nacional
};

function currentCtx() {
  return { profile: state.profile, exempt: state.exempt, day: state.day, minutes: state.minutes };
}

function refreshRestrictions() {
  if (!state.net || !state.showRestrictions) return;
  restrLayer.clearLayers();
  const b = map.getBounds();
  const cls = CLS_BY_ZOOM(map.getZoom());
  const ctx = currentCtx();
  const MAX = 3200;
  let n = 0;

  const groups = { blocked: [], warn: [], ok: [], corredor: [], lib: [] };
  const edges = state.net.edges;
  for (let i = 0; i < edges.length && n < MAX; i++) {
    const e = edges[i];
    if (cls && !cls.has(e.c)) continue;
    const g = e.g;
    const mid = g[Math.floor(g.length / 2)];
    if (!b.contains([mid[0], mid[1]])) continue;
    n++;
    const paint = edgePaint(e, ctx);
    const key = paint.ev.status === "blocked" ? "blocked" :
                paint.ev.status === "warn" ? "warn" :
                matchCorredor(normName(e.n) || normName(e.r)) ? "corredor" :
                e.lib ? "lib" : "ok";
    groups[key].push([paint.color, paint.weight, e]);
  }

  for (const key of ["ok", "lib", "corredor", "warn", "blocked"]) {
    for (const [color, weight, e] of groups[key]) {
      const c = key === "lib" ? "#7c3aed" : color;
      const w = key === "lib" ? Math.max(weight, 4) : weight;
      L.polyline(e.g, {
        color: c, weight: w, opacity: key === "ok" ? 0.55 : 0.9, interactive: true,
      })
        .on("click", (ev) => showEdgePopup(ev, e))
        .addTo(restrLayer);
    }
  }
}

/* popup de calle */
function showEdgePopup(ev, edge) {
  if (!edge) return;
  const ctx = currentCtx();
  const res = evalEdge(edge, ctx);
  const clsLabels = {
    motorway: "Autopista", motorway_link: "Rampa", trunk: "Autovía", trunk_link: "Rampa",
    primary: "Vialidad primaria", primary_link: "Rampa", secondary: "Vialidad secundaria",
    secondary_link: "Rampa", tertiary: "Vialidad terciaria", tertiary_link: "Rampa",
  };
  const statusTxt = res.status === "blocked" ? "🚫 Prohibido para tu unidad"
    : res.status === "warn" ? "⚠️ Restringido (horario/permiso)"
    : "✅ Permitido para tu unidad";
  const libTxt = edge.lib
    ? `<div class="popup-line" style="color:#a78bfa"><strong>🛣️ Libramiento / anillo vial</strong> — corredor de evasión urbana; preferido para evitar travesías de ciudad.</div>`
    : "";
  const tollTxt = edge.toll
    ? `<div class="popup-line" style="color:#fbbf24"><strong>💰 Autopista de cuota</strong> — la tarifa de caseta no está incluida en la estimación (consulta CAPUFE/SICT).</div>`
    : "";

  let rulesHtml = "";
  if (res.hits.length) {
    rulesHtml = res.hits.map(h => {
      const info = RULE_BASIS[h.rule] || {};
      return `<div class="popup-rule ${h.level}"><strong>${h.label}</strong><br>${h.msg}
        <div class="popup-basis">${info.basis || ""}</div></div>`;
    }).join("");
  } else {
    rulesHtml = `<div class="popup-rule ok">Sin restricciones para <strong>${VEHICLES[state.profile].label}</strong> a esta hora.</div>`;
  }

  L.popup()
    .setLatLng(ev.latlng)
    .setContent(`
      <div class="popup-title">${edge.n || edge.r || "Vialidad sin nombre"}</div>
      <div class="popup-line">${clsLabels[edge.c] || edge.c} · ${edge.m} m · vel. máx ${edge.k} km/h</div>
      <div class="popup-line" style="margin-top:4px"><strong>${statusTxt}</strong></div>
      ${libTxt}
      ${tollTxt}
      ${rulesHtml}
    `)
    .openOn(map);
}

/* ================== MARCADORES ================== */
function pinIcon(kind) {
  return L.divIcon({
    className: "",
    html: `<div class="pin ${kind}"><span>${kind === "from" ? "A" : "B"}</span></div>`,
    iconSize: [30, 30], iconAnchor: [15, 28],
  });
}

function renderMarkers() {
  markerLayer.clearLayers();
  if (state.from) L.marker(state.from, { icon: pinIcon("from") }).bindTooltip(state.fromLabel || "Origen").addTo(markerLayer);
  state.vias.forEach((v, i) => {
    if (!v) return;
    L.marker([v.lat, v.lon], {
      icon: L.divIcon({
        className: "",
        html: `<div class="pin via"><span>${i + 1}</span></div>`,
        iconSize: [26, 26], iconAnchor: [13, 24],
      }),
    }).bindTooltip(v.label || `Parada ${i + 1}`).addTo(markerLayer);
  });
  if (state.to) L.marker(state.to, { icon: pinIcon("to") }).bindTooltip(state.toLabel || "Destino").addTo(markerLayer);
}

function setPoint(which, lat, lon, label) {
  state[which] = [lat, lon];
  state[which + "Label"] = label;
  $(which === "from" ? "#in-from" : "#in-to").value = label;
  renderMarkers();
}

/* ================== BÚSQUEDA ================== */
const NOMINATIM_CACHE = new Map();
async function searchPlaces(q) {
  // búsqueda por coordenadas: "19.4326, -99.1332"
  const m = q.match(/^\s*(-?\d{1,2}[.,]\d+)\s*[,; ]\s*(-?\d{1,3}[.,]\d+)\s*$/);
  if (m) {
    const lat = +m[1].replace(",", "."), lon = +m[2].replace(",", ".");
    if (Math.abs(lat) <= 90 && Math.abs(lon) <= 180) {
      return [{ label: `Coordenadas ${lat.toFixed(5)}, ${lon.toFixed(5)}`, sub: "Punto capturado por coordenadas", lat, lon, src: "coords" }];
    }
  }
  const nq = normName(q);
  const local = PLACES
    .filter(p => normName(p.n).includes(nq))
    .slice(0, 5)
    .map(p => ({ label: p.n, sub: `${p.t} · México`, lat: p.lat, lon: p.lon, src: "local" }));

  if (q.length < 4 || local.length >= 4) return local;

  const url = `https://nominatim.openstreetmap.org/search?format=json&limit=6&countrycodes=mx&q=${encodeURIComponent(q)}`;
  try {
    if (!NOMINATIM_CACHE.has(url)) {
      NOMINATIM_CACHE.set(url, fetch(url).then(r => r.ok ? r.json() : []).catch(() => []));
    }
    const items = await NOMINATIM_CACHE.get(url);
    const remote = items.map(it => ({
      label: it.display_name.split(",")[0],
      sub: it.display_name.split(",").slice(1, 4).join(",").trim(),
      lat: +it.lat, lon: +it.lon, src: "osm",
    }));
    return [...local, ...remote].slice(0, 6);
  } catch {
    return local;
  }
}

function wireAutocomplete(inputSel, sugSel, which) {
  const input = $(inputSel), sug = $(sugSel);
  let t = null, lastQ = "";
  input.addEventListener("input", () => {
    clearTimeout(t);
    const q = input.value.trim();
    if (q.length < 2) { sug.classList.remove("open"); return; }
    t = setTimeout(async () => {
      lastQ = q;
      const items = await searchPlaces(q);
      if (q !== lastQ) return;
      sug.innerHTML = items.map((it, i) =>
        `<div data-i="${i}"><strong>${it.label}</strong><small>${it.sub}</small></div>`).join("");
      sug.classList.add("open");
      sug.querySelectorAll("div").forEach(d => {
        d.addEventListener("click", () => {
          const it = items[+d.dataset.i];
          setPoint(which, it.lat, it.lon, it.label);
          map.flyTo([it.lat, it.lon], 14);
          sug.classList.remove("open");
        });
      });
    }, 320);
  });
  input.addEventListener("blur", () => setTimeout(() => sug.classList.remove("open"), 200));
}

/* ================== RUTA ================== */
function calculateRoute() {
  if (!state.from || !state.to) {
    toast("Fija el origen y el destino (escribe una dirección o usa el mapa).");
    return;
  }
  const opts = {
    profile: state.profile, exempt: state.exempt,
    day: state.day, minutes: state.minutes,
    avoidCities: $("#chk-avoid") ? $("#chk-avoid").checked : false,
  };
  // tramos: origen → paradas intermedias → destino
  const viaPts = state.vias.filter(v => v && v.lat != null);
  const pts = [state.from, ...viaPts.map(v => [v.lat, v.lon]), state.to];
  const legs = [];
  for (let i = 0; i < pts.length - 1; i++) {
    legs.push(findRoute(state.net, state.grid, pts[i], pts[i + 1], opts));
  }
  const badLeg = legs.findIndex(l => !l.ok);
  const box = $("#results");
  box.classList.remove("hidden");
  routeLayer.clearLayers();

  if (badLeg >= 0) {
    const rf = legs[badLeg];
    $("#summary").innerHTML = `
      <div class="big">Sin ruta</div>
      <div class="sub">${viaPts.length ? `Tramo ${badLeg + 1} de ${legs.length}: ` : ""}${rf.reason || "No existe ruta legal para tu unidad ni siquiera fuera de horario. Prueba otra configuración o punto de entrega."}</div>
      <span class="badge bad">Ruta no disponible</span>`;
    $("#route-warnings").innerHTML = "";
    $("#instructions").innerHTML = "";
    $("#trip-actions").innerHTML = "";
    $("#validation").innerHTML = "";
    return;
  }

  // combinación de tramos
  const single = legs.length === 1 ? legs[0] : null;
  const r = single || {
    ok: true,
    distance_m: legs.reduce((s, l) => s + l.distance_m, 0),
    duration_min: legs.reduce((s, l) => s + l.duration_min, 0),
    lib_m: legs.reduce((s, l) => s + (l.lib_m || 0), 0),
    urban_m: legs.reduce((s, l) => s + (l.urban_m || 0), 0),
    toll_m: legs.reduce((s, l) => s + (l.toll_m || 0), 0),
    coords: legs.flatMap(l => l.coords),
    instructions: legs.flatMap((l, i) => i === 0
      ? l.instructions
      : [{ type: "depart", text: `Tramo ${i + 1}: continúa hacia ${(viaPts[i - 1] && viaPts[i - 1].label) || state.toLabel || "el destino"}`, dist_m: 0 }, ...l.instructions]),
    warnings: [],
  };
  if (!single) {
    const seen = new Map();
    for (const l of legs) for (const w of l.warnings) {
      const key = w.rule + "|" + w.label;
      if (seen.has(key)) { const e = seen.get(key); e.count = (e.count || 1) + (w.count || 1); }
      else seen.set(key, { ...w });
    }
    r.warnings = [...seen.values()];
  }
  state.route = r;
  state.routeLegs = legs;

  // ruta alternativa por libramientos (punteada)
  if (r.altLib && r.altLib.ok) {
    L.polyline(r.altLib.coords, { color: "#7c3aed", weight: 6, opacity: 0.8, dashArray: "10 8", interactive: false }).addTo(routeLayer);
  }

  // dibujar ruta
  L.polyline(r.coords, { color: "#0b2547", weight: 11, opacity: 0.85, interactive: false }).addTo(routeLayer);
  L.polyline(r.coords, { color: "#2563eb", weight: 6, opacity: 0.95, interactive: false }).addTo(routeLayer);
  map.fitBounds(L.latLngBounds(r.coords), { padding: [60, 60] });

  // resumen (con estimación de combustible)
  const fuelCost = (r.distance_m / 1000) / Math.max(0.5, state.fuel.kmpl) * Math.max(1, state.fuel.price);
  const badge = r.waitSuggestion
    ? `<span class="badge warn">Salida recomendada a partir de las 9:00 h</span>`
    : opts.avoidCities
      ? `<span class="badge ok">Ruta evitando ciudades · libramientos</span>`
      : r.warnings.some(w => w.level === "warn")
        ? `<span class="badge warn">Ruta legal con advertencias</span>`
        : `<span class="badge ok">Ruta legal para tu unidad</span>`;

  $("#summary").innerHTML = `
    <div class="big">${fmtMin(r.duration_min)} · ${fmtDist(r.distance_m)}</div>
    <div class="sub">${VEHICLES[state.profile].label}${state.exempt ? " · carga exenta" : ""} · salida ${String(Math.floor(state.minutes / 60)).padStart(2, "0")}:${String(state.minutes % 60).padStart(2, "0")} h${viaPts.length ? ` · ${legs.length} tramos con ${viaPts.length} parada(s)` : ""}${r.lib_m ? ` · 🛣️ ${fmtDist(r.lib_m)} por libramientos` : ""}${r.urban_m ? ` · 🏙️ ${fmtDist(r.urban_m)} en tramo urbano` : ""}${r.toll_m ? ` · 💰 ${fmtDist(r.toll_m)} en cuota (tarifa de casetas no incluida)` : ""} · ⛽ ~$${Math.round(fuelCost)} combustible</div>
    ${badge}`;

  renderTripActions();
  renderValidation(r, legs);

  // avisos (+ botón para usar la alternativa por libramientos)
  $("#route-warnings").innerHTML = r.warnings.map(w => `
    <div class="warn-item w-${w.level}">
      <div class="wi-title">${w.level === "blocked" ? "🚫" : w.rule === "libramientos" ? "🛣️" : "⚠️"} ${w.label}</div>
      ${w.msg}
      ${w.count > 1 ? `<small>(${w.count} tramos afectados en la ruta)</small>` : ""}
    </div>`).join("")
    + (r.altLib && r.altLib.ok ? `
    <button id="btn-use-lib" class="chip-btn" style="width:100%;margin-top:8px">🛣️ Trazar la ruta por libramientos (${fmtDist(r.altLib.distance_m)})</button>` : "");
  const useLib = $("#btn-use-lib");
  if (useLib) useLib.addEventListener("click", () => {
    const chk = $("#chk-avoid");
    if (chk) { chk.checked = true; }
    calculateRoute();
  });

  // indicaciones
  const icons = {
    depart: "🚚", continue: "↑", merge: "↗", left: "↰", right: "↱",
    "slight-left": "↖", "slight-right": "➚", uturn: "⤾", arrive: "🏁",
  };
  $("#instructions").innerHTML = r.instructions.map(s => `
    <li>
      <div class="instr-ico">${icons[s.type] || "↑"}</div>
      <div class="instr-txt">
        ${s.text}
        ${s.dist_m ? `<div class="instr-dist">${fmtDist(s.dist_m)}</div>` : ""}
      </div>
    </li>`).join("");
}

function toast(msg) {
  const el = document.createElement("div");
  el.textContent = msg;
  el.style.cssText = `
    position: fixed; left: 50%; bottom: 84px; transform: translateX(-50%);
    background: #16233a; color: #e6edf7; border: 1px solid #f59e0b; z-index: 2000;
    padding: 12px 20px; border-radius: 12px; font-size: 13px; box-shadow: 0 12px 30px rgba(0,0,0,.5);`;
  document.body.appendChild(el);
  setTimeout(() => el.remove(), 3600);
}

/* ================== UI ================== */
function setPickMode(mode) {
  state.pickMode = mode;
  $("#btn-pick-from").classList.toggle("active", mode === "from");
  $("#btn-pick-to").classList.toggle("active", mode === "to");
  map.getContainer().style.cursor = mode ? "crosshair" : "";
}

function updateTimeUI() {
  const m = state.minutes;
  const hh = String(Math.floor(m / 60)).padStart(2, "0"), mm = String(m % 60).padStart(2, "0");
  $("#in-time").value = `${hh}:${mm}`;
  $("#rng-time").value = m;
  $("#sim-time").textContent = `${hh}:${mm}`;
  const enVeda = m >= 360 && m < 540;
  $("#time-hint").textContent = enVeda
    ? "⛔ Veda activa 6:00–9:00 — carga pesada restringida en el AMG"
    : "✅ Fuera de veda — puedes transitar por corredores autorizados";
  $("#time-hint").classList.toggle("veda", enVeda);
  const sim = $("#sim-state");
  sim.textContent = enVeda ? "Veda 6:00–9:00" : "Fuera de veda";
  sim.className = "sim-state " + (enVeda ? "veda" : "ok");
}

function wireUI() {
  // perfiles definidos en data.js sin botón en el HTML base: se agregan en caliente
  Object.keys(VEHICLES).forEach(k => {
    if (!$(`#veh-grid .veh-btn[data-v="${k}"]`)) {
      const b = document.createElement("button");
      b.className = "veh-btn";
      b.dataset.v = k;
      b.innerHTML = `${VEHICLES[k].short}<br><small>${VEHICLES[k].ejes}</small>`;
      $("#veh-grid").appendChild(b);
    }
  });
  // perfil
  $$("#veh-grid .veh-btn").forEach(btn => {
    btn.addEventListener("click", () => {
      $$("#veh-grid .veh-btn").forEach(b => b.classList.remove("selected"));
      btn.classList.add("selected");
      state.profile = btn.dataset.v;
      $("#veh-desc").textContent = VEHICLES[state.profile].desc;
      onCtxChange();
    });
  });
  $("#veh-desc").textContent = VEHICLES[state.profile].desc;

  $("#chk-exempt").addEventListener("change", (e) => {
    state.exempt = e.target.checked;
    onCtxChange();
  });

  $("#chk-avoid").addEventListener("change", () => onCtxChange());

  // hora / día
  $("#in-time").addEventListener("change", (e) => {
    const [h, m] = e.target.value.split(":").map(Number);
    state.minutes = h * 60 + m;
    updateTimeUI(); onCtxChange();
  });
  $("#rng-time").addEventListener("input", (e) => {
    state.minutes = +e.target.value;
    updateTimeUI(); onCtxChange();
  });
  $("#sel-day").addEventListener("change", (e) => { state.day = +e.target.value; onCtxChange(); });
  $("#btn-now").addEventListener("click", () => {
    const d = new Date();
    state.minutes = d.getHours() * 60 + d.getMinutes();
    state.day = d.getDay();
    $("#sel-day").value = String(state.day);
    updateTimeUI(); onCtxChange();
  });

  // búsqueda
  wireAutocomplete("#in-from", "#sug-from", "from");
  wireAutocomplete("#in-to", "#sug-to", "to");
  $("#btn-swap").addEventListener("click", () => {
    [state.from, state.to] = [state.to, state.from];
    [state.fromLabel, state.toLabel] = [state.toLabel, state.fromLabel];
    $("#in-from").value = state.fromLabel; $("#in-to").value = state.toLabel;
    renderMarkers();
    if (state.from && state.to) calculateRoute();
  });
  $("#btn-pick-from").addEventListener("click", () => setPickMode(state.pickMode === "from" ? null : "from"));
  $("#btn-pick-to").addEventListener("click", () => setPickMode(state.pickMode === "to" ? null : "to"));

  // acciones
  $("#btn-route").addEventListener("click", calculateRoute);
  $("#btn-clear").addEventListener("click", () => {
    state.from = state.to = null; state.route = null;
    $("#in-from").value = ""; $("#in-to").value = "";
    $("#results").classList.add("hidden");
    routeLayer.clearLayers(); markerLayer.clearLayers();
    map.flyTo([23.6, -102.6], 6);
  });

  // mapa
  $("#btn-layers").addEventListener("click", () => {
    state.showRestrictions = !state.showRestrictions;
    $("#btn-layers").classList.toggle("active", state.showRestrictions);
    if (state.showRestrictions) refreshRestrictions();
    else restrLayer.clearLayers();
    zoneLayer.eachLayer(l => l.setStyle && l.setStyle({ opacity: state.showRestrictions ? 1 : 0, fillOpacity: state.showRestrictions ? 0.08 : 0 }));
  });
  $("#btn-geo").addEventListener("click", () => {
    if (!navigator.geolocation) return toast("Tu navegador no soporta geolocalización.");
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        const { latitude: lat, longitude: lon } = pos.coords;
        setPoint("from", lat, lon, "Mi ubicación");
        map.flyTo([lat, lon], 14);
      },
      () => toast("No se pudo obtener tu ubicación.")
    );
  });

  wireExtras();
}

function onCtxChange() {
  refreshRestrictions();
  if (state.route && state.route.ok) calculateRoute();
}

/* ============ PARADAS · EXPORTAR · COMPARTIR · PREFERENCIAS · VALIDACIÓN ============ */

function addViaRow() {
  const i = state.vias.length;
  state.vias.push(null);
  const wrap = $("#via-list");
  if (!wrap) return;
  const div = document.createElement("div");
  div.className = "via-wrap";
  div.innerHTML = `
    <div class="field-wrap">
      <input id="in-via-${i}" type="text" placeholder="Parada ${i + 1} (dirección o coordenadas)" autocomplete="off">
      <div class="suggest" id="sug-via-${i}"></div>
    </div>
    <button class="via-del" title="Quitar parada">✕</button>`;
  wrap.appendChild(div);
  const input = $(`#in-via-${i}`), sug = $(`#sug-via-${i}`);
  let t = null, lastQ = "";
  input.addEventListener("input", () => {
    clearTimeout(t);
    const q = input.value.trim();
    if (q.length < 2) { sug.classList.remove("open"); return; }
    t = setTimeout(async () => {
      lastQ = q;
      const items = await searchPlaces(q);
      if (q !== lastQ) return;
      sug.innerHTML = items.map((it, j) =>
        `<div data-j="${j}"><strong>${it.label}</strong><small>${it.sub}</small></div>`).join("");
      sug.classList.add("open");
      sug.querySelectorAll("div").forEach(d => d.addEventListener("click", () => {
        const it = items[+d.dataset.j];
        state.vias[i] = { lat: it.lat, lon: it.lon, label: it.label };
        input.value = it.label;
        sug.classList.remove("open");
        renderMarkers();
      }));
    }, 320);
  });
  input.addEventListener("blur", () => setTimeout(() => sug.classList.remove("open"), 200));
  div.querySelector(".via-del").addEventListener("click", () => {
    div.remove();
    state.vias[i] = null;
    renderMarkers();
    if (state.from && state.to) calculateRoute();
  });
}

function renderTripActions() {
  const el = $("#trip-actions");
  if (!el) return;
  const gpsLabel = tripWatch !== null ? "⏹ Detener viaje" : "📍 Iniciar viaje (GPS)";
  el.innerHTML = `
    <button id="btn-gpx" class="chip-btn">⬇️ Exportar GPX</button>
    <button id="btn-share" class="chip-btn">🔗 Compartir enlace</button>
    <button id="btn-save-trip" class="chip-btn">⭐ Guardar ruta</button>
    <button id="btn-gps" class="chip-btn">${gpsLabel}</button>`;
  $("#btn-gpx").addEventListener("click", exportGPX);
  $("#btn-share").addEventListener("click", shareRoute);
  $("#btn-save-trip").addEventListener("click", saveTrip);
  $("#btn-gps").addEventListener("click", toggleTrip);
}

function exportGPX() {
  const r = state.route;
  if (!r || !r.ok) return;
  const pts = r.coords.map(c => `      <trkpt lat="${c[0].toFixed(6)}" lon="${c[1].toFixed(6)}"></trkpt>`).join("\n");
  const gpx = `<?xml version="1.0" encoding="UTF-8"?>
<gpx version="1.1" creator="RutaPesada" xmlns="http://www.topografix.com/GPX/1/1">
  <metadata><name>RutaPesada · ${(state.fromLabel || "Origen").replace(/[<&>]/g, "")} a ${(state.toLabel || "Destino").replace(/[<&>]/g, "")}</name><time>${new Date().toISOString()}</time></metadata>
  <trk><name>${VEHICLES[state.profile].short}</name><trkseg>
${pts}
    </trkseg></trk>
</gpx>`;
  const a = document.createElement("a");
  a.href = URL.createObjectURL(new Blob([gpx], { type: "application/gpx+xml" }));
  a.download = "rutapesada-ruta.gpx";
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 5000);
  toast("GPX exportado: ábrelo en tu app de navegación favorita.");
}

function shareURL() {
  const p = new URLSearchParams();
  if (state.from) p.set("f", `${state.from[0]},${state.from[1]}`);
  if (state.to) p.set("t", `${state.to[0]},${state.to[1]}`);
  if (state.fromLabel) p.set("fl", state.fromLabel);
  if (state.toLabel) p.set("tl", state.toLabel);
  p.set("p", state.profile);
  if (state.exempt) p.set("x", "1");
  p.set("m", String(state.minutes));
  p.set("d", String(state.day));
  const vias = state.vias.filter(v => v && v.lat != null);
  if (vias.length) p.set("v", vias.map(v => `${v.lat},${v.lon},${encodeURIComponent(v.label)}`).join(";"));
  return `${location.origin}${location.pathname}#${p.toString()}`;
}

function shareRoute() {
  const url = shareURL();
  const done = () => toast("Enlace copiado: comparte la ruta tal cual la ves.");
  if (navigator.clipboard && navigator.clipboard.writeText) {
    navigator.clipboard.writeText(url).then(done).catch(() => window.prompt("Copia el enlace de la ruta:", url));
  } else {
    window.prompt("Copia el enlace de la ruta:", url);
  }
  history.replaceState(null, "", "#" + url.split("#")[1]);
}

function applyShareHash() {
  if (!location.hash || location.hash.length < 4) return;
  const p = new URLSearchParams(location.hash.slice(1));
  const fp = (p.get("f") || "").split(",").map(Number);
  const tp = (p.get("t") || "").split(",").map(Number);
  if (fp.length === 2 && fp.every(Number.isFinite)) state.from = [fp[0], fp[1]];
  if (tp.length === 2 && tp.every(Number.isFinite)) state.to = [tp[0], tp[1]];
  state.fromLabel = p.get("fl") || state.fromLabel;
  state.toLabel = p.get("tl") || state.toLabel;
  if (p.get("p") && VEHICLES[p.get("p")]) {
    state.profile = p.get("p");
    $$("#veh-grid .veh-btn").forEach(b => b.classList.toggle("selected", b.dataset.v === state.profile));
    const vd = $("#veh-desc"); if (vd) vd.textContent = VEHICLES[state.profile].desc;
  }
  state.exempt = p.get("x") === "1";
  const ex = $("#chk-exempt"); if (ex) ex.checked = state.exempt;
  if (p.get("m")) state.minutes = Math.min(1439, Math.max(0, +p.get("m") || state.minutes));
  if (p.get("d") !== null && p.get("d") !== "") state.day = +p.get("d");
  const viasRaw = p.get("v") || "";
  if (viasRaw) {
    for (const seg of viasRaw.split(";")) {
      const parts = seg.split(",");
      const lat = +parts[0], lon = +parts[1];
      if (Number.isFinite(lat) && Number.isFinite(lon)) {
        state.vias.push({ lat, lon, label: decodeURIComponent(parts.slice(2).join(",") || `Parada ${state.vias.length + 1}`) });
      }
    }
  }
  if (state.from) setPoint("from", state.from[0], state.from[1], state.fromLabel || "Origen");
  if (state.to) setPoint("to", state.to[0], state.to[1], state.toLabel || "Destino");
  updateTimeUI();
  if (state.from && state.to) calculateRoute();
}

function saveTrip() {
  if (!state.from || !state.to) return;
  const list = JSON.parse(localStorage.getItem("rp_trips") || "[]");
  list.unshift({
    from: state.from, to: state.to,
    fromLabel: state.fromLabel, toLabel: state.toLabel,
    dist: state.route && state.route.ok ? Math.round(state.route.distance_m) : 0,
    date: new Date().toISOString().slice(0, 10),
    profile: state.profile,
  });
  localStorage.setItem("rp_trips", JSON.stringify(list.slice(0, 12)));
  renderRecents();
  toast("Ruta guardada en este dispositivo.");
}

function renderRecents() {
  const wrap = $("#recents");
  if (!wrap) return;
  const list = JSON.parse(localStorage.getItem("rp_trips") || "[]");
  wrap.innerHTML = list.length
    ? list.map((t, i) => `<button class="recent-chip" data-i="${i}" title="${t.date}">
        <strong>${(t.fromLabel || "Origen").slice(0, 26)}</strong> → <strong>${(t.toLabel || "Destino").slice(0, 26)}</strong>
        <small>${t.date}${t.dist ? " · " + fmtDist(t.dist) : ""}</small></button>`).join("")
    : `<p class="veh-desc muted-line">Guarda rutas frecuentes para volver a trazarlas con un toque.</p>`;
  wrap.querySelectorAll(".recent-chip").forEach(b => b.addEventListener("click", () => {
    const t = list[+b.dataset.i];
    setPoint("from", t.from[0], t.from[1], t.fromLabel);
    setPoint("to", t.to[0], t.to[1], t.toLabel);
    if (t.profile && VEHICLES[t.profile]) {
      state.profile = t.profile;
      $$("#veh-grid .veh-btn").forEach(x => x.classList.toggle("selected", x.dataset.v === t.profile));
      const vd = $("#veh-desc"); if (vd) vd.textContent = VEHICLES[t.profile].desc;
    }
    calculateRoute();
    map.flyTo(t.to, 11);
  }));
}

function renderValidation(r) {
  const el = $("#validation");
  if (!el) return;
  const hh = String(Math.floor(state.minutes / 60)).padStart(2, "0");
  const mm = String(state.minutes % 60).padStart(2, "0");
  const crit = r.warnings.filter(w => w.level === "blocked").length;
  const items = [
    { ico: "✅", txt: `Vehículo confirmado: ${VEHICLES[state.profile].label} (${VEHICLES[state.profile].ejes})${state.exempt ? " · carga exenta declarada" : ""}.` },
    { ico: "✅", txt: `Horario evaluado: salida ${hh}:${mm} h; las restricciones de cada tramo se calcularon con este día y hora.` },
    crit
      ? { ico: "🚫", txt: `${crit} restricción(es) crítica(s) detectada(s) en el trazo: revisa los avisos y confirma excepciones o permisos antes de salir.` }
      : { ico: "✅", txt: "Sin restricciones críticas confirmadas en el trazo calculado." },
    { ico: "⚠️", txt: "Datos sin verificar o fuera de cobertura: confirma la señalización vigente en sitio (los tramos afectados se identifican en el mapa y en los avisos)." },
    (state.profile === "matpel" || state.profile === "sobredimensionado")
      ? { ico: "⚠️", txt: "Permiso federal vigente requerido para esta configuración (Ley de Caminos Nacionales; MATPEL: NOM-002-SCT/2011): ruta, horarios y escoltas según tu autorización. Esta ruta no sustituye el permiso." }
      : null,
    r.toll_m
      ? { ico: "💰", txt: `La ruta incluye ${fmtDist(r.toll_m)} por autopista de cuota: la tarifa de casetas NO está estimada (consulta CAPUFE/SICT antes de salir).` }
      : null,
    { ico: "ℹ️", txt: `Red vial (OpenStreetMap) descargada el ${state.netMeta && state.netMeta.fetchedAt ? new Date(state.netMeta.fetchedAt).toLocaleDateString("es-MX") : "—"}${state.netMeta && state.netMeta.fetchedAt && (Date.now() - new Date(state.netMeta.fetchedAt)) > 30 * 864e5 ? " ⚠️ Pueden existir cambios viales y de reglamento no reflejados." : ""}` },
    { ico: "⚠️", txt: "La ruta calculada es una herramienta de apoyo: no sustituye permisos ni autorizaciones oficiales, ni garantiza ausencia de multas o accidentes." },
    { ico: "ℹ️", txt: `Estimaciones: ${fmtMin(r.duration_min)} y ${fmtDist(r.distance_m)}; combustible con ${state.fuel.kmpl} km/L a $${state.fuel.price}/L (editable; costo no garantizado).` },
  ];
  el.innerHTML = `<h2 class="card-title instr-title">Validación previa</h2>` +
    items.filter(Boolean).map(it => `<div class="val-item">${it.ico} ${it.txt}</div>`).join("");
}

function wireExtras() {
  // paradas intermedias
  const addBtn = $("#btn-add-via");
  if (addBtn) addBtn.addEventListener("click", addViaRow);

  // combustible
  const fp = $("#in-fuel-price"), fk = $("#in-fuel-kmpl");
  const saved = JSON.parse(localStorage.getItem("rp_fuel") || "null");
  if (saved && saved.price && saved.kmpl) state.fuel = saved;
  if (fp) fp.value = state.fuel.price;
  if (fk) fk.value = state.fuel.kmpl;
  const saveFuel = () => {
    state.fuel = {
      price: Math.max(1, +fp.value || 24.9),
      kmpl: Math.max(0.5, +fk.value || 3.2),
    };
    localStorage.setItem("rp_fuel", JSON.stringify(state.fuel));
    if (state.route && state.route.ok) calculateRoute();
  };
  if (fp) fp.addEventListener("change", saveFuel);
  if (fk) fk.addEventListener("change", saveFuel);

  // modo nocturno
  const dark = $("#btn-dark");
  if (localStorage.getItem("rp_dark") === "1") document.body.classList.add("dark");
  if (dark) dark.addEventListener("click", () => {
    document.body.classList.toggle("dark");
    localStorage.setItem("rp_dark", document.body.classList.contains("dark") ? "1" : "0");
    toast(document.body.classList.contains("dark") ? "🌙 Modo nocturno activado." : "☀️ Modo diurno activado.");
  });
}

/* ================== VIAJE GPS (§15 · seguimiento en vivo) ================== */
let tripWatch = null, tripMarker = null, tripOff = 0;

function nearestOnRoute(coords, lat, lon) {
  let best = 0, bestD = Infinity;
  for (let i = 0; i < coords.length; i++) {
    const dLat = coords[i][0] - lat, dLon = coords[i][1] - lon;
    const d = dLat * dLat + dLon * dLon;
    if (d < bestD) { bestD = d; best = i; }
  }
  return { i: best, d: Math.sqrt(bestD) * 111000 };
}

function toggleTrip() {
  const btn = $("#btn-gps");
  if (tripWatch !== null && state.tripRecalc && state.lastFix) {
    setPoint("from", state.lastFix[0], state.lastFix[1], "Mi posición (GPS)");
    calculateRoute();
    toast("Ruta recalculada desde tu posición.");
    return;
  }
  if (tripWatch !== null) { tripStop(); return; }
  if (!state.route || !state.route.ok) { toast("Primero traza una ruta para iniciar el seguimiento GPS."); return; }
  if (!navigator.geolocation) { toast("Tu navegador no ofrece geolocalización."); return; }
  tripOff = 0;
  tripWatch = navigator.geolocation.watchPosition(tripOnFix, tripErr, { enableHighAccuracy: true, maximumAge: 5000, timeout: 20000 });
  const panel = document.createElement("div");
  panel.id = "gps-panel";
  panel.className = "val-item";
  panel.style.cssText = "margin-top:8px;border:1px solid #2563eb;border-radius:10px;padding:10px;";
  const summary = $("#summary");
  if (summary) summary.insertAdjacentElement("afterend", panel); else $("#results").appendChild(panel);
  if (btn) btn.textContent = "⏹ Detener viaje";
  toast("📍 Seguimiento GPS iniciado. Mantén el dispositivo con vista al cielo para mejor señal.");
}

function tripOnFix(pos) {
  const r = state.route;
  if (!r || !r.ok) return;
  const lat = pos.coords.latitude, lon = pos.coords.longitude;
  state.lastFix = [lat, lon];
  if (!tripMarker) {
    tripMarker = L.circleMarker([lat, lon], { radius: 9, color: "#fff", weight: 3, fillColor: "#2563eb", fillOpacity: 1 }).addTo(map);
  } else tripMarker.setLatLng([lat, lon]);
  const near = nearestOnRoute(r.coords, lat, lon);
  let traveled = 0;
  for (let i = 1; i <= near.i; i++) {
    const a = r.coords[i - 1], b = r.coords[i];
    traveled += Math.sqrt((b[0] - a[0]) ** 2 + (b[1] - a[1]) ** 2) * 111000;
  }
  const remaining = Math.max(0, r.distance_m - traveled);
  const avgSecPerM = r.distance_m > 0 ? (r.duration_min * 60) / r.distance_m : 0;
  const etaMin = remaining * avgSecPerM / 60;
  const speed = pos.coords.speed != null && pos.coords.speed >= 0 ? pos.coords.speed * 3.6 : null;
  let acc = 0, next = r.instructions[r.instructions.length - 1], nextDist = 0;
  for (const s of r.instructions) {
    const end = acc + (s.dist_m || 0);
    if (end > traveled) { next = s; nextDist = end - traveled; break; }
    acc = end;
  }
  const off = near.d > 250;
  tripOff = off ? tripOff + 1 : 0;
  state.tripRecalc = off;
  const panel = $("#gps-panel");
  if (panel) panel.innerHTML = `
    <strong>📍 Viaje en curso</strong> · ${speed != null ? `Velocidad: <strong>${Math.round(speed)} km/h</strong> · ` : ""}Restante: <strong>${fmtDist(remaining)}</strong> (~${fmtMin(etaMin)})<br>
    Próxima maniobra: <strong>${(next && next.text) || "Continúa"}</strong>${nextDist ? ` en ${fmtDist(nextDist)}` : ""}<br>
    ${off ? `<span style="color:#f87171">⚠️ Fuera de ruta (~${Math.round(near.d)} m). Pulsa “Recalcular desde mi posición”.</span>` : `<span style="color:#86efac">✔ Sobre la ruta.</span>`}`;
  const btn = $("#btn-gps");
  if (btn) btn.textContent = off ? "⚠️ Recalcular desde mi posición" : "⏹ Detener viaje";
}

function tripErr(err) {
  if (err && err.code === 1) {
    toast("Permiso de ubicación denegado: actívalo en tu navegador para el seguimiento GPS.");
    tripStop();
  } else {
    toast("Señal GPS perdida o débil — reintentando…");
  }
}

function tripStop() {
  if (tripWatch !== null) { navigator.geolocation.clearWatch(tripWatch); tripWatch = null; }
  if (tripMarker) { map.removeLayer(tripMarker); tripMarker = null; }
  const panel = $("#gps-panel"); if (panel) panel.remove();
  const btn = $("#btn-gps"); if (btn) btn.textContent = "📍 Iniciar viaje (GPS)";
  state.tripRecalc = false;
}

/* ================== MODO SIN CONEXIÓN (§20) ================== */
function wireOffline() {
  if ("serviceWorker" in navigator) {
    navigator.serviceWorker.register("sw.js").catch(() => {});
  }
  const banner = document.createElement("div");
  banner.id = "offline-banner";
  banner.style.cssText = "display:none;position:fixed;top:0;left:0;right:0;z-index:1500;background:#7c2d12;color:#fff;text-align:center;padding:6px 10px;font-size:12px;";
  banner.textContent = "📴 Sin conexión: el mapa base no se actualiza. Si ya visitaste la app, el ruteo y las reglas funcionan con datos descargados (pueden estar desactualizados).";
  document.body.appendChild(banner);
  const sync = () => { banner.style.display = navigator.onLine ? "none" : "block"; };
  window.addEventListener("online", () => { sync(); toast("📶 Conexión recuperada: datos actualizados."); });
  window.addEventListener("offline", () => { sync(); toast("📴 Sin conexión: modo local activado."); });
  sync();
}

/* ================== ARRANQUE ================== */
async function boot() {
  initMap();
  wireUI();
  updateTimeUI();
  $("#sel-day").value = String(state.day);

  try {
    const net = await (await fetch("data/network.json")).json();
    state.net = attachAdjacency(net);
    state.netMeta = net.meta || null;
    state.grid = buildGrid(net);
    applyShareHash();
    renderRecents();
    wireOffline();
    $("#loading").classList.add("done");
    refreshRestrictions();
    if (net.meta && net.meta.lite) {
      toast("⚠️ Modo demo: red vial simplificada (la descarga desde OpenStreetMap no estuvo disponible en el build).");
    } else {
      toast(`🇲🇽 Red nacional cargada: ${(net.meta.nodes || 0).toLocaleString("es-MX")} nodos · ${(net.meta.edges || 0).toLocaleString("es-MX")} tramos · ${(net.meta.libEdges || 0).toLocaleString("es-MX")} libramientos.`);
      if (net.meta.complete === false && ((net.meta.missingTiles && net.meta.missingTiles.length) || (net.meta.partialTiles && net.meta.partialTiles.length))) {
        const parts = [].concat(net.meta.missingTiles || [], (net.meta.partialTiles || []).map(t => t + " (parcial)"));
        setTimeout(() => toast(`⚠️ Red parcial: cobertura incompleta en ${parts.join(", ")}.`), 3800);
      }
    }
  } catch (err) {
    $("#loading").innerHTML = `<div style="color:#ef4444">No se pudo cargar la red vial.<br><small>${err.message}</small></div>`;
  }
}

boot();
