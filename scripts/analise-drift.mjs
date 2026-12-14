// Mede o "drift" do clustering: o centroide é média móvel, então ele caminha
// conforme rostos entram. Um rosto longe do SEED (primeiro rosto do cluster) mas
// perto do centroide atual = pessoa diferente que entrou por encadeamento.
//   node scripts/analise-drift.mjs
import fs from "node:fs";
import path from "node:path";

const raiz = path.resolve(import.meta.dirname, "..");
const DESCRITORES = path.join(raiz, "data", "descritores");
const eventos = JSON.parse(fs.readFileSync(path.join(raiz, "data", "eventos.json"), "utf-8"));

const achar = (a, p) => a.find((n) => n.startsWith(p)) ?? null;

function dist(a, b) {
  let s = 0;
  for (let i = 0; i < a.length; i++) { const d = a[i] - b[i]; s += d * d; }
  return Math.sqrt(s);
}

/** Replica lib/clustering.ts, guardando o seed e os índices dos rostos. */
function clusterizar(dets, t) {
  const cs = [];
  for (let k = 0; k < dets.length; k++) {
    const det = dets[k];
    let mc = null, md = Infinity;
    for (const c of cs) { const d = dist(det.d, c.c); if (d < md) { md = d; mc = c; } }
    if (mc && md < t) {
      const n = mc.n;
      for (let i = 0; i < 128; i++) mc.c[i] = (mc.c[i] * n + det.d[i]) / (n + 1);
      mc.n = n + 1;
      mc.ros.push(k);
      mc.fotos.add(det.id);
    } else {
      cs.push({ c: [...det.d], seed: [...det.d], n: 1, ros: [k], fotos: new Set([det.id]) });
    }
  }
  return cs;
}

for (const evento of eventos) {
  const pasta = evento.folder_id ? path.join(DESCRITORES, evento.folder_id) : null;
  if (!pasta || !fs.existsSync(pasta)) continue;
  const arquivos = fs.readdirSync(pasta);
  const descF = JSON.parse(fs.readFileSync(path.join(pasta, achar(arquivos, "_desc_")), "utf-8"));

  const dets = [];
  for (const ft of descF) for (const r of ft.rostos ?? []) dets.push({ id: ft.fotoId, d: r.descriptor });
  if (!dets.length) continue;

  console.log(`\n═══ ${evento.nome} — ${dets.length} rostos ═══`);

  const cs = clusterizar(dets, 0.50);
  const grandes = cs.filter((c) => c.n >= 10).sort((a, b) => b.n - a.n);

  console.log("drift do centroide nos clusters grandes (t=0.50):");
  const linhas = grandes.slice(0, 8).map((c) => {
    const longe = c.ros.filter((k) => dist(dets[k].d, c.seed) > 0.60).length;
    return {
      rostos: c.n,
      fotos: c.fotos.size,
      driftDoSeed: dist(c.c, c.seed).toFixed(3),
      rostosLongeDoSeed: longe,
      pctContaminado: Math.round((longe / c.n) * 100) + "%",
    };
  });
  console.table(linhas);

  const totalRostos = cs.reduce((s, c) => s + c.n, 0);
  const contaminados = cs.reduce(
    (s, c) => s + c.ros.filter((k) => dist(dets[k].d, c.seed) > 0.60).length, 0
  );
  console.log(
    `contaminação global: ${contaminados}/${totalRostos} rostos (${Math.round((contaminados / totalRostos) * 100)}%)` +
    ` — rosto agrupado com alguém a mais de 0.60 do primeiro rosto do cluster`
  );
}

console.log("\n>> drift alto = o cluster virou 'várias pessoas parecidas' em vez de uma.");
console.log(">> é por isso que expandir match via cluster multiplica as fotos entregues,");
console.log(">> e também por que isso traz foto de outra pessoa junto.");
