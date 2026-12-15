// /api/admin/tunel — história escrita de cada ano do Túnel do Tempo (só admin).
//   GET  → { anos: [{ ano, eventos }], historias: { "2023": "texto" } }
//   POST { ano, texto }  (texto vazio apaga)
import { NextRequest, NextResponse } from "next/server";
import { auth } from "@/auth";
import { lerTunel } from "@/lib/tunel";
import { lerHistorias, salvarHistoria, LIMITE_TEXTO } from "@/lib/tunel-historias";

export const dynamic = "force-dynamic";

export async function GET() {
  const s = await auth();
  if (!s?.user?.isAdmin) return NextResponse.json({ error: "Acesso negado" }, { status: 403 });
  const [anos, historias] = await Promise.all([lerTunel().catch(() => []), lerHistorias(true)]);
  return NextResponse.json({ anos: anos.map((a) => ({ ano: a.ano, eventos: a.eventos })), historias, limite: LIMITE_TEXTO });
}

export async function POST(req: NextRequest) {
  const s = await auth();
  if (!s?.user?.isAdmin) return NextResponse.json({ error: "Acesso negado" }, { status: 403 });
  const body = await req.json().catch(() => ({}));
  const ano = Number(body.ano);
  if (!Number.isInteger(ano) || ano < 2000 || ano > 2100) return NextResponse.json({ error: "Ano inválido" }, { status: 400 });
  try {
    const historias = await salvarHistoria(ano, String(body.texto ?? ""));
    return NextResponse.json({ ok: true, historias });
  } catch (e) {
    return NextResponse.json({ error: String(e instanceof Error ? e.message : e) }, { status: 500 });
  }
}
