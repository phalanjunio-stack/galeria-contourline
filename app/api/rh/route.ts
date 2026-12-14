// /api/rh — Área RH (fotos dos funcionários). Só admin ou equipe do RH (login Google).
import { NextRequest, NextResponse } from "next/server";
import { criarPasta, renomearArquivo, moverParaLixeira, paisDoArquivo } from "@/lib/drive";
import { lerPapeis, salvarPapeis } from "@/lib/papeis";
import { registrarAtividade } from "@/lib/atividade";
import {
  acessoRH, tokenServidor, lerIndice, salvarIndice, acharArea, sincronizarArea, nomeArquivo,
} from "@/lib/area-rh";
import type { EventoItem } from "@/app/api/eventos/route";

export const dynamic = "force-dynamic";

const ROOT = process.env.DRIVE_ROOT_FOLDER_ID ?? "";

function negado() {
  return NextResponse.json({ error: "Entre com sua conta Google do RH ou de admin." }, { status: 403 });
}

// GET → área + setores + fotos (+ equipe do RH, se admin)
export async function GET() {
  const quem = await acessoRH();
  if (!quem) return negado();
  try {
    const token = await tokenServidor();
    const r = await sincronizarArea(token);
    const papeis = quem.isAdmin ? await lerPapeis(true) : null;
    const equipe = papeis?.rh;
    const leitores = papeis?.leitores;
    return NextResponse.json({
      usuario: quem,
      area: r ? { id: r.area.id, nome: r.area.nome, senha: r.area.senha ?? "", folder_id: r.area.folder_id } : null,
      setores: r?.setores ?? [],
      equipe,
      leitores,
    });
  } catch (e) {
    return NextResponse.json({ error: String(e) }, { status: 500 });
  }
}

// POST { acao, ... }
export async function POST(req: NextRequest) {
  const quem = await acessoRH();
  if (!quem) return negado();
  const body = await req.json().catch(() => ({}));
  const acao = String(body.acao ?? "");

  try {
    const token = await tokenServidor();

    // ── Equipe do RH (só admin) ─────────────────────────────────
    if (acao === "equipe") {
      if (!quem.isAdmin) return negado();
      const emails = Array.isArray(body.emails) ? body.emails.map(String) : [];
      await salvarPapeis({ rh: emails });
      return NextResponse.json({ ok: true, equipe: (await lerPapeis(true)).rh });
    }

    // ── Quem pode VER as fotos (só admin) ───────────────────────
    if (acao === "leitores") {
      if (!quem.isAdmin) return negado();
      const emails = Array.isArray(body.emails) ? body.emails.map(String) : [];
      await salvarPapeis({ leitores: emails });
      await registrarAtividade({ tipo: "rh.leitores", email: quem.email, nome: quem.nome, detalhes: { total: emails.length } });
      return NextResponse.json({ ok: true, leitores: (await lerPapeis(true)).leitores });
    }

    const lista = await lerIndice(token);
    let area = acharArea(lista);

    // ── Cria a área (pasta no Drive + evento oculto) ────────────
    if (acao === "criar-area") {
      if (area) return NextResponse.json({ ok: true });
      const pasta = await criarPasta("Fotos Funcionários", ROOT, token);
      const hoje = new Date().toISOString().slice(0, 10);
      const nova: EventoItem = {
        id: Date.now().toString(),
        nome: "Fotos dos Funcionários",
        data: hoje,
        categoria: "Funcionários",
        tags: [],
        descricao: "Fotos dos funcionários por setor",
        status: "aberto",
        reconhecimento_facial: true,
        download_liberado: true,
        acesso: "link",
        folder_id: pasta.id,
        total_fotos: 0,
        dias: [],
        criado_em: new Date().toISOString(),
        oculto: true,
        senha: body.senha ? String(body.senha).trim() : undefined,
        tipo: "funcionarios",
      };
      lista.unshift(nova);
      await salvarIndice(lista, token);
      await registrarAtividade({ tipo: "evento.criado", email: quem.email, nome: quem.nome, detalhes: { evento: nova.nome, eventoId: nova.id } });
      return NextResponse.json({ ok: true });
    }

    if (!area) return NextResponse.json({ error: "A área de funcionários ainda não foi criada." }, { status: 400 });

    if (acao === "senha") {
      area.senha = String(body.senha ?? "").trim() || undefined;
      area.oculto = true;
      await salvarIndice(lista, token);
      return NextResponse.json({ ok: true });
    }

    if (acao === "criar-setor") {
      const nome = String(body.nome ?? "").replace(/[_/\\]+/g, " ").trim();
      if (!nome) return NextResponse.json({ error: "Nome do setor vazio" }, { status: 400 });
      await criarPasta(nome, area.folder_id, token);
      await sincronizarArea(token);
      return NextResponse.json({ ok: true });
    }

    // Renomear setor/foto e apagar foto: só dentro da pasta da área
    const alvo = String(body.id ?? "");
    if (!alvo) return NextResponse.json({ error: "id obrigatório" }, { status: 400 });
    const pais = await paisDoArquivo(alvo, token);
    const setoresIds = new Set((area.dias ?? []).map((d) => d.folder_id));
    const dentroDaArea = pais.includes(area.folder_id) || pais.some((p) => setoresIds.has(p));
    if (!dentroDaArea) return NextResponse.json({ error: "Arquivo fora da área de funcionários" }, { status: 403 });

    if (acao === "renomear-setor") {
      const nome = String(body.nome ?? "").replace(/[_/\\]+/g, " ").trim();
      if (!nome) return NextResponse.json({ error: "Nome vazio" }, { status: 400 });
      await renomearArquivo(alvo, nome, token);
    } else if (acao === "renomear-foto") {
      const atual = await fetch(`https://www.googleapis.com/drive/v3/files/${alvo}?fields=name`, {
        headers: { Authorization: `Bearer ${token}` },
      }).then((r) => r.json()).catch(() => ({}));
      const ext = /\.([a-z0-9]+)$/i.exec(String(atual?.name ?? ""))?.[1] ?? "jpg";
      await renomearArquivo(alvo, nomeArquivo(String(body.nome ?? ""), ext), token);
    } else if (acao === "apagar") {
      await moverParaLixeira(alvo, token);
    } else {
      return NextResponse.json({ error: "Ação desconhecida" }, { status: 400 });
    }
    await sincronizarArea(token);
    return NextResponse.json({ ok: true });
  } catch (e) {
    return NextResponse.json({ error: String(e) }, { status: 500 });
  }
}
