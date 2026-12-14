// GET /api/admin/conector — endereço do conector MCP (só admin).
import { NextRequest, NextResponse } from "next/server";
import { auth } from "@/auth";
import { chaveMcp } from "@/lib/mcp-chave";

export const dynamic = "force-dynamic";

export async function GET(req: NextRequest) {
  const s = await auth();
  if (!s?.user?.isAdmin) return NextResponse.json({ error: "Acesso negado" }, { status: 403 });
  const chave = chaveMcp();
  const origem = process.env.NEXTAUTH_URL?.startsWith("https://") ? process.env.NEXTAUTH_URL.replace(/\/$/, "") : req.nextUrl.origin;
  return NextResponse.json({ ativo: !!chave, url: chave ? `${origem}/api/mcp/${chave}` : null });
}
