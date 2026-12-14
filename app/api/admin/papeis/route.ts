// /api/admin/papeis — quem é da equipe do RH e quem pode ver as fotos dos funcionários (só admin).
//   GET  → { rh: string[], leitores: string[] }
//   POST { email, papel: "usuario" | "leitor" | "rh" }
import { NextRequest, NextResponse } from "next/server";
import { auth } from "@/auth";
import { lerPapeis, salvarPapeis } from "@/lib/papeis";
import { registrarAtividade } from "@/lib/atividade";

export const dynamic = "force-dynamic";

export async function GET() {
  const s = await auth();
  if (!s?.user?.isAdmin) return NextResponse.json({ error: "Acesso negado" }, { status: 403 });
  const p = await lerPapeis(true);
  return NextResponse.json({ rh: p.rh, leitores: p.leitores });
}

export async function POST(req: NextRequest) {
  const s = await auth();
  if (!s?.user?.isAdmin) return NextResponse.json({ error: "Acesso negado" }, { status: 403 });
  const body = await req.json().catch(() => ({}));
  const email = String(body.email ?? "").trim().toLowerCase();
  const papel = String(body.papel ?? "");
  if (!email.includes("@") || email.endsWith("@celular")) {
    return NextResponse.json({ error: "Só dá para liberar e-mails (a pessoa entra com Google)." }, { status: 400 });
  }
  if (!["usuario", "leitor", "rh"].includes(papel)) return NextResponse.json({ error: "Papel inválido" }, { status: 400 });
  const p = await lerPapeis(true);
  const rh = p.rh.filter((e) => e !== email);
  const leitores = p.leitores.filter((e) => e !== email);
  if (papel === "rh") rh.push(email);
  if (papel === "leitor") leitores.push(email);
  await salvarPapeis({ rh, leitores });
  await registrarAtividade({ tipo: "papel.alterado", email: s.user.email ?? "", nome: s.user.name ?? "", detalhes: { usuario: email, papel } }).catch(() => {});
  const novo = await lerPapeis(true);
  return NextResponse.json({ ok: true, rh: novo.rh, leitores: novo.leitores });
}
