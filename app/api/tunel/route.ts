// GET /api/tunel — fotos da história por ano (Túnel do Tempo). Público, com cache de 6h no servidor.
// A história escrita de cada ano (opcional) vem à parte, com cache de 1 min, para aparecer logo após salvar.
import { NextResponse } from "next/server";
import { lerTunel } from "@/lib/tunel";
import { lerHistorias } from "@/lib/tunel-historias";

export const dynamic = "force-dynamic";

export async function GET() {
  try {
    const [anos, historias] = await Promise.all([lerTunel(), lerHistorias()]);
    const comHistoria = anos.map((a) => (historias[String(a.ano)] ? { ...a, historia: historias[String(a.ano)] } : a));
    return NextResponse.json({ anos: comHistoria }, { headers: { "Cache-Control": "public, max-age=60" } });
  } catch (e) {
    return NextResponse.json({ error: String(e instanceof Error ? e.message : e), anos: [] }, { status: 500 });
  }
}
