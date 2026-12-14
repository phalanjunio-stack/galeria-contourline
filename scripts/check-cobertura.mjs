// Self-check da agregação de /api/admin/cobertura, rodando contra os dados reais
// em data/. Replica o cálculo da rota e confere as invariantes.
//   node scripts/check-cobertura.mjs
import fs from "node:fs";
import path from "node:path";
import assert from "node:assert/strict";

const raiz = path.resolve(import.meta.dirname, "..");
const DESCRITORES = path.join(raiz, "data", "descritores");

const eventos = JSON.parse(fs.readFileSync(path.join(raiz, "data", "eventos.json"), "utf-8"));
const perfis = JSON.parse(fs.readFileSync(path.join(raiz, "data", "perfis.json"), "utf-8"));

const achar = (arquivos, prefixo) => arquivos.find((n) => n.startsWith(prefixo)) ?? null;
const lerJson = (p) => { try { return JSON.parse(fs.readFileSync(p, "utf-8")); } catch { return null; } };

let comRostoTotal = 0;
let atribuidasTotal = 0;
const linhas = [];

for (const evento of eventos) {
  const pasta = evento.folder_id ? path.join(DESCRITORES, evento.folder_id) : null;
  const arquivos = pasta && fs.existsSync(pasta) ? fs.readdirSync(pasta) : [];

  const nomeDesc = achar(arquivos, "_desc_");
  const nomeMatches = achar(arquivos, "_matches_");
  const nomePessoas = achar(arquivos, "_pessoas_");

  const desc = nomeDesc ? lerJson(path.join(pasta, nomeDesc)) : null;
  const matches = nomeMatches ? lerJson(path.join(pasta, nomeMatches)) : null;
  const pessoas = nomePessoas ? lerJson(path.join(pasta, nomePessoas)) : null;

  const fotos = Array.isArray(desc) ? desc : [];
  const comRosto = fotos.filter((f) => (f.rostos?.length ?? 0) > 0).length;

  const atribuidas = new Set();
  for (const u of matches?.usuarios ?? []) (u.fotosIds ?? []).forEach((id) => atribuidas.add(id));

  const semDono = Math.max(0, comRosto - atribuidas.size);
  const clusters = pessoas?.clusters ?? [];

  // Invariantes da agregação
  assert.ok(comRosto <= fotos.length, `${evento.nome}: fotos com rosto > fotos indexadas`);
  assert.ok(atribuidas.size <= comRosto, `${evento.nome}: atribuídas > fotos com rosto`);
  assert.equal(semDono, comRosto - atribuidas.size, `${evento.nome}: semDono inconsistente`);

  comRostoTotal += comRosto;
  atribuidasTotal += atribuidas.size;

  linhas.push({
    evento: evento.nome,
    indexado: fotos.length > 0,
    comRosto,
    entregues: atribuidas.size,
    semDono,
    pessoasDistintas: clusters.length,
    usuariosComCadastro: matches?.usuarios?.length ?? 0,
  });
}

const pct = comRostoTotal > 0 ? Math.round((atribuidasTotal / comRostoTotal) * 100) : 0;
assert.ok(pct >= 0 && pct <= 100, "pctCobertura fora de 0–100");

const semSelfie = perfis.filter(
  (p) => !(p.descriptors?.length > 0) && !(p.descriptor?.length === 128)
).length;

console.table(linhas);
console.log(`\ncobertura: ${pct}%  (${atribuidasTotal}/${comRostoTotal} fotos com rosto entregues)`);
console.log(`perfis: ${perfis.length}  |  sem selfie: ${semSelfie}`);
console.log("\nok — invariantes conferidas");
