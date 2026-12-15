/**
 * Textos da história de cada ano do Túnel do Tempo (opcionais).
 * O admin escreve em /admin/tunel; ficam em _tunel_historias.json na pasta raiz do Drive.
 */
import { getAccessTokenFromEnv } from "@/auth";
import { lerArquivoOculto, salvarArquivoOculto } from "@/lib/drive";

const ROOT = process.env.DRIVE_ROOT_FOLDER_ID ?? "";
const ARQUIVO = "_tunel_historias.json";
const TTL_MS = 60_000;
export const LIMITE_TEXTO = 1200;

export type Historias = Record<string, string>; // ano → texto

let cache: { ts: number; dados: Historias } | null = null;

export async function lerHistorias(forcar = false): Promise<Historias> {
  if (!forcar && cache && Date.now() - cache.ts < TTL_MS) return cache.dados;
  const token = await getAccessTokenFromEnv();
  if (!token || !ROOT) return cache?.dados ?? {};
  try {
    const bruto = (await lerArquivoOculto<Historias>(ROOT, ARQUIVO, token)) ?? {};
    const dados: Historias = {};
    for (const [ano, texto] of Object.entries(bruto)) {
      if (/^20\d\d$/.test(ano) && typeof texto === "string" && texto.trim()) dados[ano] = texto.trim().slice(0, LIMITE_TEXTO);
    }
    cache = { ts: Date.now(), dados };
    return dados;
  } catch {
    return cache?.dados ?? {};
  }
}

/** Grava (ou apaga, com texto vazio) a história de um ano. */
export async function salvarHistoria(ano: number, texto: string): Promise<Historias> {
  const token = await getAccessTokenFromEnv();
  if (!token || !ROOT) throw new Error("Sem acesso ao Drive");
  const dados = { ...(await lerHistorias(true)) };
  const limpo = texto.replace(/\r\n/g, "\n").trim().slice(0, LIMITE_TEXTO);
  if (limpo) dados[String(ano)] = limpo; else delete dados[String(ano)];
  await salvarArquivoOculto(ROOT, ARQUIVO, dados, token);
  cache = { ts: Date.now(), dados };
  return dados;
}
