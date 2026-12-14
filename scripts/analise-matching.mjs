// Mede a qualidade do matching atual contra os dados reais de data/.
// Simula thresholds diferentes e mostra quantas fotos a mais cada um entregaria.
//   node scripts/analise-matching.mjs
import fs from "node:fs";
import path from "node:path";

const raiz = path.resolve(import.meta.dirname, "..");
const DESCRITORES = path.join(raiz, "data", "descritores");
const perfis = JSON.parse(fs.readFileSync(path.join(raiz, "data", "perfis.json"), "utf-8"));
const eventos = JSON.parse(fs.readFileSync(path.join(raiz, "data", "eventos.json"), "utf-8"));

const achar = (a, p) => a.find((n) => n.startsWith(p)) ?? null;
const lerJson = (p) => { try { return JSON.parse(fs.readFileSync(p, "utf-8")); } catch { return null; } };

function dist(a, b) {
  let s = 0;
  for (let i = 0; i < a.length; i++) { const d = a[i] - b[i]; s += d * d; }
  return Math.sqrt(s);
}

function selfiesDe(p) {
  const lista = p.descriptors?.length > 0 ? p.descriptors : [p.descriptor];
  return lista.filter((d) => Array.isArray(d) && d.length === 128);
}

const THRESHOLDS = [0.40, 0.45, 0.48, 0.52, 0.55, 0.60];

for (const evento of eventos) {
  const pasta = evento.folder_id ? path.join(DESCRITORES, evento.folder_id) : null;
  if (!pasta || !fs.existsSync(pasta)) continue;

  const arquivos = fs.readdirSync(pasta);
  const desc = lerJson(path.join(pasta, achar(arquivos, "_desc_")));
  const fotos = Array.isArray(desc) ? desc : [];
  if (!fotos.length) continue;

  console.log(`\n═══ ${evento.nome} ═══`);

  // Rostos planos, com a foto de origem
  const rostos = [];
  for (const f of fotos) for (const r of f.rostos ?? []) rostos.push({ fotoId: f.fotoId, d: r.descriptor });
  console.log(`${fotos.length} fotos · ${rostos.length} rostos detectados`);

  // Para cada threshold, quantas fotos cada perfil receberia
  console.log("\nfotos entregues por threshold (match direto rosto-a-rosto):");
  const linhas = [];
  for (const p of perfis) {
    const selfies = selfiesDe(p);
    if (!selfies.length) continue;

    const linha = { perfil: p.nome };
    for (const t of THRESHOLDS) {
      const encontradas = new Set();
      for (const r of rostos) {
        for (const s of selfies) {
          if (dist(r.d, s) < t) { encontradas.add(r.fotoId); break; }
        }
      }
      linha[t.toFixed(2)] = encontradas.size;
    }
    linhas.push(linha);
  }
  console.table(linhas);

  // Distância mínima de cada perfil até o rosto mais parecido do evento:
  // diz se a pessoa ESTÁ nas fotos mas o threshold a barrou.
  console.log("distância até o rosto mais parecido (quanto menor, mais certeza):");
  const proximidade = perfis.map((p) => {
    const selfies = selfiesDe(p);
    if (!selfies.length) return { perfil: p.nome, melhor: "sem selfie" };
    let melhor = Infinity;
    for (const r of rostos) for (const s of selfies) { const d = dist(r.d, s); if (d < melhor) melhor = d; }
    return {
      perfil: p.nome,
      melhor: melhor.toFixed(3),
      veredito: melhor < 0.45 ? "match forte" : melhor < 0.55 ? "provável — barrado hoje" : "não está no evento",
    };
  });
  console.table(proximidade);
}

// ── Risco de falso positivo: perfis parecidos entre si ──
console.log("\n═══ risco de troca de identidade ═══");
console.log("distância entre as selfies de perfis diferentes (< 0.5 = risco de trocar um pelo outro):");
const pares = [];
for (let i = 0; i < perfis.length; i++) {
  for (let j = i + 1; j < perfis.length; j++) {
    const a = selfiesDe(perfis[i]), b = selfiesDe(perfis[j]);
    if (!a.length || !b.length) continue;
    let melhor = Infinity;
    for (const x of a) for (const y of b) { const d = dist(x, y); if (d < melhor) melhor = d; }
    if (melhor < 0.65) pares.push({ a: perfis[i].nome, b: perfis[j].nome, dist: melhor.toFixed(3) });
  }
}
if (pares.length) console.table(pares.sort((x, y) => x.dist - y.dist));
else console.log("nenhum par de perfis perigosamente próximo");
