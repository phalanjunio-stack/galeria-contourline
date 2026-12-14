/**
 * Chave do conector MCP. Fica na variável MCP_CHAVE (Easypanel) e vai no endereço:
 *   https://galeria.iacontourline.com/api/mcp/<MCP_CHAVE>
 * (o claude.ai não aceita outro tipo de senha em conectores personalizados).
 * Também aceita "Authorization: Bearer <MCP_CHAVE>" em /api/mcp.
 */
import crypto from "crypto";

export function chaveMcp(): string | null {
  const c = (process.env.MCP_CHAVE ?? "").trim();
  return c.length >= 24 ? c : null;
}

export function chaveValida(recebida?: string | null): boolean {
  const certa = chaveMcp();
  if (!certa || !recebida) return false;
  const a = Buffer.from(recebida), b = Buffer.from(certa);
  return a.length === b.length && crypto.timingSafeEqual(a, b);
}
