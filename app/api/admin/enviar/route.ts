// /api/admin/enviar — envio de fotos pelo sistema (só admin).
//   GET                                   → { eventos, parte }
//   POST { acao: "preparar", eventoId, alvo } → pastas de destino (cria dias/pastas se preciso)
//   POST { acao: "iniciar", folderId, nome, mime, tamanho } → { uploadId }
//   PUT  ?u=uploadId&inicio=N  (corpo = bytes da parte) → { fim, id? }
import { NextRequest, NextResponse } from "next/server";
import { auth } from "@/auth";
import { tokenServidor } from "@/lib/area-rh";
import { registrarAtividade } from "@/lib/atividade";
import {
  eventosParaEnvio, prepararPastas, iniciarEnvio, enviarParte,
  TAMANHO_PARTE, MAX_ARQUIVO, type Alvo,
} from "@/lib/envio-fotos";

export const dynamic = "force-dynamic";

async function admin() {
  const s = await auth();
  return s?.user?.isAdmin ? s : null;
}
const negado = () => NextResponse.json({ error: "Acesso negado" }, { status: 403 });
const erro = (e: unknown, status = 500) =>
  NextResponse.json({ error: e instanceof Error ? e.message : String(e) }, { status });

export async function GET() {
  if (!(await admin())) return negado();
  try {
    return NextResponse.json({ eventos: await eventosParaEnvio(await tokenServidor()), parte: TAMANHO_PARTE, max: MAX_ARQUIVO });
  } catch (e) { return erro(e); }
}

export async function POST(req: NextRequest) {
  const s = await admin();
  if (!s) return negado();
  const body = await req.json().catch(() => ({}));
  try {
    const token = await tokenServidor();
    if (body.acao === "preparar") {
      const r = await prepararPastas(String(body.eventoId ?? ""), body.alvo as Alvo, token);
      return NextResponse.json(r);
    }
    if (body.acao === "iniciar") {
      const tamanho = Number(body.tamanho);
      const mime = String(body.mime ?? "");
      if (!mime.startsWith("image/")) return erro(new Error(`${body.nome} não é uma imagem`), 400);
      if (!(tamanho > 0) || tamanho > MAX_ARQUIVO) return erro(new Error(`${body.nome}: tamanho inválido`), 400);
      const nome = String(body.nome ?? "foto.jpg").replace(/[\\/]/g, "-").slice(0, 180);
      const uploadId = await iniciarEnvio(String(body.folderId ?? ""), nome, mime, tamanho, token);
      return NextResponse.json({ uploadId });
    }
    if (body.acao === "concluido") {
      await registrarAtividade({
        tipo: "fotos.enviadas", email: s.user?.email ?? undefined, nome: s.user?.name ?? undefined,
        detalhes: { evento: String(body.evento ?? ""), eventoId: String(body.eventoId ?? ""), total: Number(body.total) || 0 },
      }).catch(() => {});
      return NextResponse.json({ ok: true });
    }
    return erro(new Error("Ação inválida"), 400);
  } catch (e) { return erro(e); }
}

export async function PUT(req: NextRequest) {
  if (!(await admin())) return negado();
  const u = req.nextUrl.searchParams.get("u") ?? "";
  const inicio = Number(req.nextUrl.searchParams.get("inicio"));
  if (!u || !Number.isFinite(inicio) || inicio < 0) return erro(new Error("Parâmetros inválidos"), 400);
  try {
    const parte = await req.arrayBuffer();
    if (parte.byteLength > TAMANHO_PARTE) return erro(new Error("Parte grande demais"), 400);
    return NextResponse.json(await enviarParte(u, inicio, parte, await tokenServidor()));
  } catch (e) { return erro(e); }
}
