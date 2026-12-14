import { NextRequest, NextResponse } from "next/server";
import { auth } from "@/auth";
import { verificarAcesso, concederPosse, mensagemRecusa } from "@/lib/posse";
import type { Session } from "next-auth";
import fs from "fs";
import path from "path";

const PERFIS_PATH = path.join(process.cwd(), "data", "perfis.json");

interface PerfilUsuario {
  email: string;
  nome: string;
  favoritos?: string[];
  [key: string]: unknown;
}

function lerPerfis(): PerfilUsuario[] {
  try {
    if (fs.existsSync(PERFIS_PATH)) {
      const raw = fs.readFileSync(PERFIS_PATH, "utf-8");
      const data = JSON.parse(raw);
      if (Array.isArray(data)) return data;
    }
  } catch { /**/ }
  return [];
}

function salvarPerfis(perfis: PerfilUsuario[]) {
  try {
    const dir = path.dirname(PERFIS_PATH);
    if (!fs.existsSync(dir)) fs.mkdirSync(dir, { recursive: true });
    fs.writeFileSync(PERFIS_PATH, JSON.stringify(perfis, null, 2), "utf-8");
  } catch { /**/ }
}

/** Identificador pedido: sessão Google primeiro, senão o e-mail/celular informado. */
function idPedido(session: Session | null, informado?: unknown): string | null {
  if (session?.user?.email) return session.user.email;
  return typeof informado === "string" && informado.trim() ? informado.trim().toLowerCase() : null;
}

/** GET /api/favoritos?email=xxx → retorna lista de IDs favoritos */
export async function GET(req: NextRequest) {
  const session = await auth();
  const email = idPedido(session, req.nextUrl.searchParams.get("email"));
  if (!email) return NextResponse.json([]);

  const perfis = lerPerfis();
  const perfil = perfis.find(p => p.email === email);
  if (!verificarAcesso(req, session, email, perfil).ok) return NextResponse.json([]);
  return NextResponse.json(perfil?.favoritos ?? []);
}

/** POST /api/favoritos → { email, favoritos: string[] } — salva lista completa */
export async function POST(req: NextRequest) {
  const session = await auth();
  const body = await req.json() as Record<string, unknown>;
  const email = idPedido(session, body.email);
  if (!email) return NextResponse.json({ error: "Email obrigatório" }, { status: 400 });

  const favoritos = Array.isArray(body.favoritos)
    ? (body.favoritos as unknown[]).filter((x): x is string => typeof x === "string").slice(0, 5000)
    : [];

  const perfis = lerPerfis();
  const idx = perfis.findIndex(p => p.email === email);

  const acesso = verificarAcesso(req, session, email, idx >= 0 ? perfis[idx] : null);
  if (!acesso.ok) {
    return NextResponse.json({ error: mensagemRecusa(acesso.motivo), protegido: true, motivo: acesso.motivo }, { status: 403 });
  }
  const viaGoogle = !!session?.user?.email && session.user.email === email;

  if (idx >= 0) {
    perfis[idx] = {
      ...perfis[idx],
      favoritos,
      ...(viaGoogle ? { origem: "google" } : { dono_aparelho: true, origem: perfis[idx].origem ?? "simples" }),
    };
  } else {
    // Cria perfil mínimo se não existir
    perfis.push({
      email,
      nome: (body.nome as string) ?? email,
      favoritos,
      origem: viaGoogle ? "google" : "simples",
      ...(viaGoogle ? {} : { dono_aparelho: true }),
    });
  }

  salvarPerfis(perfis);
  const res = NextResponse.json({ ok: true, total: favoritos.length });
  if (!viaGoogle) concederPosse(req, res, email);
  return res;
}
