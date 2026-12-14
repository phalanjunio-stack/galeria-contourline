/**
 * Posse de perfil — quem pode ver/alterar os dados de um e-mail/celular.
 *
 * O login "simples" (e-mail ou celular digitado, sem código) não prova nada,
 * então um perfil simples fica preso ao APARELHO que o criou: o servidor grava
 * nesse aparelho um cookie httpOnly assinado (HMAC com AUTH_SECRET) listando os
 * identificadores que ele possui. Outro aparelho com o mesmo e-mail é recusado.
 *
 * Regras (ver verificarAcesso):
 *   - admin                         → acessa qualquer perfil
 *   - sessão Google                 → acessa só o próprio e-mail (verificado pelo Google)
 *   - perfil criado pelo Google     → ninguém mexe pelo login simples
 *   - perfil simples com dono       → só o aparelho com o cookie
 *   - perfil simples antigo sem dono (criado antes desta regra) → o primeiro
 *     aparelho que usar fica como dono (migração)
 *   - identificador sem perfil      → livre; quem criar vira dono
 */
import crypto from "crypto";
import fs from "fs";
import path from "path";
import type { NextRequest, NextResponse } from "next/server";
import type { Session } from "next-auth";

export const COOKIE_POSSE = "galeria_posse";
const MAX_IDS = 8;
const UM_ANO = 60 * 60 * 24 * 365;

function segredo(): string {
  const s = process.env.AUTH_SECRET ?? process.env.NEXTAUTH_SECRET;
  if (!s) throw new Error("AUTH_SECRET não configurado");
  return s;
}

function assinar(dados: string): string {
  return crypto.createHmac("sha256", segredo()).update(dados).digest("base64url");
}

function iguais(a: string, b: string): boolean {
  const ba = Buffer.from(a), bb = Buffer.from(b);
  return ba.length === bb.length && crypto.timingSafeEqual(ba, bb);
}

export function normalizarId(id: string): string {
  return id.trim().toLowerCase();
}

/** Identificadores que este aparelho possui (cookie válido), ou []. */
export function idsDoAparelho(req: NextRequest): string[] {
  const valor = req.cookies.get(COOKIE_POSSE)?.value;
  if (!valor) return [];
  const [dados, sig] = valor.split(".");
  if (!dados || !sig || !iguais(assinar(dados), sig)) return [];
  try {
    const ids = JSON.parse(Buffer.from(dados, "base64url").toString("utf-8"));
    return Array.isArray(ids) ? ids.filter((x): x is string => typeof x === "string") : [];
  } catch {
    return [];
  }
}

/** Grava no aparelho a posse de `id` (mantém os que ele já tinha). */
export function concederPosse(req: NextRequest, res: NextResponse, id: string) {
  const atuais = idsDoAparelho(req);
  const alvo = normalizarId(id);
  if (atuais.includes(alvo)) return;
  const ids = [alvo, ...atuais].slice(0, MAX_IDS);
  const dados = Buffer.from(JSON.stringify(ids)).toString("base64url");
  res.cookies.set(COOKIE_POSSE, `${dados}.${assinar(dados)}`, {
    httpOnly: true,
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production",
    path: "/",
    maxAge: UM_ANO,
  });
}

/* ── Link assinado (e-mail "encontramos suas fotos") ──────────────── */

/** Assina um token de link; quem abre um link válido prova que recebeu o e-mail. */
export function assinarToken(payload: string): string {
  return `${payload}.${assinar("link:" + payload)}`;
}

/** Devolve o payload se a assinatura bate, ou null. */
export function verificarToken(token: string): string | null {
  const i = token.lastIndexOf(".");
  if (i <= 0) return null;
  const payload = token.slice(0, i), sig = token.slice(i + 1);
  return iguais(assinar("link:" + payload), sig) ? payload : null;
}

/* ── Decisão de acesso ────────────────────────────────────────────── */

/** Campos do perfil que importam para a posse. */
export interface PerfilPosse {
  email: string;
  foto?: string;
  origem?: "google" | "simples";
  /** true quando um aparelho já assumiu este perfil simples. */
  dono_aparelho?: boolean;
}

/** Perfil criado/usado pelo login Google (campo novo, ou foto do Google nos antigos). */
export function ehPerfilGoogle(p?: PerfilPosse | null): boolean {
  if (!p) return false;
  if (p.origem) return p.origem === "google";
  return typeof p.foto === "string" && p.foto.includes("googleusercontent.com");
}

export type Acesso =
  | { ok: true; motivo: "admin" | "google" | "aparelho" | "novo" | "migracao" }
  | { ok: false; motivo: "google" | "outro_aparelho" };

/**
 * Pode quem fez `req` acessar os dados de `id`?
 * `perfil` é o registro atual desse id (ou undefined se não existe).
 */
export function verificarAcesso(
  req: NextRequest,
  session: Session | null,
  id: string,
  perfil?: PerfilPosse | null,
): Acesso {
  const alvo = normalizarId(id);
  if (session?.user?.isAdmin) return { ok: true, motivo: "admin" };
  if (session?.user?.email && normalizarId(session.user.email) === alvo) return { ok: true, motivo: "google" };

  if (!perfil) return { ok: true, motivo: "novo" };
  if (ehPerfilGoogle(perfil)) return { ok: false, motivo: "google" };
  if (idsDoAparelho(req).includes(alvo)) return { ok: true, motivo: "aparelho" };
  if (!perfil.dono_aparelho) return { ok: true, motivo: "migracao" };
  return { ok: false, motivo: "outro_aparelho" };
}

export function mensagemRecusa(motivo: "google" | "outro_aparelho"): string {
  return motivo === "google"
    ? "Este cadastro foi feito com uma conta Google. Entre com Google para acessá-lo."
    : "Este e-mail/celular já foi cadastrado em outro aparelho. Entre com Google para acessar seu cadastro aqui.";
}

/** Lê o perfil de `id` em data/perfis.json (para rotas que não carregam os perfis). */
export function lerPerfilLocal(id: string): PerfilPosse | null {
  try {
    const arq = path.join(process.cwd(), "data", "perfis.json");
    if (!fs.existsSync(arq)) return null;
    const lista = JSON.parse(fs.readFileSync(arq, "utf-8"));
    const alvo = normalizarId(id);
    return Array.isArray(lista) ? (lista.find((p: PerfilPosse) => p?.email === alvo) ?? null) : null;
  } catch {
    return null;
  }
}
