/* Pruebas de ruteo RutaPesada — red nacional (o ZMG de respaldo). */
const fs = require('fs'), vm = require('vm');
const ctx = vm.createContext({ console });
for (const f of ['js/data.js', 'js/router.js'])
  vm.runInContext(fs.readFileSync(f, 'utf8'), ctx, { filename: f });
const netPath = fs.existsSync('data/network.json') ? 'data/network.json' : 'data/network-zmg-v1.json';
console.log('Red:', netPath);
const net = JSON.parse(fs.readFileSync(netPath, 'utf8'));
ctx.NET = net;
const out = vm.runInContext(`
  const t0 = Date.now();
  const net = attachAdjacency(this.NET);
  const grid = buildGrid(net);
  const res = { meta: { nodes: net.nodes.length, edges: net.edges.length, buildMs: Date.now() - t0 } };
  const t = (name, from, to, opts) => {
    const s = Date.now();
    const r = findRoute(net, grid, from, to, opts);
    res[name] = r.ok ? {
      ok: true, km: +(r.distance_m/1000).toFixed(1), min: Math.round(r.duration_min),
      wait: !!r.waitSuggestion, walk: Math.round(r.walkTotal||0),
      urban_km: +(r.urban_m/1000).toFixed(1), lib_km: +(r.lib_m/1000).toFixed(1),
      altLib: r.altLib ? +(r.altLib.distance_m/1000).toFixed(1) : null,
      warns: r.warnings.map(w => w.label),
      steps: r.instructions.slice(0,4).map(s => s.text),
      ms: Date.now() - s,
    } : { ok: false, reason: r.reason };
  };
  /* — ZMG (debe seguir funcionando sobre la red nacional) — */
  t('zmg_1_tlaque_andares_1030', [20.6405,-103.2933], [20.7073,-103.4176], {profile:'sencillo', exempt:false, day:1, minutes:630});
  t('zmg_2_tlaque_andares_0700', [20.6405,-103.2933], [20.7073,-103.4176], {profile:'sencillo', exempt:false, day:1, minutes:420});
  t('zmg_3_centro_gdl_1030', [20.5842,-103.3383], [20.6774,-103.3475], {profile:'semirremolque', exempt:false, day:1, minutes:630});
  t('zmg_4_doble_veda', [20.6142,-103.3105], [20.5218,-103.3110], {profile:'doble', exempt:false, day:1, minutes:450});
  t('zmg_5_torton_veda', [20.6142,-103.3105], [20.5218,-103.3110], {profile:'torton', exempt:false, day:1, minutes:450});
  t('zmg_6_exenta_veda', [20.6405,-103.2933], [20.7073,-103.4176], {profile:'doble', exempt:true, day:1, minutes:420});
  /* — Rutas nacionales — */
  t('nac_gdl_cdmx', [20.7073,-103.4176], [19.4326,-99.1332], {profile:'sencillo', exempt:false, day:1, minutes:630});
  t('nac_gdl_cdmx_avoid', [20.7073,-103.4176], [19.4326,-99.1332], {profile:'sencillo', exempt:false, day:1, minutes:630, avoidCities:true});
  t('nac_gdl_vallarta', [20.6597,-103.3496], [20.6537,-105.2253], {profile:'semirremolque', exempt:false, day:1, minutes:540});
  t('nac_mty_saltillo', [25.6866,-100.3161], [25.4232,-101.0053], {profile:'sencillo', exempt:false, day:1, minutes:600});
  t('nac_cdmx_veracruz', [19.4326,-99.1332], [19.1739,-96.1342], {profile:'doble', exempt:false, day:1, minutes:480});
  t('nac_tijuana_mty', [32.5149,-117.0382], [25.6866,-100.3161], {profile:'sencillo', exempt:false, day:1, minutes:600});
  JSON.stringify(res, null, 1);
`, ctx);
console.log(out);
