/**
 * Papéis de acesso além do admin.
 *
 *  - admin: e-mails em ADMIN_EMAILS (.env) — acesso total.
 *  - rh:    e-mails salvos em _papeis.json na pasta raiz do Drive — só a Área RH
 *           (fotos dos funcionários). O admin edita a lista pela própria Área RH.
 *
 * Só vale pra quem entra com Google (e-mail confirmado). Digitar um e-mail no
 * cadastro de rosto não dá acesso a nada disso.
 */
import { getAccessTokenFromEnv } from "@/auth";
import { lerArquivoOculto, salvarArquivoOculto } from "@/lib/drive";

const ROOT = process.env.DRIVE_ROOT_FOLDER_ID ?? "";
const ARQUIVO = "_papeis.json";
const TTL_MS = 60_000;

export interface Papeis { rh: string[]; }

let cache: { ts: number; papeis: Papeis } | null = null;

export const ADMIN_EMAILS = (process.env.ADMIN_EMAILS ?? "")
  .split(",").map((e) => e.trim().toLowerCase()).filter(Boolean);

export async function lerPapeis(forcar = false): Promise<Papeis> {
  if (!forcar && cache && Date.now() - cache.ts < TTL_MS) return cache.papeis;
  const vazio: Papeis = { rh: [] };
  const token = await getAccessTokenFromEnv();
  if (!token || !ROOT) return cache?.papeis ?? vazio;
  try {
    const p = await lerArquivoOculto<Papeis>(ROOT, ARQUIVO, token);
    const papeis = { rh: Array.isArray(p?.rh) ? p!.rh.map((e) => e.toLowerCase()) : [] };
    cache = { ts: Date.now(), papeis };
    return papeis;
  } catch {
    return cache?.papeis ?? vazio;
  }
}

export async function salvarPapeis(papeis: Papeis): Promise<void> {
  const token = await getAccessTokenFromEnv();
  if (!token || !ROOT) throw new Error("Sem acesso ao Drive");
  const limpo = { rh: [...new Set(papeis.rh.map((e) => e.trim().toLowerCase()).filter((e) => e.includes("@")))] };
  await salvarArquivoOculto(ROOT, ARQUIVO, limpo, token);
  cache = { ts: Date.now(), papeis: limpo };
}

export async function ehRH(email?: string | null): Promise<boolean> {
  if (!email) return false;
  const { rh } = await lerPapeis();
  return rh.includes(email.toLowerCase());
}
