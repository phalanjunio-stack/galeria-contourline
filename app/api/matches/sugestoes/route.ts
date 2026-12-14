import { NextRequest, NextResponse } from "next/server";
import { auth, getAccessTokenFromEnv } from "@/auth";
import { lerArquivoOculto } from "@/lib/drive";
import { lerDescritoresLocal } from "@/lib/storage-local";
import { lerEventosLocal } from "@/lib/eventos-cache";
import type { EventoItem } from "@/app/api/eventos/route";
import type { ResultadoIndexacao, SugestaoUsuario } from "@/app/api/matches/route";

const ROOT = process.env.DRIVE_ROOT_FOLDER_ID!;

/** GET /api/matches/sugestoes?eventoId=xxx
 *
 *  Zona de dúvida de um evento: fotos parecidas o bastante pra perguntar
 *  "você é esta pessoa?", mas não pra entregar direto.
 *
 *  Diferente de /api/matches (admin-only), esta rota é pública de leitura —
 *  o visitante precisa ver as próprias sugestões. Devolve só nome, email e
 *  ids de foto: os descritores faciais nunca saem daqui. */
export async function GET(req: NextRequest) {
  const eventoId = req.nextUrl.searchParams.get("eventoId");
  if (!eventoId) return NextResponse.json([]);

  const session = await auth();
  const token = (await getAccessTokenFromEnv()) ?? session?.accessToken;

  const nomeArquivo = `_matches_${eventoId}.json`;
  let data: ResultadoIndexacao | null = null;

  if (token) {
    const folderId = lerEventosLocal().find((e: EventoItem) => e.id === eventoId)?.folder_id;
    const pastas = [...new Set([folderId, ROOT].filter(Boolean))] as string[];
    for (const pasta of pastas) {
      data = await lerArquivoOculto<ResultadoIndexacao>(pasta, nomeArquivo, token).catch(() => null);
      if (data) break;
    }
  }

  // Fallback local — mesmo caminho que /api/matches usa quando o Drive dá 403
  if (!data) data = await lerDescritoresLocal<ResultadoIndexacao>(eventoId, nomeArquivo);

  const sugestoes: SugestaoUsuario[] = data?.sugestoes ?? [];
  return NextResponse.json(sugestoes);
}
