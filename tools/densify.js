#!/usr/bin/env node
/**
 * RutaPesada · densify.js
 * 1) Parte tramos largos en pasos cortos (~100 m) usando la geometría existente,
 *    para que el "snap" de origen/destino sea preciso.
 * 2) Compacta el JSON: tabla de nombres interna, clases como índices y geometría
 *    derivada de los nodos (se reconstruye en expandNet, router.js).
 * Uso: node tools/densify.js data/network.json
 */
const fs = require("fs");

const SPACING = 100; // metros mínimos entre nodos
const CLS = ["motorway","motorway_link","trunk","trunk_link","primary","primary_link",
             "secondary","secondary_link","tertiary","tertiary_link"];

function hav(a, b) {
  const R = 6371000, dLat = (b[0] - a[0]) * Math.PI / 180, dLon = (b[1] - a[1]) * Math.PI / 180;
  const la1 = a[0] * Math.PI / 180, la2 = b[0] * Math.PI / 180;
  const h = Math.sin(dLat / 2) ** 2 + Math.cos(la1) * Math.cos(la2) * Math.sin(dLon / 2) ** 2;
  return 2 * R * Math.asin(Math.sqrt(h));
}

const path = process.argv[2] || "data/network.json";
const net = JSON.parse(fs.readFileSync(path, "utf8"));

// expandir formato compacto previo si hace falta
const getG = (e) => e.g || [net.nodes[e.a], net.nodes[e.b]];
const getName = (e) => (typeof e.n === "number" ? (net.names[e.n] || "") : (e.n || e.r || ""));

const nodes = [];
const nodeIdx = new Map();
const idxOf = (p) => {
  const key = p[0] + "," + p[1];
  if (!nodeIdx.has(key)) {
    nodeIdx.set(key, nodes.length);
    nodes.push(p);
  }
  return nodeIdx.get(key);
};

const names = [];
const nameIdx = new Map();
const nameOf = (label) => {
  if (!label) return -1;
  if (!nameIdx.has(label)) {
    nameIdx.set(label, names.length);
    names.push(label);
  }
  return nameIdx.get(label);
};

const edges = [];
for (const e of net.edges) {
  const g = getG(e);
  const label = getName(e);
  const keep = [0];
  let lastK = 0;
  for (let i = 1; i < g.length - 1; i++) {
    if (hav(g[lastK], g[i]) >= SPACING) { keep.push(i); lastK = i; }
  }
  if (g.length >= 2 && keep[keep.length - 1] !== g.length - 1) keep.push(g.length - 1);

  for (let i = 0; i < keep.length - 1; i++) {
    const p = g[keep[i]], q = g[keep[i + 1]];
    const a = idxOf(p), b = idxOf(q);
    if (a === b) continue;
    edges.push({
      a, b, n: nameOf(label),
      c: CLS.indexOf(e.c), d: e.d,
      m: Math.round(hav(p, q)), k: e.k,
    });
  }
}

const out = {
  meta: { ...net.meta, densified: `spacing=${SPACING}m compact` },
  classes: CLS, names, nodes, edges,
};
fs.writeFileSync(path, JSON.stringify(out));
console.log(`nodos: ${nodes.length.toLocaleString()}  aristas: ${edges.length.toLocaleString()}  nombres: ${names.length}  (${(fs.statSync(path).size / 1e6).toFixed(2)} MB)`);
