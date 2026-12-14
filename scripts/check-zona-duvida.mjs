// Self-check da zona de dúvida contra os dados reais de data/.
// Replica classificarDistancia() e confere as invariantes + mostra o ganho.
//   node scripts/check-zona-duvida.mjs
import fs from "node:fs";
import path from "node:path";
import assert from "node:assert/strict";

const raiz = path.resolve(import.meta.dirname, "..");
const DESCRITORES = path.join(raiz, "data", "descritores");
const perfis = JSON.parse(fs.readFileSync(path.join(raiz, "data", "perfis.json"), "utf-8"));
const eventos = JSON.parse(fs.readFileSync(path.join(raiz, "data", "eventos.json"), "utf-8"));

// Espelha lib/recognition-thresholds.ts
const LIMIAR_CERTO = 0.48;
const ZONA_DUVIDA_MAX = 0.58;
const classificar = (d) => (d < LIMIAR_CERTO ? "certo" : d < ZONA_DUVIDA_MAX ? "duvida" : "nao");

// Invariantes da função em si
assert.equal(classificar(0.30), "certo");
assert.equal(classificar(0.479), "certo");
assert.equal(classificar(0.48), "duvida", "o limiar pertence à dúvida, não ao certo");
assert.equal(classificar(0.579), "duvida");
assert.equal(classificar(0.58), "nao", "o teto pertence ao descarte");
assert.equal(classificar(0.90), "nao");

const achar = (a, p) => a.find((n) => n.startsWith(p)) ?? null;
const dist = (a, b) => {
  let s = 0;
  for (let i = 0; i < a.length; i++) { const d = a[i] - b[i]; s += d * d; }
  return Math.sqrt(s);
};
const selfiesDe = (p) =>
  (p.descriptors?.length > 0 ? p.descriptors : [p.descriptor]).filter(
    (d) => Array.isArray(d) && d.length === 128
  );

let totalCerto = 0, totalDuvida = 0;

for (const evento of eventos) {
  const pasta = evento.folder_id ? path.join(DESCRITORES, evento.folder_id) : null;
  if (!pasta || !fs.existsSync(pasta)) continue;
  const arquivos = fs.readdirSync(pasta);
  const nomeDesc = achar(arquivos, "_desc_");
  if (!nomeDesc) continue;

  const descF = JSON.parse(fs.readFileSync(path.join(pasta, nomeDesc), "utf-8"));
  const rostos = [];
  for (const ft of descF) for (const r of ft.rostos ?? []) rostos.push({ id: ft.fotoId, d: r.descriptor });
  if (!rostos.length) continue;

  console.log(`\n═══ ${evento.nome} ═══`);

  const linhas = [];
  for (const p of perfis) {
    const selfies = selfiesDe(p);
    if (!selfies.length) continue;

    const certo = new Set(), duvida = new Set();
    for (const r of rostos) {
      let melhor = Infinity;
      for (const s of selfies) { const d = dist(r.d, s); if (d < melhor) melhor = d; }
      const grau = classificar(melhor);
      if (grau === "certo") certo.add(r.id);
      else if (grau === "duvida") duvida.add(r.id);
    }
    // Uma foto já entregue nunca vira pergunta
    for (const id of certo) duvida.delete(id);

    if (certo.size === 0 && duvida.size === 0) continue;
    linhas.push({
      perfil: p.nome,
      entregueHoje: certo.size,
      perguntas: duvida.size,
      ganhoSeConfirmar: duvida.size > 0 ? `+${duvida.size}` : "—",
    });
    totalCerto += certo.size;
    totalDuvida += duvida.size;
  }
  console.table(linhas);
}

assert.ok(totalDuvida > 0, "nenhuma sugestão gerada — a zona de dúvida não está fazendo nada");

console.log(`\nentregue direto: ${totalCerto} fotos`);
console.log(`na zona de dúvida: ${totalDuvida} fotos a confirmar`);
console.log(`teto se todas forem confirmadas: ${totalCerto + totalDuvida} (${Math.round(((totalCerto + totalDuvida) / totalCerto - 1) * 100)}% a mais)`);
console.log("\nok — invariantes conferidas");
