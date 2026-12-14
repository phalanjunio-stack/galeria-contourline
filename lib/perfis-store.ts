/**
 * Onde ficam os usuários (perfis): um lugar só para o site inteiro ler e gravar.
 *
 *  - Com DATABASE_URL: a fonte da verdade é o PostgreSQL (tabelas `usuarios`
 *    e `usuario_rostos`). Depois de cada gravação, uma cópia completa vai para
 *    data/perfis.json e para _perfis.json no Drive — serve de backup e mantém
 *    funcionando quem ainda lê o arquivo (servidor de rostos).
 *  - Sem DATABASE_URL: funciona como antes (data/perfis.json + Drive).
 */
import fs from "fs";
import path from "path";
import { dbAtivo, query, transacao } from "@/lib/db";
import { getAccessTokenFromEnv } from "@/auth";
import { lerArquivoOculto, salvarArquivoOculto } from "@/lib/drive";

export interface PerfilUsuario {
  email: string;
  nome: string;
  foto: string;              // foto Google (URL)
  foto_perfil?: string;      // foto de perfil customizada (base64)
  foto_rastreio?: string;    // thumb da foto usada para rastreio (base64 pequena)
  descriptor?: number[];     // legado — 1 vetor facial 128-D
  descriptors?: number[][];  // múltiplas selfies (até 5)
  foto_rastreios?: string[]; // thumbs de cada selfie cadastrada
  notificar_site: boolean;
  /** Quem criou/usa o perfil: "google" (e-mail verificado) ou "simples" (e-mail/celular digitado). */
  origem?: "google" | "simples";
  /** Perfil simples já preso a um aparelho (ver lib/posse.ts). */
  dono_aparelho?: boolean;
  favoritos?: string[];
  ultimo_login?: string;
  criado_em: string;
  atualizado_em: string;
  [extra: string]: unknown;
}

const PERFIS_PATH = path.join(process.cwd(), "data", "perfis.json");
const ROOT = process.env.DRIVE_ROOT_FOLDER_ID ?? "";
const CAMPOS = new Set([
  "email", "nome", "foto", "foto_perfil", "foto_rastreio", "descriptor", "descriptors", "foto_rastreios",
  "notificar_site", "origem", "dono_aparelho", "favoritos", "ultimo_login", "criado_em", "atualizado_em",
]);

/* ── Arquivo JSON (modo antigo e backup) ─────────────────────────── */

function lerArquivoLocal(): PerfilUsuario[] {
  try {
    if (fs.existsSync(PERFIS_PATH)) {
      const data = JSON.parse(fs.readFileSync(PERFIS_PATH, "utf-8"));
      if (Array.isArray(data)) return data;
    }
  } catch { /* arquivo ausente ou corrompido */ }
  return [];
}

function gravarArquivoLocal(perfis: PerfilUsuario[]) {
  try {
    fs.mkdirSync(path.dirname(PERFIS_PATH), { recursive: true });
    fs.writeFileSync(PERFIS_PATH, JSON.stringify(perfis, null, 2), "utf-8");
  } catch { /* disco somente leitura etc. */ }
}

async function lerDoDrive(pasta = ROOT): Promise<PerfilUsuario[]> {
  const token = await getAccessTokenFromEnv();
  if (!token || !pasta) return [];
  try {
    const data = await lerArquivoOculto<PerfilUsuario[]>(pasta, "_perfis.json", token);
    return Array.isArray(data) ? data : [];
  } catch { return []; }
}

async function gravarNoDrive(perfis: PerfilUsuario[]) {
  const token = await getAccessTokenFromEnv();
  if (token && ROOT) await salvarArquivoOculto(ROOT, "_perfis.json", perfis, token).catch(() => {});
}

/* ── Conversão perfil <-> linhas do banco ────────────────────────── */

function normalizarDescriptors(p: Partial<PerfilUsuario>): number[][] {
  if (Array.isArray(p.descriptors) && p.descriptors.length > 0) {
    return p.descriptors.filter((d) => Array.isArray(d) && d.length === 128);
  }
  if (Array.isArray(p.descriptor) && p.descriptor.length === 128) return [p.descriptor];
  return [];
}

interface LinhaUsuario {
  email: string; nome: string; foto: string; foto_perfil: string | null; foto_rastreio: string | null;
  origem: string; dono_aparelho: boolean; notificar_site: boolean; favoritos: string[];
  extra: Record<string, unknown>; ultimo_login: Date | null; criado_em: Date; atualizado_em: Date;
  rostos: { d: number[]; f: string | null }[];
}

function deLinha(l: LinhaUsuario): PerfilUsuario {
  const descs = l.rostos.map((r) => r.d.map(Number));
  const thumbs = l.rostos.map((r) => r.f).filter((f): f is string => !!f);
  return {
    ...l.extra,
    email: l.email,
    nome: l.nome,
    foto: l.foto,
    foto_perfil: l.foto_perfil ?? undefined,
    foto_rastreio: l.foto_rastreio ?? thumbs[0] ?? undefined,
    descriptor: descs[0],
    descriptors: descs.length ? descs : undefined,
    foto_rastreios: thumbs.length ? thumbs : undefined,
    notificar_site: l.notificar_site,
    origem: l.origem === "google" ? "google" : "simples",
    dono_aparelho: l.dono_aparelho,
    favoritos: l.favoritos ?? [],
    ultimo_login: l.ultimo_login?.toISOString(),
    criado_em: l.criado_em.toISOString(),
    atualizado_em: l.atualizado_em.toISOString(),
  };
}

const SELECT = `
  SELECT u.*, COALESCE(
    json_agg(json_build_object('d', r.descriptor, 'f', r.foto_rastreio) ORDER BY r.ordem)
      FILTER (WHERE r.id IS NOT NULL), '[]') AS rostos
  FROM usuarios u LEFT JOIN usuario_rostos r ON r.email = u.email`;

function dataOuAgora(v: unknown): string {
  const d = typeof v === "string" ? new Date(v) : null;
  return d && !isNaN(d.getTime()) ? d.toISOString() : new Date().toISOString();
}

/* ── API pública ─────────────────────────────────────────────────── */

let importacaoInicial: Promise<void> | null = null;

/** Na primeira leitura com banco vazio, traz os usuários do arquivo/Drive. */
async function importarSeVazio() {
  if (!importacaoInicial) {
    importacaoInicial = (async () => {
      const [{ n }] = await query<{ n: string }>("SELECT count(*)::text AS n FROM usuarios");
      if (Number(n) > 0) return;
      const local = lerArquivoLocal();
      const fonte = local.length ? local : await lerDoDrive();
      if (fonte.length) await mesclarPerfis(fonte);
    })().catch((e) => { importacaoInicial = null; throw e; });
  }
  return importacaoInicial;
}

export async function lerPerfis(): Promise<PerfilUsuario[]> {
  if (!dbAtivo()) {
    const local = lerArquivoLocal();
    return local.length ? local : lerDoDrive();
  }
  await importarSeVazio();
  const linhas = await query<LinhaUsuario>(`${SELECT} GROUP BY u.email ORDER BY u.criado_em`);
  return linhas.map(deLinha);
}

export async function lerPerfil(email: string): Promise<PerfilUsuario | null> {
  if (!dbAtivo()) return (await lerPerfis()).find((p) => p.email === email) ?? null;
  await importarSeVazio();
  const [l] = await query<LinhaUsuario>(`${SELECT} WHERE u.email = $1 GROUP BY u.email`, [email]);
  return l ? deLinha(l) : null;
}

/** Grava (insere ou atualiza) os perfis informados. Não apaga os outros. */
export async function salvarPerfis(perfis: PerfilUsuario[]): Promise<void> {
  if (!perfis.length) return;
  if (!dbAtivo()) {
    const todos = await lerPerfis();
    const porEmail = new Map(todos.map((p) => [p.email, p]));
    for (const p of perfis) porEmail.set(p.email, p);
    const lista = [...porEmail.values()];
    gravarArquivoLocal(lista);
    await gravarNoDrive(lista);
    return;
  }
  await transacao(async (c) => {
    for (const p of perfis) {
      const extra: Record<string, unknown> = {};
      for (const [k, v] of Object.entries(p)) if (!CAMPOS.has(k) && v !== undefined) extra[k] = v;
      await c.query(
        `INSERT INTO usuarios (email, nome, foto, foto_perfil, foto_rastreio, origem, dono_aparelho,
           notificar_site, favoritos, extra, ultimo_login, criado_em, atualizado_em)
         VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13)
         ON CONFLICT (email) DO UPDATE SET
           nome = EXCLUDED.nome, foto = EXCLUDED.foto, foto_perfil = EXCLUDED.foto_perfil,
           foto_rastreio = EXCLUDED.foto_rastreio, origem = EXCLUDED.origem,
           dono_aparelho = EXCLUDED.dono_aparelho, notificar_site = EXCLUDED.notificar_site,
           favoritos = EXCLUDED.favoritos, extra = EXCLUDED.extra,
           ultimo_login = COALESCE(EXCLUDED.ultimo_login, usuarios.ultimo_login),
           atualizado_em = EXCLUDED.atualizado_em`,
        [
          p.email, p.nome ?? "", p.foto ?? "", p.foto_perfil ?? null, p.foto_rastreio ?? null,
          p.origem === "google" ? "google" : "simples", !!p.dono_aparelho, p.notificar_site !== false,
          Array.isArray(p.favoritos) ? p.favoritos.filter((x) => typeof x === "string") : [],
          JSON.stringify(extra), p.ultimo_login ?? null, dataOuAgora(p.criado_em), dataOuAgora(p.atualizado_em),
        ],
      );
      await c.query("DELETE FROM usuario_rostos WHERE email = $1", [p.email]);
      const descs = normalizarDescriptors(p).slice(0, 5);
      const thumbs = Array.isArray(p.foto_rastreios) ? p.foto_rastreios : (p.foto_rastreio ? [p.foto_rastreio] : []);
      for (let i = 0; i < descs.length; i++) {
        await c.query(
          "INSERT INTO usuario_rostos (email, ordem, descriptor, foto_rastreio) VALUES ($1,$2,$3,$4)",
          [p.email, i, descs[i], thumbs[i] ?? null],
        );
      }
    }
  });
  agendarBackup();
}

export async function salvarPerfil(p: PerfilUsuario) {
  return salvarPerfis([p]);
}

export async function removerPerfil(email: string): Promise<void> {
  if (!dbAtivo()) {
    const lista = (await lerPerfis()).filter((p) => p.email !== email);
    gravarArquivoLocal(lista);
    await gravarNoDrive(lista);
    return;
  }
  await query("DELETE FROM usuarios WHERE email = $1", [email]);
  agendarBackup();
}

/**
 * Junta perfis de uma fonte antiga (arquivo/Drive) com os do banco sem perder nada:
 * quem não existe entra; quem existe ganha os rostos e favoritos que faltavam.
 */
export async function mesclarPerfis(fonte: PerfilUsuario[]): Promise<{ novos: number; atualizados: number }> {
  const atuais = new Map((dbAtivo() ? await query<LinhaUsuario>(`${SELECT} GROUP BY u.email`) : []).map((l) => [l.email, deLinha(l)]));
  let novos = 0, atualizados = 0;
  const gravar: PerfilUsuario[] = [];
  for (const p of fonte) {
    if (!p?.email) continue;
    const email = String(p.email).trim().toLowerCase();
    const atual = atuais.get(email);
    if (!atual) { gravar.push({ ...p, email }); novos++; continue; }
    const descs = normalizarDescriptors(atual);
    for (const d of normalizarDescriptors(p)) {
      const repetido = descs.some((x) => Math.hypot(...x.map((v, i) => v - d[i])) < 0.05);
      if (!repetido) descs.push(d);
    }
    const favs = [...new Set([...(atual.favoritos ?? []), ...((p.favoritos as string[]) ?? [])])];
    gravar.push({
      ...p, ...atual,
      nome: atual.nome || p.nome,
      descriptors: descs.slice(0, 5),
      foto_rastreios: atual.foto_rastreios ?? p.foto_rastreios,
      favoritos: favs,
      criado_em: [atual.criado_em, p.criado_em].filter(Boolean).sort()[0] ?? atual.criado_em,
    });
    atualizados++;
  }
  await salvarPerfis(gravar);
  return { novos, atualizados };
}

/** Lê _perfis.json de uma pasta do Drive (ex.: a pasta antiga) e junta no banco. */
export async function importarDaPasta(pastaId: string) {
  const fonte = await lerDoDrive(pastaId);
  if (!fonte.length) throw new Error("Não encontrei _perfis.json nessa pasta (ou ela não está compartilhada com a conta do site).");
  return { lidos: fonte.length, ...(await mesclarPerfis(fonte)) };
}

/** Login com Google: cria/atualiza o usuário e marca o último acesso. */
export async function registrarLoginGoogle(email: string, nome?: string | null, foto?: string | null) {
  const e = email.trim().toLowerCase();
  const atual = await lerPerfil(e);
  const agora = new Date().toISOString();
  await salvarPerfil({
    ...(atual ?? { notificar_site: true, criado_em: agora }),
    email: e,
    nome: atual?.nome || nome || "",
    foto: foto || atual?.foto || "",
    origem: "google",
    dono_aparelho: atual?.dono_aparelho ?? false,
    ultimo_login: agora,
    atualizado_em: atual?.atualizado_em ?? agora,
  } as PerfilUsuario);
}

/* Backup: cópia completa em data/perfis.json e no Drive, no máximo a cada 5s */
const globalBackup = globalThis as typeof globalThis & { galeriaBackupTimer?: ReturnType<typeof setTimeout> };
function agendarBackup() {
  if (globalBackup.galeriaBackupTimer) return;
  globalBackup.galeriaBackupTimer = setTimeout(async () => {
    globalBackup.galeriaBackupTimer = undefined;
    try {
      const todos = await lerPerfis();
      gravarArquivoLocal(todos);
      await gravarNoDrive(todos);
    } catch (e) { console.error("[perfis] backup falhou:", e); }
  }, 5000);
}
