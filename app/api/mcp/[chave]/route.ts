// Conector MCP (Claude → site): https://galeria.iacontourline.com/api/mcp/<MCP_CHAVE>
import { NextRequest, NextResponse } from "next/server";
import { chaveValida, chaveMcp } from "@/lib/mcp-chave";
import { mcpHandler } from "@/lib/mcp-handler-galeria";

export const dynamic = "force-dynamic";
export const maxDuration = 60;

async function tratar(req: NextRequest, { params }: { params: Promise<{ chave: string }> }) {
  if (!chaveMcp()) return NextResponse.json({ error: "Conector desligado: falta MCP_CHAVE no servidor." }, { status: 503 });
  const { chave } = await params;
  if (!chaveValida(chave)) return NextResponse.json({ error: "Não encontrado" }, { status: 404 });
  return mcpHandler(req);
}

export { tratar as GET, tratar as POST, tratar as DELETE };
