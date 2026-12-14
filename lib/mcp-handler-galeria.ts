import { createMcpHandler } from "mcp-handler";
import { registrarFerramentas } from "@/lib/mcp-ferramentas";

/** Servidor MCP da galeria (sem estado: cada pedido é independente). */
export const mcpHandler = createMcpHandler((server) => registrarFerramentas(server), {
  serverInfo: { name: "galeria-contourline", version: "1.0.0" },
  instructions:
    "Ferramentas da Galeria Contourline (fotos de eventos e fotos dos funcionários). " +
    "Na Área RH, pessoas podem ser indicadas pelo nome; se houver dúvida a ferramenta devolve os ids possíveis. " +
    "Responda em português.",
});
