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
import { ehRH } from "@/lib/papeis";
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

export interface SetorRH {
  id: string;          // id da subpasta no Drive
  nome: string;
  fotos: { id: string; nome: string }[];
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
        .map((f) => ({ id: f.id, nome: f.name.replace(/\.[^.]+$/, "") }))
        .sort((a, b) => ordenarNome(a.nome, b.nome)),
    };
  }));
  return setores.sort((a, b) => ordenarNome(a.nome, b.nome));
}

/** Atualiza os "dias" (= setores) do evento a partir das pastas do Drive. */
export function diasDosSetores(area: EventoItem, setores: SetorRH[]): EventoDia[] {
  return setores.map((s) => ({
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

export async function sincronizarArea(token: string): Promise<{ area: EventoItem; setores: SetorRH[] } | null> {
  const lista = await lerIndice(token);
  const area = acharArea(lista);
  if (!area) return null;
  const setores = await lerSetores(area, token);
  area.dias = diasDosSetores(area, setores);
  area.total_fotos = setores.reduce((s, x) => s + x.fotos.length, 0);
  area.capa_id = setores.find((s) => s.fotos.length)?.fotos[0]?.id ?? area.capa_id;
  area.auto_dias_por_data = false;
  await salvarIndice(lista, token);
  return { area, setores };
}
