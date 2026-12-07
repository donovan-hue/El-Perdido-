/* ============================================================
   RutaPesada · data.js
   Reglamento de circulación para unidades de carga — ZMG
   Fuentes: Ley de Movilidad del Estado de Jalisco (reforma 2019),
   Plan de Regulación de Límites de Circulación y Seguridad Vial
   para el AMG (vigente desde feb-2020), operativos Semov/Gob Jalisco
   (López Mateos Sur, 2023), Bando de Policía y Buen Gobierno municipales.
   ============================================================ */

const AREA_AMG = {
  id: "amg",
  name: "Polígono Metropolitano AMG",
  // polígono aproximado del área urbana de la ZMG (7 accesos vigilados)
  poly: [
    [20.7500, -103.5520], [20.7620, -103.4300], [20.7420, -103.3350],
    [20.7100, -103.2560], [20.6830, -103.1830], [20.6420, -103.1660],
    [20.5900, -103.2180], [20.5560, -103.2660], [20.5230, -103.3340],
    [20.5000, -103.4180], [20.5240, -103.4930], [20.5930, -103.5560],
    [20.6740, -103.5720],
  ],
};

const CENTROS = [
  {
    id: "centro-gdl", name: "Centro Histórico de Guadalajara",
    poly: [[20.6665, -103.3575], [20.6665, -103.3245], [20.6875, -103.3245], [20.6875, -103.3575]],
  },
  {
    id: "centro-zapopan", name: "Centro Histórico de Zapopan",
    poly: [[20.6710, -103.3995], [20.6710, -103.3800], [20.6875, -103.3800], [20.6875, -103.3995]],
  },
  {
    id: "centro-tlaquepaque", name: "Centro Histórico de San Pedro Tlaquepaque",
    poly: [[20.6330, -103.3035], [20.6330, -103.2870], [20.6485, -103.2870], [20.6485, -103.3035]],
  },
  {
    id: "centro-tonala", name: "Centro Histórico de Tonalá",
    poly: [[20.6180, -103.2445], [20.6180, -103.2225], [20.6355, -103.2225], [20.6355, -103.2445]],
  },
  {
    id: "centro-tlajomulco", name: "Centro de Tlajomulco de Zúñiga",
    poly: [[20.4665, -103.4530], [20.4665, -103.4375], [20.4805, -103.4375], [20.4805, -103.4530]],
  },
];

/* Tramo operativo López Mateos Sur: Plaza del Sol → San Agustín */
const LOPEZ_STRIP = { latMin: 20.5450, latMax: 20.6510, lonMin: -103.4300, lonMax: -103.3700 };

/* ===== Áreas con reglamento verificado (2025/2026) ===== */

/* Perímetro "A" del Centro Histórico de la CDMX (polígono aproximado del Anillo de Circunvalación).
   Aviso Semovi · Gaceta Oficial CDMX 20-sep-2019 (modificado 15-dic-2021). */
const AREA_CDMX_CH = {
  id: "cdmx-ch",
  name: 'Perímetro "A" · Centro Histórico CDMX',
  poly: [
    [19.4395, -99.1470], [19.4425, -99.1330], [19.4385, -99.1215],
    [19.4270, -99.1175], [19.4165, -99.1215], [19.4135, -99.1345],
    [19.4185, -99.1470],
  ],
};

/* Polígono de Zona de Gestión y Demanda de la ZMM (Monterrey): delimitado por el
   Libramiento Noreste, el Anillo Periférico y el Parque Nacional Cumbres de Monterrey.
   Acuerdo publicado en el Periódico Oficial de Nuevo León 22-mar-2025 (vigente 1-abr-2025). */
const AREA_ZMM = {
  id: "zmm",
  name: "Polígono ZMM Monterrey",
  poly: [
    [25.8050, -100.3650], [25.8150, -100.2650], [25.7350, -100.1800],
    [25.6150, -100.1500], [25.5150, -100.2100], [25.4900, -100.3150],
    [25.5500, -100.4200], [25.6650, -100.4350], [25.7550, -100.4150],
  ],
};

/* Centro Histórico y vialidades primarias del Municipio de Puebla (polígono aproximado).
   Dictamen RES. 2020/117 · Cabildo 18-sep-2020 · Gaceta Municipal del H. Ayuntamiento de Puebla. */
const AREA_PUEBLA = {
  id: "puebla-ch",
  name: "Centro y vialidades primarias de Puebla",
  poly: [
    [19.0620, -98.2290], [19.0640, -98.1930], [19.0450, -98.1800],
    [19.0230, -98.1880], [19.0175, -98.2140], [19.0330, -98.2300],
  ],
};

/* Vialidades permitidas como corredores intraurbanos durante la veda (6-9) */
const CORREDORES_VEDA = [
  { pat: "PERIFERICO", label: "Anillo Periférico" },
  { pat: "LAZARO CARDEN", label: "Calzada Lázaro Cárdenas" },
  { pat: "MICHEL", label: "Calzada R. Michel" },
  { pat: "GONZALEZ GALLO", label: "Av. González Gallo" },
  { pat: "GOBERNADOR CURIEL", label: "Av. Gobernador Curiel" },
  { pat: "DE JULIO", label: "Av. 8 de Julio" },
  { pat: "CIRCUITO METROPOLITANO", label: "Circuito Metropolitano Sur (Macrolibramiento)" },
  { pat: "LIBRAMIENTO", label: "Libramiento / Macrolibramiento" },
  { pat: "ZAPOTLANEJO", label: "Carretera a Zapotlanejo" },
  { pat: "NOGALES", label: "Carretera Guadalajara–Nogales" },
  { pat: "COLIMA", label: "Carretera a Colima" },
  { pat: "CHAPALA", label: "Carretera a Chapala" },
  { pat: "SALTO", label: "Carretera a El Salto" },
  { pat: "TEPIC", label: "Carretera a Tepic" },
  { pat: "Jiquilpan".toUpperCase(), label: "Carretera a Jiquilpan" },
];

const VEHICLES = {
  camioneta: {
    label: "Camioneta de carga (<3.8 t)", short: "Camioneta",
    ejes: "2 ejes", heavy: false,
    desc: "Camioneta ligera de carga (<3.8 t y ≤7.5 m). Sin vedas de carga pesada; sujeta a reglamentos locales de carga y descarga.",
  },
  ligero: {
    label: "Camión ligero C2 (3.8–12 t)", short: "Camión ligero",
    ejes: "2 ejes", heavy: false,
    desc: "Camión unitario ligero. En el Perímetro A de la CDMX opera de 20:00 a 10:00 h; sujeto a lineamientos municipales de carga.",
  },
  mediano: {
    label: "Camión mediano C3 (12–20 t)", short: "Camión mediano",
    ejes: "2–3 ejes", heavy: false,
    desc: "Camión unitario mediano (≤14 m). En el Perímetro A de la CDMX opera de 20:00 a 10:00 h; requiere permiso municipal en centros históricos.",
  },
  torton: {
    label: "Torton C2/C3 (sin remolque)", short: "Torton",
    ejes: "2–3 ejes", heavy: false,
    desc: "Camión unitario tipo torton. Sin restricción de veda matutina; requiere permiso en centros históricos.",
  },
  sencillo: {
    label: "Tractocamión sencillo", short: "Tráiler sencillo",
    ejes: "3–4 ejes", heavy: true,
    desc: "Vehículo de carga pesada. Veda 6:00–9:00 en el AMG; intraurbano permitido solo en corredores con permiso estatal.",
  },
  semirremolque: {
    label: "Tracto + semirremolque", short: "Semirremolque",
    ejes: "5 ejes", heavy: true,
    desc: "Vehículo de carga pesada. Veda 6:00–9:00 en el AMG; movimiento intraurbano restringido en ese horario.",
  },
  doble: {
    label: "Doble semirremolque (full)", short: "Doble remolque",
    ejes: "6–7 ejes", heavy: true,
    desc: "Configuración máxima. Veda 6:00–9:00 en el AMG; movimiento intraurbano restringido en ese horario.",
  },
  sobredimensionado: {
    label: "Sobredimensionado (permiso federal)", short: "Sobredimensionado",
    ejes: "config. especial", heavy: true,
    desc: "Unidad con dimensiones o peso fuera de los límites ordinarios. Requiere permiso federal (Ley de Caminos Nacionales), ruta autorizada y, en su caso, escolta. La ruta mostrada es indicativa y no sustituye la autorización.",
  },
  matpel: {
    label: "Materiales peligrosos (MATPEL)", short: "MATPEL",
    ejes: "según unidad", heavy: true,
    desc: "Transporte de sustancias peligrosas bajo NOM-002-SCT/2011: permiso federal, itinerario autorizado, unidad señalizada y personal certificado. La ruta mostrada es indicativa y no sustituye la autorización.",
  },
};

const EXENTOS = "Emergencia · militares · combustibles y materiales peligrosos (NOM-002-SCT/2011) · correspondencia y paquetería · alimentos · residuos peligrosos bio-infecciosos · equipos médicos";

/* ================== MOTOR DE REGLAS ================== */

function normName(s) {
  return (s || "")
    .normalize("NFD").replace(/[\u0300-\u036f]/g, "")
    .toUpperCase().replace(/\s+/g, " ").trim();
}

function pointInPoly(lat, lon, poly) {
  let inside = false;
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
    const yi = poly[i][0], xi = poly[i][1], yj = poly[j][0], xj = poly[j][1];
    if (((yi > lat) !== (yj > lat)) && (lon < ((xj - xi) * (lat - yi)) / (yj - yi) + xi)) inside = !inside;
  }
  return inside;
}

function inRect(lat, lon, r) {
  return lat >= r.latMin && lat <= r.latMax && lon >= r.lonMin && lon <= r.lonMax;
}

function edgeSamples(edge) {
  const g = edge.g || [];
  if (g.length === 0) return [];
  const picks = [0, Math.floor((g.length - 1) / 2), g.length - 1];
  return [...new Set(picks)].map(i => g[i]);
}

function matchCorredor(nameN) {
  for (const c of CORREDORES_VEDA) {
    if (nameN.includes(normName(c.pat))) return c;
  }
  return null;
}

/** Evalúa todas las reglas sobre una arista para un contexto dado. */
function evalEdge(edge, ctx) {
  const hits = [];
  const nameN = normName(edge.n) || normName(edge.r);
  const samples = edgeSamples(edge);
  const inAMG = samples.some(p => pointInPoly(p[0], p[1], AREA_AMG.poly));
  const inLopezStrip = nameN.includes("LOPEZ MATEOS") && samples.some(p => inRect(p[0], p[1], LOPEZ_STRIP));
  const centro = CENTROS.find(c => samples.some(p => pointInPoly(p[0], p[1], c.poly)));
  const corredor = matchCorredor(nameN);
  const profile = VEHICLES[ctx.profile] || VEHICLES.sencillo;

  /* --- R1 · Veda metropolitana 6:00–9:00 --- */
  const enVeda = ctx.day !== null && ctx.minutes >= 360 && ctx.minutes < 540; // 6:00–9:00
  if (profile.heavy && !ctx.exempt && inAMG && enVeda && !inLopezStrip) {
    if (corredor) {
      hits.push({
        rule: "veda-amg", level: "warn", label: "Corredor permitido durante la veda",
        msg: `${corredor.label}: corredor permitido 6:00–9:00${ctx.profile === "sencillo" ? " (requiere permiso estatal)" : " — movimiento intraurbano restringido a tráiler sencillo; transita solo en tránsito"}.`,
      });
    } else {
      hits.push({
        rule: "veda-amg", level: "blocked", label: "Veda metropolitana 6:00–9:00",
        msg: "Prohibido el tránsito de carga pesada dentro del polígono metropolitano de 6:00 a 9:00 h (lun–dom). Usa los corredores permitidos o espera a las 9:00.",
      });
    }
  }

  /* --- R2 · López Mateos Sur (Plaza del Sol → San Agustín) --- */
  if (profile.heavy && !ctx.exempt && inLopezStrip && enVeda) {
    hits.push({
      rule: "lopez-sur", level: "blocked", label: "Operativo López Mateos Sur 6:00–9:00",
      msg: "Tramo Plaza del Sol → San Agustín: prohibido carga pesada de 6:00 a 9:00 (Plan Integral de Movilidad para el Sur, operativo reforzado). Toma Circuito Metropolitano Sur o Carretera a Colima.",
    });
  }

  /* --- R3 · Centros históricos: prohibido 24/7 --- */
  if (centro && profile.heavy) {
    hits.push({
      rule: "centros", level: "blocked", label: `${centro.name}: veda total`,
      msg: "Los vehículos de carga pesada no pueden ingresar a los centros históricos del AMG (24/7). Realiza la entrega en la periferia con unidad menor.",
    });
  } else if (centro && !profile.heavy) {
    hits.push({
      rule: "centros", level: "warn", label: `${centro.name}: requiere permiso municipal`,
      msg: "El ingreso de carga (torton) al centro histórico requiere permiso municipal y está sujeto a horarios de carga/descarga.",
    });
  }

  /* --- R4 · Calle Hidalgo (Centro GDL) --- */
  if (nameN.includes("HIDALGO") && !nameN.includes("AV.") &&
      samples.some(p => pointInPoly(p[0], p[1], CENTROS[0].poly)) && profile.heavy) {
    hits.push({
      rule: "hidalgo", level: "blocked", label: "Calle Hidalgo: prohibido carga pesada",
      msg: "Queda prohibida la circulación de carga pesada por la Calle Hidalgo (Centro Histórico de Guadalajara).",
    });
  }

  /* --- R5 · Observaciones de infraestructura --- */
  if (nameN.includes("DE JULIO")) {
    hits.push({
      rule: "tunel-minerva", level: "info", label: "Túnel Minerva: verificar altura",
      msg: "En 8 de Julio se encuentra el Túnel de la Minerva: verifica altura libre y señalización antes de transitar.",
    });
  }

  /* --- R6 · CDMX · Perímetro "A" del Centro Histórico ---
     Aviso Semovi (Gaceta Oficial CDMX 20-sep-2019, modificado 15-dic-2021). */
  const inCDMX = samples.some(p => pointInPoly(p[0], p[1], AREA_CDMX_CH.poly));
  if (inCDMX && !ctx.exempt) {
    const tracto = ["sencillo", "semirremolque", "doble"].includes(ctx.profile);
    if (tracto) {
      hits.push({
        rule: "cdmx-ch", level: "blocked", label: "Perímetro A CDMX: prohibido permanente",
        msg: 'Prohibido permanente para tractocamiones con remolque o semirremolque, y unitarios mayores de 20 t o 14 m, dentro del Perímetro "A" del Centro Histórico. Realiza la entrega en la periferia con unidad menor.',
      });
    } else if (ctx.profile !== "camioneta" && ctx.minutes >= 600 && ctx.minutes < 1200) {
      hits.push({
        rule: "cdmx-ch", level: "blocked", label: "Perímetro A CDMX: horario 20:00–10:00",
        msg: 'Los unitarios de 3.8–20 t y ≤14 m solo circulan en el Perímetro "A" de 20:00 a 10:00 h. Exentos (con autorización Semovi/SSC): traslado de valores, revolvedoras y bombeo de concreto, volteo.',
      });
    }
  }

  /* --- R7 · Monterrey · polígono ZMM ---
     Reglamento Homologado de Tránsito ZMM + Acuerdo Estatal (Periódico Oficial NL 22-mar-2025). */
  const inZMM = samples.some(p => pointInPoly(p[0], p[1], AREA_ZMM.poly));
  if (inZMM && profile.heavy && !ctx.exempt) {
    const esAvenida = ["primary", "primary_link", "secondary", "secondary_link"].includes(edge.c);
    const picoMTY = (ctx.minutes >= 390 && ctx.minutes < 570) || (ctx.minutes >= 1080 && ctx.minutes < 1200);
    if (esAvenida && ctx.day !== null && ctx.day >= 1 && ctx.day <= 5 && picoMTY) {
      hits.push({
        rule: "mty-horario", level: "blocked", label: "MTY: tráileres restringidos en avenidas 6:30–9:30 y 18:00–20:00",
        msg: "Reglamento Homologado de Tránsito de la ZMM: los tráileres no pueden circular por avenidas principales de lunes a viernes de 6:30 a 9:30 y de 18:00 a 20:00. Usa el Anillo Periférico o los libramientos.",
      });
    }
  }
  if (inZMM && !ctx.exempt && ctx.profile !== "camioneta" && ctx.minutes >= 360 && ctx.minutes < 1320) {
    hits.push({
      rule: "mty-transito", level: "warn", label: "MTY: carga de tránsito restringida 6:00–22:00",
      msg: "Acuerdo de Nuevo León (Periódico Oficial 22-mar-2025): la carga sin destino dentro del polígono ZMM no puede transitar por la ciudad de 6:00 a 22:00; usa el Libramiento Noreste, el Anillo Periférico o la Autopista Monterrey–Cadereyta. Si tu entrega es dentro del polígono, la regla no aplica.",
    });
  }

  /* --- R8 · Puebla · Centro y vialidades primarias ---
     Dictamen RES. 2020/117, H. Ayuntamiento de Puebla (Cabildo 18-sep-2020). */
  const inPuebla = samples.some(p => pointInPoly(p[0], p[1], AREA_PUEBLA.poly));
  if (inPuebla && !ctx.exempt) {
    const picoPue = (ctx.minutes >= 420 && ctx.minutes < 540) ||
                    (ctx.minutes >= 780 && ctx.minutes < 900) ||
                    (ctx.minutes >= 1080 && ctx.minutes < 1260);
    if (ctx.profile === "doble") {
      hits.push({
        rule: "puebla-carga", level: "blocked", label: "Puebla: doble remolque prohibido",
        msg: "El tractocamión doblemente articulado no puede circular por el Centro Histórico ni las vialidades primarias del municipio de Puebla. Configuración máxima autorizada: tracto articulado de 3 a 5 ejes (con autorización de ruta para secundarias).",
      });
    } else if (picoPue) {
      hits.push({
        rule: "puebla-carga", level: ctx.profile === "camioneta" ? "warn" : "blocked",
        label: "Puebla: horarios de mayor flujo 7–9 · 13–15 · 18–21",
        msg: "Los vehículos de carga no pueden circular por el Centro Histórico ni las vialidades primarias de 7:00 a 9:00, 13:00 a 15:00 y 18:00 a 21:00. Las maniobras de carga/descarga se realizan fuera de esos horarios (en primarias: 21:00–00:00).",
      });
    }
    const esSecundaria = ["secondary", "secondary_link", "tertiary", "tertiary_link", "residential", "unclassified"].includes(edge.c);
    if (esSecundaria && profile.heavy) {
      hits.push({
        rule: "puebla-carga", level: "warn", label: "Puebla: secundarias requieren autorización",
        msg: "En vialidades secundarias solo se permiten unidades de 2–3 ejes; los tracto camiones articulados de 3 a 5 ejes requieren autorización escrita de la Secretaría de Movilidad, que define ruta, horarios y condiciones.",
      });
    }
  }

  /* --- R9 · Sobredimensionado / MATPEL: autorización federal (aviso) ---
     Ley de Caminos Nacionales y su reglamento · NOM-002-SCT/2011 (MATPEL).
     No se inventan restricciones locales: solo se recuerda que el servicio
     requiere permiso federal vigente, ruta autorizada y, en su caso, escolta. */
  if (ctx.profile === "sobredimensionado" && ["motorway", "trunk", "primary"].includes(edge.c)) {
    hits.push({
      rule: "sobredimensionado", level: "info", label: "Sobredimensionado: permiso federal y ruta autorizada",
      msg: "La circulación con dimensiones o peso excepcionales requiere permiso federal (Ley de Caminos Nacionales y su reglamento), ruta autorizada y, en su caso, elementos de escolta. El trazo mostrado es indicativo: no sustituye la autorización ni garantiza que la vía admita tu configuración.",
    });
  }
  if (ctx.profile === "matpel" && ["motorway", "trunk", "primary"].includes(edge.c)) {
    hits.push({
      rule: "matpel", level: "info", label: "MATPEL: NOM-002-SCT/2011",
      msg: "El transporte de materiales peligrosos opera bajo la NOM-002-SCT/2011: permiso federal, itinerario autorizado, unidad con señalamiento y personal certificado. El trazo mostrado es indicativo y no sustituye la autorización.",
    });
  }

  let status = "ok";
  if (hits.some(h => h.level === "blocked")) status = "blocked";
  else if (hits.some(h => h.level === "warn")) status = "warn";
  return { status, hits };
}

/** Nivel de pintado de la capa de restricciones para una arista. */
function edgePaint(edge, ctx) {
  const ev = evalEdge(edge, ctx);
  if (ev.status === "blocked") return { color: "#dc2626", weight: 5, ev };
  if (ev.status === "warn") return { color: "#f59e0b", weight: 5, ev };
  if (matchCorredor(normName(edge.n) || normName(edge.r))) return { color: "#16a34a", weight: 4, ev };
  return { color: "#22c55e", weight: 3, ev };
}

/* ================== LUGARES / GAZETTEER (nacional) ================== */

const PLACES = [
  /* --- ZMG (referencia local) --- */
  { n: "Centro Histórico de Guadalajara", lat: 20.6774, lon: -103.3475, t: "Centro" },
  { n: "Centro de San Pedro Tlaquepaque", lat: 20.6405, lon: -103.2933, t: "Centro" },
  { n: "Centro de Zapopan", lat: 20.6780, lon: -103.3900, t: "Centro" },
  { n: "Centro de Tonalá", lat: 20.6260, lon: -103.2330, t: "Centro" },
  { n: "Tlajomulco de Zúñiga", lat: 20.4735, lon: -103.4445, t: "Centro" },
  { n: "Plaza del Sol", lat: 20.6452, lon: -103.3882, t: "Comercio" },
  { n: "Andares", lat: 20.7073, lon: -103.4176, t: "Comercio" },
  { n: "La Gran Plaza", lat: 20.6512, lon: -103.3860, t: "Comercio" },
  { n: "Plaza Galerías", lat: 20.6757, lon: -103.3307, t: "Comercio" },
  { n: "Macroplaza Tlaquepaque", lat: 20.6458, lon: -103.2885, t: "Comercio" },
  { n: "Mercado de Abastos", lat: 20.6595, lon: -103.3495, t: "Logística" },
  { n: "Central de Autobuses Nueva Central", lat: 20.6765, lon: -103.3315, t: "Logística" },
  { n: "Aeropuerto Internacional de Guadalajara (MIG)", lat: 20.5218, lon: -103.3110, t: "Logística" },
  { n: "CEDI Liverpool Tlaquepaque", lat: 20.5842, lon: -103.3383, t: "Logística" },
  { n: "Parque Industrial El Marqués", lat: 20.5878, lon: -103.4325, t: "Industrial" },
  { n: "Zona Industrial Tlaquepaque", lat: 20.6142, lon: -103.3105, t: "Industrial" },
  { n: "Zona Industrial Tonalá", lat: 20.6166, lon: -103.2288, t: "Industrial" },
  { n: "Universidad de Guadalajara (CU)", lat: 20.6546, lon: -103.3251, t: "Educación" },
  { n: "ITESO", lat: 20.5935, lon: -103.4528, t: "Educación" },
  { n: "Minerva", lat: 20.6714, lon: -103.3748, t: "Referencia" },
  { n: "Arcos de Guadalajara", lat: 20.6630, lon: -103.3403, t: "Referencia" },
  { n: "Periférico Sur × López Mateos", lat: 20.6284, lon: -103.3978, t: "Referencia" },
  { n: "Circuito Metropolitano Sur × Chapala", lat: 20.5627, lon: -103.3166, t: "Referencia" },
  { n: "San Agustín (López Mateos × Colima)", lat: 20.5560, lon: -103.4080, t: "Referencia" },
  { n: "El Salto", lat: 20.5560, lon: -103.3100, t: "Municipio" },
  /* --- Principales ciudades de la República --- */
  { n: "Ciudad de México (Zócalo)", lat: 19.4326, lon: -99.1332, t: "Capital" },
  { n: "Toluca", lat: 19.2891, lon: -99.6556, t: "Capital" },
  { n: "Puebla", lat: 19.0414, lon: -98.2063, t: "Capital" },
  { n: "Tlaxcala", lat: 19.3139, lon: -98.2405, t: "Capital" },
  { n: "Cuernavaca", lat: 18.9242, lon: -99.2216, t: "Capital" },
  { n: "Pachuca", lat: 20.1011, lon: -98.7592, t: "Capital" },
  { n: "Querétaro", lat: 20.5888, lon: -100.3899, t: "Capital" },
  { n: "San Luis Potosí", lat: 22.1565, lon: -100.9855, t: "Capital" },
  { n: "Aguascalientes", lat: 21.8853, lon: -102.2916, t: "Capital" },
  { n: "Zacatecas", lat: 22.7709, lon: -102.5832, t: "Capital" },
  { n: "Durango", lat: 24.0277, lon: -104.6532, t: "Capital" },
  { n: "Chihuahua", lat: 28.6353, lon: -106.0889, t: "Capital" },
  { n: "Saltillo", lat: 25.4232, lon: -101.0053, t: "Capital" },
  { n: "Monterrey", lat: 25.6866, lon: -100.3161, t: "Capital" },
  { n: "Victoria de Durango", lat: 24.0277, lon: -104.6532, t: "Capital" },
  { n: "Culiacán", lat: 24.8091, lon: -107.3940, t: "Capital" },
  { n: "Tepic", lat: 21.5085, lon: -104.8930, t: "Capital" },
  { n: "Colima", lat: 19.2452, lon: -103.7240, t: "Capital" },
  { n: "Morelia", lat: 19.7060, lon: -101.1950, t: "Capital" },
  { n: "Uruapan", lat: 19.4200, lon: -102.0620, t: "Ciudad" },
  { n: "León", lat: 21.1221, lon: -101.6832, t: "Ciudad" },
  { n: "Irapuato", lat: 20.6767, lon: -101.3563, t: "Ciudad" },
  { n: "Celaya", lat: 20.5235, lon: -100.8150, t: "Ciudad" },
  { n: "Tijuana", lat: 32.5149, lon: -117.0382, t: "Frontera" },
  { n: "Mexicali", lat: 32.6245, lon: -115.4523, t: "Capital" },
  { n: "Ensenada", lat: 31.8667, lon: -116.5964, t: "Puerto" },
  { n: "La Paz (B.C.S.)", lat: 24.1426, lon: -110.3128, t: "Capital" },
  { n: "Cabo San Lucas", lat: 22.8909, lon: -109.9124, t: "Ciudad" },
  { n: "Hermosillo", lat: 29.0729, lon: -110.9559, t: "Capital" },
  { n: "Ciudad Obregón", lat: 27.4854, lon: -109.9309, t: "Ciudad" },
  { n: "Nogales", lat: 31.3060, lon: -110.9410, t: "Frontera" },
  { n: "Ciudad Juárez", lat: 31.6904, lon: -106.4245, t: "Frontera" },
  { n: "Delicias", lat: 28.1901, lon: -105.4701, t: "Ciudad" },
  { n: "Torreón", lat: 25.5428, lon: -103.4068, t: "Ciudad" },
  { n: "Gómez Palacio", lat: 25.5710, lon: -103.4960, t: "Ciudad" },
  { n: "Monclova", lat: 26.9060, lon: -101.4160, t: "Ciudad" },
  { n: "Piedras Negras", lat: 28.7000, lon: -100.5167, t: "Frontera" },
  { n: "Nuevo Laredo", lat: 27.4763, lon: -99.5164, t: "Frontera" },
  { n: "Reynosa", lat: 26.0925, lon: -98.2769, t: "Frontera" },
  { n: "Matamoros", lat: 25.8690, lon: -97.5027, t: "Frontera" },
  { n: "Tampico", lat: 22.2331, lon: -97.8622, t: "Puerto" },
  { n: "Ciudad Victoria", lat: 23.7369, lon: -99.1411, t: "Capital" },
  { n: "Ciudad Valles", lat: 21.9500, lon: -99.0167, t: "Ciudad" },
  { n: "Mazatlán", lat: 23.2494, lon: -106.4111, t: "Puerto" },
  { n: "Puerto Vallarta", lat: 20.6537, lon: -105.2253, t: "Puerto" },
  { n: "Manzanillo", lat: 19.0513, lon: -104.3188, t: "Puerto" },
  { n: "Lázaro Cárdenas", lat: 17.9583, lon: -102.1994, t: "Puerto" },
  { n: "Zihuatanejo", lat: 17.6434, lon: -101.5521, t: "Ciudad" },
  { n: "Acapulco", lat: 16.8531, lon: -99.8237, t: "Puerto" },
  { n: "Chilpancingo", lat: 17.5506, lon: -99.5058, t: "Capital" },
  { n: "Iguala", lat: 18.3467, lon: -99.5397, t: "Ciudad" },
  { n: "Oaxaca", lat: 17.0732, lon: -96.7266, t: "Capital" },
  { n: "Salina Cruz", lat: 16.1750, lon: -95.1944, t: "Puerto" },
  { n: "Puerto Escondido", lat: 15.8617, lon: -97.0631, t: "Puerto" },
  { n: "Tuxtla Gutiérrez", lat: 16.7511, lon: -93.1062, t: "Capital" },
  { n: "San Cristóbal de las Casas", lat: 16.7371, lon: -92.6376, t: "Ciudad" },
  { n: "Tapachula", lat: 14.9060, lon: -92.2634, t: "Frontera" },
  { n: "Villahermosa", lat: 17.9892, lon: -92.9475, t: "Capital" },
  { n: "Comalcalco", lat: 18.2667, lon: -93.2167, t: "Ciudad" },
  { n: "Campeche", lat: 19.8439, lon: -90.5252, t: "Capital" },
  { n: "Mérida", lat: 20.9674, lon: -89.5926, t: "Capital" },
  { n: "Valladolid (Yucatán)", lat: 20.6884, lon: -88.2005, t: "Ciudad" },
  { n: "Cancún", lat: 21.1619, lon: -86.8515, t: "Ciudad" },
  { n: "Playa del Carmen", lat: 20.6296, lon: -87.0739, t: "Ciudad" },
  { n: "Chetumal", lat: 18.5047, lon: -88.3038, t: "Capital" },
  { n: "Xalapa", lat: 19.5438, lon: -96.9102, t: "Capital" },
  { n: "Veracruz", lat: 19.1739, lon: -96.1342, t: "Puerto" },
  { n: "Coatzacoalcos", lat: 18.1345, lon: -94.4590, t: "Puerto" },
  { n: "Poza Rica", lat: 20.5333, lon: -97.4667, t: "Ciudad" },
  { n: "Córdoba (Veracruz)", lat: 18.8833, lon: -96.9333, t: "Ciudad" },
  { n: "Minatitlán", lat: 18.0000, lon: -94.5500, t: "Industrial" },
  { n: "Tepatitlán", lat: 20.8167, lon: -102.7333, t: "Ciudad" },
  { n: "Lagos de Moreno", lat: 21.3500, lon: -101.9333, t: "Ciudad" },
  { n: "Autlán", lat: 19.7700, lon: -104.3700, t: "Ciudad" },
  { n: "Zamora (Michoacán)", lat: 19.9855, lon: -102.2839, t: "Ciudad" },
  { n: "Tecate", lat: 32.5700, lon: -116.6300, t: "Frontera" },
  { n: "Río Verde (SLP)", lat: 21.9300, lon: -100.0000, t: "Ciudad" },
  { n: "Matehuala", lat: 23.6500, lon: -100.6500, t: "Ciudad" },
];
