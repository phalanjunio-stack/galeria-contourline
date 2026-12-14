// POST /api/admin/importar-perfis { pastaId } — traz os usuários do _perfis.json
// de uma pasta do Drive (ex.: a pasta antiga da galeria) e junta com os atuais,
// sem apagar ninguém. Só admin.
import { NextRequest, NextResponse } from "next/server";
import { auth } from "@/auth";
import { importarDaPasta } from "@/lib/perfis-store";
import { registrarAtividade } from "@/lib/atividade";

export const dynamic = "force-dynamic";

export async function POST(req: NextRequest) {
  const s = await auth();
  if (!s?.user?.isAdmin) return NextResponse.json({ error: "Acesso negado" }, { status: 403 });
  const body = await req.json().catch(() => ({}));
  const pastaId = String(body.pastaId ?? "").trim()
    .replace(/^.*\/folders\//, "").replace(/[?#].*$/, ""); // aceita o link inteiro
  if (!/^[\w-]{10,}$/.test(pastaId)) return NextResponse.json({ error: "Cole o ID ou o link da pasta do Drive." }, { status: 400 });
  try {
    const r = await importarDaPasta(pastaId);
    await registrarAtividade({
      tipo: "usuarios.importados", email: s.user.email ?? "", nome: s.user.name ?? "", detalhes: { pastaId, ...r },
    }).catch(() => {});
    return NextResponse.json({ ok: true, ...r });
  } catch (e) {
    return NextResponse.json({ error: e instanceof Error ? e.message : String(e) }, { status: 400 });
  }
}
