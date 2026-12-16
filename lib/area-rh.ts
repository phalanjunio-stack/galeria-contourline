/**
 * Área RH — fotos dos funcionários.
 *
 * Por baixo é um evento OCULTO (com senha) do tipo "funcionarios":
 *   pasta "Fotos Funcionários" no Drive
 *     ├── Comercial/      ← cada subpasta é um setor
 *     │     ├── Ana Souza.jpg
 *     │     └── Bruno Lima.jpg
 *     └── Financeiro/ ...
 *
 * Os setores viram os "dias" do evento (ordem alfabética), então a página
 * pública, a busca por rosto e a indexação funcionam como num evento normal.
 */
import { auth, getAccessTokenFromEnv } from "@/auth";
import { lerArquivoOculto, salvarArquivoOculto, listarSubpastas, listarImagens } from "@/lib/drive";
import { salvarEventosLocal } from "@/lib/eventos-cache";
import { ehRH, ehLeitorFuncionarios } from "@/lib/papeis";
import { lerEventosLocal } from "@/lib/eventos-cache";
import type { EventoItem, EventoDia } from "@/app/api/eventos/route";

const ROOT = process.env.DRIVE_ROOT_FOLDER_ID ?? "";

export type AcessoRH = { email: string; nome: string; isAdmin: boolean };

/** Admin ou alguém da equipe do RH (logado com Google). Null = sem acesso. */
export async function acessoRH(): Promise<AcessoRH | null> {
  const session = await auth();
  const email = session?.user?.email ?? "";
  if (!email) return null;
  const isAdmin = !!session?.user?.isAdmin;
  if (!isAdmin && !(await ehRH(email))) return null;
  return { email, nome: session?.user?.name ?? email, isAdmin };
}

export async function tokenServidor(): Promise<string> {
  const t = await getAccessTokenFromEnv();
  if (!t) throw new Error("Sem acesso ao Drive (token do servidor)");
  return t;
}

/** Lê o índice de eventos DIRETO do Drive (sem cair no cache local, pra não
 *  sobrescrever o Drive com uma cópia velha ao salvar). */
export async function lerIndice(token: string): Promise<EventoItem[]> {
  const lista = await lerArquivoOculto<EventoItem[]>(ROOT, "_index.json", token);
  if (!Array.isArray(lista)) throw new Error("Não consegui ler a lista de eventos no Drive");
  return lista;
}

export async function salvarIndice(lista: EventoItem[], token: string) {
  await salvarArquivoOculto(ROOT, "_index.json", lista, token);
  salvarEventosLocal(lista);
}

export function acharArea(lista: EventoItem[]): EventoItem | undefined {
  return lista.find((e) => e.tipo === "funcionarios");
}

export function ordenarNome(a: string, b: string) {
  return a.localeCompare(b, "pt-BR", { numeric: true, sensitivity: "base" });
}

/** Nome do arquivo a partir do nome do funcionário: sem "_" (o site esconde
 *  arquivos com "_"), sem barras, mantendo a extensão. */
export function nomeArquivo(nome: string, ext: string) {
  const base = nome.replace(/[_/\\]+/g, " ").replace(/\s+/g, " ").trim() || "Sem nome";
  return `${base}.${ext.replace(/^\./, "").toLowerCase() || "jpg"}`;
}

export type Etapa = "tirada" | "pronto";
export interface FotoRH { id: string; nome: string; aniversario?: string; etapa?: Etapa }

/** "ALINE-SARAIVA" / "aline_saraiva" → "Aline Saraiva" (só na tela; o arquivo não muda). */
export function nomeBonito(base: string): string {
  const limpo = base.replace(/[_-]+/g, " ").replace(/\s+/g, " ").trim();
  const temMinuscula = /[a-zà-ú]/.test(limpo);
  const temMaiuscula = /[A-ZÀ-Ú]/.test(limpo);
  if (temMinuscula && temMaiuscula && limpo === base.trim()) return limpo; // já está bonito
  const ligacoes = new Set(["de", "da", "do", "das", "dos", "e"]);
  return limpo.toLowerCase().split(" ").map((p, i) =>
    i > 0 && ligacoes.has(p) ? p : p.charAt(0).toUpperCase() + p.slice(1)).join(" ");
}

function paraFotoRH(f: { id: string; name: string; appProperties?: Record<string, string> }): FotoRH {
  const ap = f.appProperties ?? {};
  return {
    id: f.id,
    nome: nomeBonito(f.name.replace(/\.[^.]+$/, "")),
    ...(ap.aniversario ? { aniversario: ap.aniversario } : {}),
    ...(ap.etapa === "tirada" || ap.etapa === "pronto" ? { etapa: ap.etapa } : {}),
  };
}

/** Fotos soltas na pasta da área (fora de setor) = coluna "A organizar". */
export async function lerOrganizar(area: EventoItem, token: string): Promise<FotoRH[]> {
  const imgs = await listarImagens(area.folder_id, token);
  return imgs.map(paraFotoRH).sort((a, b) => ordenarNome(a.nome, b.nome));
}

/* Quadro do RH: pessoas que ainda não têm foto + anotações (post-its) */
export interface PessoaPendente { id: string; nome: string; setorId?: string; aniversario?: string; criado_em: string }
export interface NotaRH { id: string; texto: string; cor: string; autor: string; criado_em: string }
/** ordem = ids das colunas do quadro "Setores" na ordem escolhida pelo RH */
export interface QuadroRH { pendentes: PessoaPendente[]; notas: NotaRH[]; ordem?: string[] }
const ARQ_QUADRO = "_rh_quadro.json";

export async function lerQuadro(area: EventoItem, token: string): Promise<QuadroRH> {
  const q = await lerArquivoOculto<QuadroRH>(area.folder_id, ARQ_QUADRO, token).catch(() => null);
  return {
    pendentes: Array.isArray(q?.pendentes) ? q!.pendentes : [],
    notas: Array.isArray(q?.notas) ? q!.notas : [],
    ordem: Array.isArray(q?.ordem) ? q!.ordem.filter((x): x is string => typeof x === "string") : [],
  };
}

export async function salvarQuadro(area: EventoItem, q: QuadroRH, token: string) {
  await salvarArquivoOculto(area.folder_id, ARQ_QUADRO, q, token);
}

export interface SetorRH {
  id: string;          // id da subpasta no Drive
  nome: string;
  /** aniversario = "MM-DD" (sem ano); etapa = andamento no RH. Os dois ficam na própria foto no Drive. */
  fotos: FotoRH[];
}

/** Lê setores + fotos do Drive, em ordem alfabética. */
export async function lerSetores(area: EventoItem, token: string): Promise<SetorRH[]> {
  const pastas = await listarSubpastas(area.folder_id, token);
  const setores = await Promise.all(pastas.map(async (p) => {
    const imgs = await listarImagens(p.id, token);
    return {
      id: p.id,
      nome: p.name,
      fotos: imgs
        .map(paraFotoRH)
        .sort((a, b) => ordenarNome(a.nome, b.nome)),
    };
  }));
  return setores.sort((a, b) => ordenarNome(a.nome, b.nome));
}

/** Atualiza os "dias" (= setores) do evento a partir das pastas do Drive. */
/** Pastas só do RH (ex.: "Ex- Funcionarios"): aparecem no quadro do RH, mas não
 *  na página /funcionarios nem na galeria/busca por rosto. */
export function ehSetorInterno(nome: string): boolean {
  return /^\s*ex[\s-]/i.test(nome);
}

export function diasDosSetores(area: EventoItem, setores: SetorRH[]): EventoDia[] {
  return setores.filter((s) => !ehSetorInterno(s.nome)).map((s) => ({
    id: `setor-${s.id}`,
    titulo: s.nome,
    data: area.data,
    folder_id: s.id,
    total_fotos: s.fotos.length,
    capa_id: s.fotos[0]?.id,
    capa_position: "center 25%",
    status: "disponivel" as const,
  }));
}

/* Cache curto dos setores (só leitura, ex.: página /funcionarios). Toda
 * sincronização (feita depois de cada alteração do RH) já o renova. */
const TTL_SETORES = 30_000;
let cacheSetores: { ts: number; folderId: string; setores: SetorRH[] } | null = null;

export async function lerSetoresCache(area: EventoItem, token: string): Promise<SetorRH[]> {
  if (cacheSetores && cacheSetores.folderId === area.folder_id && Date.now() - cacheSetores.ts < TTL_SETORES) {
    return cacheSetores.setores;
  }
  const setores = await lerSetores(area, token);
  cacheSetores = { ts: Date.now(), folderId: area.folder_id, setores };
  return setores;
}

export async function sincronizarArea(token: string): Promise<{ area: EventoItem; setores: SetorRH[] } | null> {
  const lista = await lerIndice(token);
  const area = acharArea(lista);
  if (!area) return null;
  const setores = await lerSetores(area, token);
  cacheSetores = { ts: Date.now(), folderId: area.folder_id, setores };
  const antes = JSON.stringify([area.dias, area.total_fotos, area.capa_id, area.auto_dias_por_data]);
  area.dias = diasDosSetores(area, setores);
  area.total_fotos = setores.reduce((s, x) => s + x.fotos.length, 0);
  area.capa_id = setores.find((s) => s.fotos.length)?.fotos[0]?.id ?? area.capa_id;
  area.auto_dias_por_data = false;
  // Só regrava o índice no Drive quando algo mudou (antes regravava a cada abertura do RH).
  if (JSON.stringify([area.dias, area.total_fotos, area.capa_id, area.auto_dias_por_data]) !== antes) {
    await salvarIndice(lista, token);
  }
  return { area, setores };
}

/* ── Quem pode VER as fotos (página /funcionarios) ─────────────────── */

export type VerArea =
  | { ok: true; email: string; nome: string; isAdmin: boolean }
  | { ok: false; motivo: "login" | "negado"; email?: string };

/** Admin, equipe do RH ou e-mail liberado pelo admin — sempre com login Google. */
export async function podeVerArea(): Promise<VerArea> {
  const session = await auth();
  const email = session?.user?.email ?? "";
  if (!email) return { ok: false, motivo: "login" };
  const isAdmin = !!session?.user?.isAdmin;
  if (!isAdmin && !(await ehLeitorFuncionarios(email))) return { ok: false, motivo: "negado", email };
  return { ok: true, email, nome: session?.user?.name ?? email, isAdmin };
}

let cachePastas: { ts: number; eventoId: string; pastas: Set<string> } | null = null;

/** Id do evento da área e todas as pastas dela (raiz + setores). Cache de 60s. */
export async function pastasDaArea(): Promise<{ eventoId: string; pastas: Set<string> } | null> {
  if (cachePastas && Date.now() - cachePastas.ts < 60_000) return cachePastas;
  let lista: EventoItem[] = [];
  try {
    const token = await getAccessTokenFromEnv();
    if (token) lista = await lerIndice(token);
  } catch { /* cai pro cache local */ }
  if (!lista.length) lista = lerEventosLocal();
  const area = acharArea(lista);
  if (!area) return null;
  const pastas = new Set<string>([area.folder_id, ...(area.dias ?? []).map((d) => d.folder_id)].filter(Boolean) as string[]);
  // Inclui também as subpastas que não viram "dia" (ex.: ex-funcionários) — a trava de acesso cobre todas
  try {
    const token = await getAccessTokenFromEnv();
    if (token) for (const p of await listarSubpastas(area.folder_id, token)) pastas.add(p.id);
  } catch { /* fica com as conhecidas */ }
  cachePastas = { ts: Date.now(), eventoId: area.id, pastas };
  return cachePastas;
}

/**
 * Para rotas públicas (/api/fotos, /api/descritores): se o pedido é de uma
 * pasta/evento da área de funcionários e a pessoa não está liberada, devolve
 * a resposta de bloqueio. Null = pode seguir.
 */
export async function bloqueioAreaFuncionarios(alvo: { folderId?: string | null; eventoId?: string | null }) {
  const area = await pastasDaArea();
  if (!area) return null;
  const daArea = (alvo.folderId && area.pastas.has(alvo.folderId)) || (alvo.eventoId && alvo.eventoId === area.eventoId);
  if (!daArea) return null;
  const v = await podeVerArea();
  if (v.ok) return null;
  const { NextResponse } = await import("next/server");
  return NextResponse.json({ error: "Área restrita", motivo: v.motivo }, { status: v.motivo === "login" ? 401 : 403 });
}
