// Envio de fotos pelo sistema (admin) direto para as pastas do evento no Drive.
//
// 1) prepararPastas: decide/cria a pasta de cada foto e atualiza o índice
//    (dias do evento) uma vez só, antes de começar o envio.
// 2) iniciarEnvio + enviarParte: upload "resumable" do Drive em partes de 8 MB,
//    passando pelo servidor (o endereço da sessão nunca vai para o navegador).
import { randomUUID } from "node:crypto";
import { criarPasta, listarImagens } from "@/lib/drive";
import { lerIndice, salvarIndice } from "@/lib/area-rh";
import type { EventoItem, EventoDia } from "@/app/api/eventos/route";

export const TAMANHO_PARTE = 8 * 1024 * 1024; // múltiplo de 256 KB (exigência do Drive)
export const MAX_ARQUIVO = 200 * 1024 * 1024;

export interface EventoEnvio {
  id: string; nome: string; data: string; data_fim?: string;
  auto: boolean;
  pastas: { folder_id: string; titulo: string; data?: string }[];
}

/** Eventos onde dá para enviar (tudo menos a área de funcionários, que tem o próprio envio). */
export async function eventosParaEnvio(token: string): Promise<EventoEnvio[]> {
  const lista = await lerIndice(token);
  return lista
    .filter((e) => e.folder_id && (e as { tipo?: string }).tipo !== "funcionarios")
    .sort((a, b) => (b.data ?? "").localeCompare(a.data ?? ""))
    .map((e) => ({
      id: e.id, nome: e.nome, data: e.data, data_fim: e.data_fim,
      auto: !!e.auto_dias_por_data,
      pastas: e.dias?.length && !e.auto_dias_por_data
        ? e.dias.map((d) => ({ folder_id: d.folder_id, titulo: d.titulo, data: d.data }))
        : [{ folder_id: e.folder_id, titulo: "Pasta principal do evento", data: e.data }],
    }));
}

const dataBR = (iso: string) => { const [y, m, d] = iso.slice(0, 10).split("-"); return `${d}/${m}/${y}`; };

function tituloDia(ev: EventoItem, data: string): string {
  const inicio = ev.data?.slice(0, 10);
  const fim = (ev.data_fim ?? ev.data)?.slice(0, 10);
  if (inicio && fim && data >= inicio && data <= fim) {
    const n = Math.round((Date.parse(data) - Date.parse(inicio)) / 86_400_000) + 1;
    return `Dia ${n} — ${dataBR(data).slice(0, 5)}`;
  }
  return dataBR(data);
}

/** Evento sem dias que vai passar a ter: a pasta principal vira um "dia" se já tem fotos, pra não sumirem. */
async function manterPrincipal(ev: EventoItem, token: string) {
  if (ev.dias?.length) return;
  ev.dias = [];
  if ((await listarImagens(ev.folder_id, token)).length) {
    ev.dias.push({ id: "principal", titulo: "Fotos", data: ev.data, folder_id: ev.folder_id, status: "disponivel" });
  }
}

export type Alvo =
  | { modo: "dia"; datas: string[] }          // uma pasta por dia (data YYYY-MM-DD de cada foto)
  | { modo: "pasta"; folderId: string }       // pasta que já existe no evento
  | { modo: "nova"; nome: string; data?: string };

export interface Preparo {
  /** data → pasta (modo dia) */
  porData?: Record<string, string>;
  /** pasta única (modos pasta/nova) */
  pasta?: string;
  /** todas as pastas do evento (para o reconhecimento de rosto) */
  todasPastas: string[];
  aviso?: string;
}

// Um preparo por vez: dois envios ao mesmo tempo não criam a mesma pasta duas vezes.
let fila: Promise<unknown> = Promise.resolve();

export function prepararPastas(eventoId: string, alvo: Alvo, token: string): Promise<Preparo> {
  const job = fila.then(() => preparar(eventoId, alvo, token));
  fila = job.catch(() => {});
  return job;
}

async function preparar(eventoId: string, alvo: Alvo, token: string): Promise<Preparo> {
  const lista = await lerIndice(token);
  const ev = lista.find((e) => e.id === eventoId);
  if (!ev || !ev.folder_id) throw new Error("Evento não encontrado");
  if ((ev as { tipo?: string }).tipo === "funcionarios") throw new Error("Fotos de funcionários são enviadas pela Área RH");

  let mudou = false;
  const res: Preparo = { todasPastas: [] };

  if (alvo.modo === "dia") {
    const datas = [...new Set(alvo.datas.filter((d) => /^\d{4}-\d{2}-\d{2}$/.test(d)))].sort();
    if (!datas.length) throw new Error("Nenhuma data nas fotos");
    res.porData = {};
    if (ev.auto_dias_por_data) {
      // O evento já separa por dia sozinho (pela data da foto): tudo na pasta principal.
      for (const d of datas) res.porData[d] = ev.folder_id;
      const ini = ev.data?.slice(0, 10), fim = (ev.data_fim ?? ev.data)?.slice(0, 10);
      const fora = datas.filter((d) => (ini && d < ini) || (fim && d > fim));
      if (fora.length) res.aviso = `Fotos de ${fora.map(dataBR).join(", ")} ficam fora do período do evento e não aparecem nos dias.`;
    } else {
      const semDias = !ev.dias?.length;
      const principalLivre = semDias && datas.length === 1 &&
        (datas[0] === ev.data?.slice(0, 10) || !(await listarImagens(ev.folder_id, token)).length);
      if (principalLivre) {
        res.porData[datas[0]] = ev.folder_id;
      } else {
        await manterPrincipal(ev, token);
        for (const d of datas) {
          const existente = ev.dias!.find((x) => x.data?.slice(0, 10) === d && x.id !== "principal");
          if (existente) { res.porData[d] = existente.folder_id; continue; }
          const titulo = tituloDia(ev, d);
          const pasta = await criarPasta(titulo, ev.folder_id, token);
          ev.dias!.push({ id: `dia-${d}`, titulo, data: d, folder_id: pasta.id, status: "disponivel" });
          res.porData[d] = pasta.id;
          mudou = true;
        }
        ev.dias!.sort((a, b) => (a.data ?? "").localeCompare(b.data ?? ""));
        mudou = true;
      }
    }
  } else if (alvo.modo === "pasta") {
    const validas = new Set([ev.folder_id, ...(ev.dias ?? []).map((d) => d.folder_id)]);
    if (!validas.has(alvo.folderId)) throw new Error("Essa pasta não é deste evento");
    res.pasta = alvo.folderId;
  } else {
    if (ev.auto_dias_por_data) throw new Error("Este evento separa as fotos por dia sozinho. Use \"Separar por dia\".");
    const nome = alvo.nome.trim().slice(0, 80);
    if (nome.length < 2) throw new Error("Dê um nome para a pasta");
    await manterPrincipal(ev, token);
    const pasta = await criarPasta(nome, ev.folder_id, token);
    const dia: EventoDia = {
      id: `pasta-${pasta.id}`, titulo: nome,
      data: /^\d{4}-\d{2}-\d{2}$/.test(alvo.data ?? "") ? alvo.data! : ev.data,
      folder_id: pasta.id, status: "disponivel",
    };
    ev.dias!.push(dia);
    res.pasta = pasta.id;
    mudou = true;
  }

  if (mudou) await salvarIndice(lista, token);
  res.todasPastas = [...new Set([ev.folder_id, ...(ev.dias ?? []).map((d) => d.folder_id)])];
  return res;
}

/* ── Upload em partes ─────────────────────────────────────────────── */

const sessoes = new Map<string, { uri: string; total: number; ts: number }>();

function limparSessoes() {
  const limite = Date.now() - 24 * 3600_000;
  for (const [k, v] of sessoes) if (v.ts < limite) sessoes.delete(k);
}

export async function iniciarEnvio(
  folderId: string, nome: string, mime: string, total: number, token: string,
): Promise<string> {
  limparSessoes();
  const r = await fetch(
    "https://www.googleapis.com/upload/drive/v3/files?uploadType=resumable&supportsAllDrives=true&fields=id,name",
    {
      method: "POST",
      headers: {
        Authorization: `Bearer ${token}`,
        "Content-Type": "application/json; charset=UTF-8",
        "X-Upload-Content-Type": mime,
        "X-Upload-Content-Length": String(total),
      },
      body: JSON.stringify({ name: nome, parents: [folderId] }),
    },
  );
  const uri = r.headers.get("location");
  if (!r.ok || !uri) throw new Error(`Drive recusou o envio (${r.status})`);
  const id = randomUUID();
  sessoes.set(id, { uri, total, ts: Date.now() });
  return id;
}

/** Envia uma parte. Retorna { fim: true, id } quando o arquivo terminou. */
export async function enviarParte(
  uploadId: string, inicio: number, parte: ArrayBuffer, token: string,
): Promise<{ fim: boolean; id?: string; proximo?: number }> {
  const s = sessoes.get(uploadId);
  if (!s) throw new Error("Envio expirado — tente de novo");
  const fimByte = inicio + parte.byteLength - 1;
  const r = await fetch(s.uri, {
    method: "PUT",
    headers: {
      Authorization: `Bearer ${token}`,
      "Content-Length": String(parte.byteLength),
      "Content-Range": `bytes ${inicio}-${fimByte}/${s.total}`,
    },
    body: parte,
  });
  if (r.status === 308) {
    const range = r.headers.get("range"); // "bytes=0-8388607"
    const proximo = range ? Number(range.split("-")[1]) + 1 : 0;
    return { fim: false, proximo };
  }
  if (r.ok) {
    sessoes.delete(uploadId);
    const j = (await r.json()) as { id: string };
    return { fim: true, id: j.id };
  }
  throw new Error(`Drive: ${r.status} ${(await r.text()).slice(0, 160)}`);
}
