// GET /api/tunel — fotos da história por ano (Túnel do Tempo). Público, com cache de 6h no servidor.
import { NextResponse } from "next/server";
import { lerTunel } from "@/lib/tunel";

export const dynamic = "force-dynamic";

export async function GET() {
  try {
    const anos = await lerTunel();
    return NextResponse.json({ anos }, { headers: { "Cache-Control": "public, max-age=600" } });
  } catch (e) {
    return NextResponse.json({ error: String(e instanceof Error ? e.message : e), anos: [] }, { status: 500 });
  }
}
