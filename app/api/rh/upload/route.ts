// POST /api/rh/upload — envia UMA foto pra um setor (multipart: setorId, nome, arquivo).
// O cliente manda uma por vez pra mostrar progresso e não estourar limite de tamanho.
import { NextRequest, NextResponse } from "next/server";
import { enviarArquivo, paisDoArquivo, definirPropriedades } from "@/lib/drive";
import { acessoRH, tokenServidor, lerIndice, acharArea, nomeArquivo, lerQuadro, salvarQuadro } from "@/lib/area-rh";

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
    // Setor da área, ou a própria pasta da área (= coluna "A organizar")
    const pais = setorId === area.folder_id ? [area.folder_id] : await paisDoArquivo(setorId, token);
    if (!pais.includes(area.folder_id)) {
      return NextResponse.json({ error: "Setor inválido" }, { status: 403 });
    }

    const ext = /\.([a-z0-9]+)$/i.exec(arquivo.name)?.[1] ?? arquivo.type.split("/")[1] ?? "jpg";
    const nome = String(form.get("nome") ?? "").trim() || arquivo.name.replace(/\.[^.]+$/, "");
    const salvo = await enviarArquivo(setorId, nomeArquivo(nome, ext), arquivo.type, await arquivo.arrayBuffer(), token);

    // Foto nova entra na etapa "Foto tirada"; se veio de uma pessoa cadastrada
    // sem foto, leva o aniversário dela e sai da coluna "Falta foto".
    const props: Record<string, string> = { etapa: "tirada" };
    const pendenteId = String(form.get("pendenteId") ?? "");
    if (pendenteId) {
      const q = await lerQuadro(area, token);
      const p = q.pendentes.find((x) => x.id === pendenteId);
      if (p?.aniversario) props.aniversario = p.aniversario;
      q.pendentes = q.pendentes.filter((x) => x.id !== pendenteId);
      await salvarQuadro(area, q, token);
    }
    await definirPropriedades(salvo.id, props, token).catch(() => {});
    return NextResponse.json({ ok: true, id: salvo.id, nome: salvo.name });
  } catch (e) {
    return NextResponse.json({ error: String(e) }, { status: 500 });
  }
}
