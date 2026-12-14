// Conector MCP com "Authorization: Bearer <MCP_CHAVE>" (Claude Code / Desktop).
import { NextRequest, NextResponse } from "next/server";
import { chaveValida, chaveMcp } from "@/lib/mcp-chave";
import { mcpHandler } from "@/lib/mcp-handler-galeria";

export const dynamic = "force-dynamic";
export const maxDuration = 60;

async function tratar(req: NextRequest) {
  if (!chaveMcp()) return NextResponse.json({ error: "Conector desligado: falta MCP_CHAVE no servidor." }, { status: 503 });
  const bearer = req.headers.get("authorization")?.replace(/^Bearer\s+/i, "") ?? null;
  if (!chaveValida(bearer)) return NextResponse.json({ error: "Chave inválida" }, { status: 401 });
  return mcpHandler(req);
}

export { tratar as GET, tratar as POST, tratar as DELETE };
