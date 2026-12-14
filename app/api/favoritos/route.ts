import { NextRequest, NextResponse } from "next/server";
import { auth } from "@/auth";
import { verificarAcesso, concederPosse, mensagemRecusa } from "@/lib/posse";
import type { Session } from "next-auth";
import { lerPerfil, salvarPerfil, type PerfilUsuario } from "@/lib/perfis-store";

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

  const perfil = await lerPerfil(email);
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

  const atual = await lerPerfil(email);

  const acesso = verificarAcesso(req, session, email, atual);
  if (!acesso.ok) {
    return NextResponse.json({ error: mensagemRecusa(acesso.motivo), protegido: true, motivo: acesso.motivo }, { status: 403 });
  }
  const viaGoogle = !!session?.user?.email && session.user.email === email;

  const agora = new Date().toISOString();
  const base: PerfilUsuario = atual ?? {
    email, nome: typeof body.nome === "string" ? body.nome : email, foto: "",
    notificar_site: true, criado_em: agora, atualizado_em: agora,
  };
  await salvarPerfil({
    ...base,
    favoritos,
    ...(viaGoogle ? { origem: "google" as const } : { dono_aparelho: true, origem: base.origem ?? "simples" }),
  });
  const res = NextResponse.json({ ok: true, total: favoritos.length });
  if (!viaGoogle) concederPosse(req, res, email);
  return res;
}
