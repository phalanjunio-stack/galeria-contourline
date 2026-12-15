/**
 * Túnel do Tempo: fotos da história da Contourline, ano a ano, tiradas das pastas
 * "EVENTOS 20xx" dentro de "03. Fotos" (Drive da empresa, compartilhado com a conta do site).
 * Escolha estável (sempre as mesmas fotos, espalhadas entre os eventos) e cache de 6h.
 */
import { getAccessTokenFromEnv } from "@/auth";
import { listarSubpastas } from "@/lib/drive";

const PASTA_FOTOS = process.env.TUNEL_PASTA_ID ?? "186bqlsH72uIIfsdNwsrr2Tkc-jau_p_c"; // "03. Fotos"
const FOTOS_POR_ANO = 20;
const FOTOS_POR_EVENTO = 7; // na galeria de capítulos
const DRIVE = "https://www.googleapis.com/drive/v3";

export interface FotoTunel { id: string; evento: string; w?: number; h?: number }
export interface CapituloEvento { evento: string; fotos: FotoTunel[] }
export interface AnoTunel { ano: number; eventos: string[]; fotos: FotoTunel[]; capitulos: CapituloEvento[]; historia?: string }

type Arq = { id: string; name: string; imageMediaMetadata?: { width?: number; height?: number; rotation?: number } };

async function imagens(pasta: string, token: string): Promise<Arq[]> {
  const out: Arq[] = [];
  let pagina: string | undefined;
  do {
    const p = new URLSearchParams({
      q: `'${pasta}' in parents and (mimeType = 'image/jpeg' or mimeType = 'image/png' or mimeType = 'image/webp') and trashed = false`,
      fields: "nextPageToken, files(id,name,imageMediaMetadata(width,height,rotation))",
      pageSize: "1000", orderBy: "name",
    });
    if (pagina) p.set("pageToken", pagina);
    const r = await fetch(`${DRIVE}/files?${p}`, { headers: { Authorization: `Bearer ${token}` } });
    if (!r.ok) break;
    const j = await r.json();
    out.push(...(j.files ?? []));
    pagina = j.nextPageToken;
  } while (pagina);
  return out;
}

/** Fotos da pasta; se não houver, procura até 2 níveis abaixo (eventos divididos em dias/pastas). */
async function imagensFundo(pasta: string, token: string, nivel = 0): Promise<Arq[]> {
  const fotos = await imagens(pasta, token);
  if (fotos.length || nivel >= 2) return fotos;
  for (const sub of (await listarSubpastas(pasta, token)).slice(0, 3)) {
    fotos.push(...await imagensFundo(sub.id, token, nivel + 1));
    if (fotos.length >= 30) break;
  }
  return fotos;
}

/** n itens espalhados uniformemente (estável: sempre os mesmos). */
function espalhar<T>(lista: T[], n: number): T[] {
  if (lista.length <= n) return lista;
  return Array.from({ length: n }, (_, i) => lista[Math.floor(((i + 0.5) * lista.length) / n)]);
}

const nomeEvento = (n: string) => n.replace(/\s+/g, " ").trim()
  .toLowerCase().replace(/(^|\s)\S/g, (c) => c.toUpperCase())
  .replace(/\b(De|Da|Do|Das|Dos|E)\b/g, (p) => p.toLowerCase());

function paraFoto(f: Arq, evento: string): FotoTunel {
  const m = f.imageMediaMetadata;
  const deitada = m?.rotation === 1 || m?.rotation === 3;
  const w = deitada ? m?.height : m?.width, h = deitada ? m?.width : m?.height;
  return { id: f.id, evento, ...(w && h ? { w, h } : {}) };
}

async function montar(): Promise<AnoTunel[]> {
  const token = await getAccessTokenFromEnv();
  if (!token) throw new Error("Sem acesso ao Drive");
  const anos = (await listarSubpastas(PASTA_FOTOS, token))
    .map((p) => ({ ...p, ano: Number(/^EVENTOS\s+(20\d\d)/i.exec(p.name)?.[1]) }))
    .filter((p) => p.ano)
    .sort((a, b) => a.ano - b.ano);

  return Promise.all(anos.map(async (a) => {
    // Eventos do ano (e uma subpasta a mais, para eventos divididos em dias)
    const grupos: { evento: string; fotos: Arq[] }[] = [];
    const soltas = await imagens(a.id, token);
    if (soltas.length) grupos.push({ evento: "Contourline", fotos: soltas });
    for (const ev of await listarSubpastas(a.id, token)) {
      const fotos = await imagensFundo(ev.id, token);
      const evento = /^selecionadas$/i.test(ev.name.trim()) ? "Destaques do ano" : nomeEvento(ev.name);
      const mesmo = grupos.find((g) => g.evento === evento);
      if (mesmo) mesmo.fotos.push(...fotos); else if (fotos.length) grupos.push({ evento, fotos });
    }
    // Destaques primeiro, depois os eventos com mais fotos (os mais marcantes)
    grupos.sort((x, y) => (y.evento === "Destaques do ano" ? 1 : 0) - (x.evento === "Destaques do ano" ? 1 : 0) || y.fotos.length - x.fotos.length);
    // Distribui as fotos do ano entre os eventos (rodízio), cada evento com fotos espalhadas
    const porEvento = grupos.map((g) => espalhar(g.fotos, FOTOS_POR_ANO).map((f) => ({ f, evento: g.evento })));
    const escolhidas: { f: Arq; evento: string }[] = [];
    for (let rodada = 0; escolhidas.length < FOTOS_POR_ANO && porEvento.some((l) => l.length > rodada); rodada++) {
      for (const l of porEvento) if (l[rodada] && escolhidas.length < FOTOS_POR_ANO) escolhidas.push(l[rodada]);
    }
    return {
      ano: a.ano,
      eventos: grupos.map((g) => g.evento),
      fotos: escolhidas.map(({ f, evento }) => paraFoto(f, evento)),
      capitulos: grupos.map((g) => ({ evento: g.evento, fotos: espalhar(g.fotos, FOTOS_POR_EVENTO).map((f) => paraFoto(f, g.evento)) })),
    };
  }));
}

const cache = globalThis as typeof globalThis & { tunelCache?: { ts: number; dados: Promise<AnoTunel[]> } };
const SEIS_HORAS = 6 * 60 * 60 * 1000;

export function lerTunel(): Promise<AnoTunel[]> {
  if (!cache.tunelCache || Date.now() - cache.tunelCache.ts > SEIS_HORAS) {
    const dados = montar().catch((e) => { cache.tunelCache = undefined; throw e; });
    cache.tunelCache = { ts: Date.now(), dados };
  }
  return cache.tunelCache.dados;
}
