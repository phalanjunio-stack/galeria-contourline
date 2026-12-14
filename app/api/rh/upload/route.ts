// POST /api/rh/upload — envia UMA foto pra um setor (multipart: setorId, nome, arquivo).
// O cliente manda uma por vez pra mostrar progresso e não estourar limite de tamanho.
import { NextRequest, NextResponse } from "next/server";
import { enviarArquivo, paisDoArquivo } from "@/lib/drive";
import { acessoRH, tokenServidor, lerIndice, acharArea, nomeArquivo } from "@/lib/area-rh";

export const dynamic = "force-dynamic";

const MAX_BYTES = 25 * 1024 * 1024;

export async function POST(req: NextRequest) {
  const quem = await acessoRH();
  if (!quem) return NextResponse.json({ error: "Sem acesso à Área RH" }, { status: 403 });

  try {
    const form = await req.formData();
    const setorId = String(form.get("setorId") ?? "");
    const arquivo = form.get("arquivo");
    if (!setorId || !(arquivo instanceof File)) {
      return NextResponse.json({ error: "Faltou o setor ou o arquivo" }, { status: 400 });
    }
    if (!arquivo.type.startsWith("image/")) {
      return NextResponse.json({ error: `${arquivo.name} não é uma imagem` }, { status: 400 });
    }
    if (arquivo.size > MAX_BYTES) {
      return NextResponse.json({ error: `${arquivo.name} passa de 25 MB` }, { status: 400 });
    }

    const token = await tokenServidor();
    const area = acharArea(await lerIndice(token));
    if (!area) return NextResponse.json({ error: "Área não criada" }, { status: 400 });
    const pais = await paisDoArquivo(setorId, token);
    if (!pais.includes(area.folder_id)) {
      return NextResponse.json({ error: "Setor inválido" }, { status: 403 });
    }

    const ext = /\.([a-z0-9]+)$/i.exec(arquivo.name)?.[1] ?? arquivo.type.split("/")[1] ?? "jpg";
    const nome = String(form.get("nome") ?? "").trim() || arquivo.name.replace(/\.[^.]+$/, "");
    const salvo = await enviarArquivo(setorId, nomeArquivo(nome, ext), arquivo.type, await arquivo.arrayBuffer(), token);
    return NextResponse.json({ ok: true, id: salvo.id, nome: salvo.name });
  } catch (e) {
    return NextResponse.json({ error: String(e) }, { status: 500 });
  }
}
