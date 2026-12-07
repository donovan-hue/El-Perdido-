/* Stub de Overpass para probar build.js localmente SIN red.
   Uso:  node -r ./tools/stub_fetch.js build.js
   Variables:
     STUB_FAIL_BOXES  lista "latMin,lonMin" (2 decimales) de tiles que responderán 502
     STUB_EMPTY_BOXES lista de tiles que responderán 0 elementos
*/
"use strict";

const failBoxes = (process.env.STUB_FAIL_BOXES || "")
  .split(";").map(s => s.trim()).filter(Boolean);
const emptyBoxes = (process.env.STUB_EMPTY_BOXES || "")
  .split(";").map(s => s.trim()).filter(Boolean);

const keyOf = (la, lo) => la.toFixed(2) + "," + lo.toFixed(2);

function makeElements(latMin, lonMin, latMax, lonMax, cls, seed) {
  const hw = /motorway|trunk/.test(cls) ? "motorway" : /primary/.test(cls) ? "primary"
    : /secondary/.test(cls) ? "secondary" : "tertiary";
  const els = [];
  const ROWS = 40;
  for (let r = 0; r < ROWS; r++) {
    // vialidades realistas: tramos locales de 5–15 km dentro del tile
    const t0 = (r + 0.5) / ROWS;
    const la = latMin + (latMax - latMin) * t0 * 0.9;
    const lo0 = lonMin + (lonMax - lonMin) * (0.1 + 0.8 * ((r * 7) % 13) / 13);
    const lo1 = lo0 + Math.min((lonMax - lonMin) * 0.12, 0.15);
    const l1 = Math.min(la + Math.min((latMax - latMin) * 0.04, 0.12), latMax);
    const id = seed * 100000 + r + 1;
    const nodes = [id * 10 + 1, id * 10 + 2, id * 10 + 3, id * 10 + 4];
    const geometry = [
      { lat: la, lon: lo0 },
      { lat: (la + l1) / 2, lon: lo0 + (lo1 - lo0) / 3 },
      { lat: (la + l1) / 2, lon: lo0 + (lo1 - lo0) * 2 / 3 },
      { lat: l1, lon: lo1 },
    ];
    const name = r % 3 === 0 ? "Libramiento de Prueba " + seed + "-" + r
      : r % 3 === 1 ? "Autovía de Prueba " + seed + "-" + r
      : "Carretera Federal " + seed + "-" + r;
    els.push({ type: "way", id, nodes, tags: { highway: hw, name, ref: r % 2 ? "MEX-" + r : "LIB-" + r }, geometry });
  }
  return els;
}

global.fetch = async (url, opts = {}) => {
  const body = opts.body || "";
  const m = decodeURIComponent(body.replace(/^data=/, "")).match(
    /\(([-\d.]+),([-\d.]+),([-\d.]+),([-\d.]+)\)/);
  if (!m) return { status: 400, text: async () => JSON.stringify({ elements: [] }) };
  const [latMin, lonMin, latMax, lonMax] = m.slice(1).map(Number);
  const clsM = decodeURIComponent(body.replace(/^data=/, "")).match(/highway"~"\^\(([^)]+)\)/);
  const cls = clsM ? clsM[1] : "motorway";
  const key = keyOf(latMin, lonMin);
  if (failBoxes.includes(key)) return { status: 502, text: async () => "" };
  const els = emptyBoxes.includes(key)
    ? []
    : makeElements(latMin, lonMin, latMax, lonMax, cls,
        Math.abs(Math.round(latMin * 100 + lonMin * 100)) % 9973 + 1);
  await new Promise(r => setTimeout(r, 5));
  return { status: 200, text: async () => JSON.stringify({ elements: els }) };
};

console.log("[stub_fetch] activo; tiles que fallan:", failBoxes.length ? failBoxes.join("; ") : "(ninguno)");
