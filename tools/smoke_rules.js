#!/usr/bin/env node
/* ============================================================
   RutaPesada · smoke_rules.js — batería de humo del motor de reglas
   Uso:  node tools/smoke_rules.js [ruta/a/data.js]
   Por defecto evalúa js/data.js del repo. 12+ casos con veredicto
   esperado según fuentes legales verificadas (ver README §37.06).
   Sale con código != 0 si algún caso falla.
   ============================================================ */
"use strict";
const fs = require("fs");
const vm = require("vm");
const path = require("path");

const file = path.resolve(process.argv[2] || path.join(__dirname, "..", "js", "data.js"));
const src = fs.readFileSync(file, "utf8");
const sandbox = {};
vm.createContext(sandbox);
vm.runInContext(src + "\n;globalThis.__VKEYS = Object.keys(VEHICLES);", sandbox, { filename: file });
const { evalEdge } = sandbox;
if (typeof evalEdge !== "function") { console.error("evalEdge no encontrado en " + file); process.exit(2); }

/* helpers: edge {n nombre, r ref, c clase, g [[lat,lon],…]} · ctx {profile, day, minutes, exempt}
   day: 0=dom … 6=sáb (como Date.getDay) · minutes: minutos desde medianoche */
const E = (n, c, g) => ({ n, r: "", c, g });
const pt = (lat, lon) => [[lat, lon], [lat, lon], [lat, lon]];
const GDL_CENTRO = pt(20.6770, -103.3410);   // Calle Hidalgo, Centro GDL
const AMG_LIBRE  = pt(20.6000, -103.3000);   // Tlaquepaque fuera de centros
const CDMX_CH    = pt(19.4280, -99.1330);    // Perímetro A
const ZMM        = pt(25.6700, -100.3150);   // Monterrey centro
const PUEBLA     = pt(19.0420, -98.2050);    // Centro Puebla

let pass = 0, fail = 0;
function check(name, edge, ctx, expectStatus, expectRules) {
  const r = evalEdge(edge, ctx);
  const rules = r.hits.map(h => h.rule + ":" + h.level);
  const okStatus = r.status === expectStatus;
  const okRules = (expectRules || []).every(x => rules.includes(x));
  const ok = okStatus && okRules;
  console.log((ok ? "PASS" : "FAIL") + "  " + name + "  → " + r.status + " [" + rules.join(", ") + "]");
  if (ok) pass++; else { fail++; console.log("      esperado: " + expectStatus + " [" + (expectRules || []).join(", ") + "]"); }
}

/* 1-3 · CDMX Perímetro A */
check("cdmx tracto 12h → prohibido permanente",
  E("Eje Central", "primary", CDMX_CH), { profile: "sencillo", day: 1, minutes: 720, exempt: false },
  "blocked", ["cdmx-ch:blocked"]);
check("cdmx mediano 15h → horario 20-10",
  E("República de Cuba", "primary", CDMX_CH), { profile: "mediano", day: 1, minutes: 900, exempt: false },
  "blocked", ["cdmx-ch:blocked"]);
check("cdmx mediano 21h → permitido",
  E("República de Cuba", "primary", CDMX_CH), { profile: "mediano", day: 1, minutes: 1260, exempt: false },
  "ok", []);
check("cdmx camioneta 15h → permitido",
  E("República de Cuba", "primary", CDMX_CH), { profile: "camioneta", day: 1, minutes: 900, exempt: false },
  "ok", []);

/* 4-6 · Monterrey ZMM */
check("mty tracto lunes 8h avenida → horario + tránsito",
  E("Av. Constitución", "primary", ZMM), { profile: "sencillo", day: 1, minutes: 480, exempt: false },
  "blocked", ["mty-horario:blocked", "mty-transito:warn"]);
check("mty tracto lunes 12h autopista → solo tránsito",
  E("Autopista a Saltillo", "motorway", ZMM), { profile: "sencillo", day: 1, minutes: 720, exempt: false },
  "warn", ["mty-transito:warn"]);
check("mty tracto sábado 8h avenida → solo tránsito (sin horario)",
  E("Av. Constitución", "primary", ZMM), { profile: "sencillo", day: 6, minutes: 480, exempt: false },
  "warn", ["mty-transito:warn"]);

/* 7-9 · Puebla */
check("puebla doble remolque → prohibido",
  E("Blvd. Valsequillo", "primary", PUEBLA), { profile: "doble", day: 1, minutes: 720, exempt: false },
  "blocked", ["puebla-carga:blocked"]);
check("puebla sencillo 8h pico → prohibido",
  E("2 Sur", "primary", PUEBLA), { profile: "sencillo", day: 1, minutes: 480, exempt: false },
  "blocked", ["puebla-carga:blocked"]);
check("puebla sencillo 12h secundaria → autorización",
  E("Calle secundaria", "secondary", PUEBLA), { profile: "sencillo", day: 1, minutes: 720, exempt: false },
  "warn", ["puebla-carga:warn"]);

/* 10-12 · ZMG */
check("zmg sencillo 7h sin corredor → veda",
  E("Av. Revolución", "primary", AMG_LIBRE), { profile: "sencillo", day: 1, minutes: 420, exempt: false },
  "blocked", ["veda-amg:blocked"]);
check("zmg sencillo 7h Periférico → corredor warn",
  E("Anillo Periférico", "primary", AMG_LIBRE), { profile: "sencillo", day: 1, minutes: 420, exempt: false },
  "warn", ["veda-amg:warn"]);
check("zmg camioneta 7h → sin veda",
  E("Av. Revolución", "primary", AMG_LIBRE), { profile: "camioneta", day: 1, minutes: 420, exempt: false },
  "ok", []);

/* 13-15 · centros, exentos, Hidalgo */
check("zmg sencillo centro GDL 12h → veda total 24/7",
  E("Calle Hidalgo", "", GDL_CENTRO), { profile: "sencillo", day: 1, minutes: 720, exempt: false },
  "blocked", ["centros:blocked", "hidalgo:blocked"]);
check("exento tracto CDMX 12h → permitido",
  E("Eje Central", "primary", CDMX_CH), { profile: "sencillo", day: 1, minutes: 720, exempt: true },
  "ok", []);
check("zmg torton 7h fuera de centro → permitido",
  E("Av. Revolución", "primary", AMG_LIBRE), { profile: "torton", day: 1, minutes: 420, exempt: false },
  "ok", []);

/* 16-18 · MATPEL / sobredimensionado (avisos de permiso federal) */
check("sobredimensionado autopista 12h → aviso de permiso federal",
  E("Autopista Guadalajara–Chapala", "motorway", AMG_LIBRE), { profile: "sobredimensionado", day: 1, minutes: 720, exempt: false },
  "ok", ["sobredimensionado:info"]);
check("matpel autopista 12h → aviso NOM-002",
  E("Autopista a Nogales", "motorway", AMG_LIBRE), { profile: "matpel", day: 1, minutes: 720, exempt: false },
  "ok", ["matpel:info"]);
check("sencillo autopista 12h → sin avisos MATPEL/sobredim",
  E("Autopista a Nogales", "motorway", AMG_LIBRE), { profile: "sencillo", day: 1, minutes: 720, exempt: false },
  "ok", []);

console.log("----");
console.log("data.js: " + file);
console.log("VEHICLES: " + (sandbox.__VKEYS || []).join(", "));
console.log(pass + " PASS / " + fail + " FAIL");
process.exit(fail ? 1 : 0);
