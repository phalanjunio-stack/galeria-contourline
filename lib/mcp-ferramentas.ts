/**
 * Ferramentas do conector MCP (Claude → site). Quem tem a chave age como admin;
 * toda alteração vai para o log de atividade ("mcp.*").
 */
import { z } from "zod";
import type { McpServer } from "@modelcontextprotocol/server";
import { moverArquivo, definirPropriedades, renomearArquivo, criarPasta, lerArquivoOculto } from "@/lib/drive";
import {
  tokenServidor, lerIndice, acharArea, lerSetores, lerOrganizar, lerQuadro, salvarQuadro,
  sincronizarArea, nomeArquivo, type FotoRH,
} from "@/lib/area-rh";
import { diasAte, fmtAniversario, partes } from "@/lib/aniversario";
import { lerPerfis } from "@/lib/perfis-store";
import { dbAtivo, garantirTabelas, pool } from "@/lib/db";
import { registrarAtividade } from "@/lib/atividade";

type Resultado = { content: { type: "text"; text: string }[]; isError?: boolean };
const texto = (t: string): Resultado => ({ content: [{ type: "text", text: t }] });
const erro = (t: string): Resultado => ({ content: [{ type: "text", text: t }], isError: true });
const json = (v: unknown) => texto(JSON.stringify(v, null, 2));

const norm = (s: string) => s.normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase().replace(/[-_]+/g, " ").replace(/\s+/g, " ").trim();

/** Executa e transforma exceções em resposta de erro legível para a IA. */
async function seguro(fn: () => Promise<Resultado>): Promise<Resultado> {
  try { return await fn(); } catch (e) { return erro(e instanceof Error ? e.message : String(e)); }
}

/* ── Área RH: leitura e localização de pessoas/setores ─────────── */
interface PessoaRH extends FotoRH { setorId: string; setor: string }

async function lerRH() {
  const token = await tokenServidor();
  const area = acharArea(await lerIndice(token));
  if (!area) throw new Error("A área de fotos dos funcionários ainda não foi criada (Área RH).");
  const [setores, organizar] = await Promise.all([lerSetores(area, token), lerOrganizar(area, token)]);
  const pessoas: PessoaRH[] = [
    ...organizar.map((f) => ({ ...f, setorId: area.folder_id, setor: "A organizar" })),
    ...setores.flatMap((s) => s.fotos.map((f) => ({ ...f, setorId: s.id, setor: s.nome }))),
  ];
  return { token, area, setores, pessoas };
}

function acharPessoa(pessoas: PessoaRH[], ref: string): PessoaRH {
  const porId = pessoas.find((p) => p.id === ref);
  if (porId) return porId;
  const alvo = norm(ref);
  const exatas = pessoas.filter((p) => norm(p.nome) === alvo);
  if (exatas.length === 1) return exatas[0];
  const parecidas = exatas.length ? exatas : pessoas.filter((p) => norm(p.nome).includes(alvo));
  if (parecidas.length === 1) return parecidas[0];
  if (!parecidas.length) throw new Error(`Não encontrei "${ref}" na Área RH.`);
  throw new Error(`"${ref}" é ambíguo. Use o id de uma destas: ${parecidas.slice(0, 10).map((p) => `${p.nome} (${p.setor}, id ${p.id})`).join("; ")}`);
}

function acharSetor(ctx: Awaited<ReturnType<typeof lerRH>>, nome: string): { id: string; nome: string } {
  const alvo = norm(nome);
  if (["a organizar", "organizar", "sem setor"].includes(alvo)) return { id: ctx.area.folder_id, nome: "A organizar" };
  const s = ctx.setores.find((x) => norm(x.nome) === alvo) ?? ctx.setores.find((x) => norm(x.nome).includes(alvo));
  if (!s) throw new Error(`Setor "${nome}" não existe. Setores: A organizar, ${ctx.setores.map((x) => x.nome).join(", ")}. Use rh_criar_setor para criar.`);
  return { id: s.id, nome: s.nome };
}

const resumoPessoa = (p: PessoaRH) => ({
  id: p.id, nome: p.nome, setor: p.setor,
  aniversario: p.aniversario ? fmtAniversario(p.aniversario) : null,
  andamento: p.etapa === "tirada" ? "Foto tirada" : "Pronto",
});

const anivDe = (dia: number, mes: number) => {
  if (dia < 1 || dia > 31 || mes < 1 || mes > 12) throw new Error("Dia ou mês inválido.");
  return `${String(mes).padStart(2, "0")}-${String(dia).padStart(2, "0")}`;
};

async function log(tipo: string, detalhes: Record<string, unknown>) {
  await registrarAtividade({ tipo, email: "conector-mcp", nome: "Claude (conector MCP)", detalhes }).catch(() => {});
}

/* ═══════════════════════════ Registro ═══════════════════════════ */
export function registrarFerramentas(server: McpServer) {
  /* ── Eventos ─────────────────────────────────────────────── */
  server.registerTool("eventos_listar", {
    title: "Listar eventos",
    description: "Lista os eventos da Galeria Contourline (nome, data, local, categoria, nº de fotos). Inclui eventos ocultos marcados como tal.",
    inputSchema: z.object({}),
    annotations: { readOnlyHint: true },
  }, async () => seguro(async () => {
    const lista = await lerIndice(await tokenServidor());
    return json(lista.map((e) => ({
      id: e.id, nome: e.nome, data: e.data, data_fim: e.data_fim ?? null, local: e.local ?? null,
      categoria: e.categoria ?? null, fotos: e.total_fotos ?? 0, oculto: !!e.oculto,
      tipo: e.tipo === "funcionarios" ? "área de funcionários" : "evento",
      link: `/eventos/${e.id}`,
    })));
  }));

  /* ── Área RH ─────────────────────────────────────────────── */
  server.registerTool("rh_resumo", {
    title: "Resumo da Área RH",
    description: "Visão geral das fotos dos funcionários: total, por setor, quantos estão sem setor (A organizar), sem aniversário, sem foto e aguardando ficar prontos.",
    inputSchema: z.object({}),
    annotations: { readOnlyHint: true },
  }, async () => seguro(async () => {
    const ctx = await lerRH();
    const q = await lerQuadro(ctx.area, ctx.token);
    return json({
      total_com_foto: ctx.pessoas.length,
      a_organizar: ctx.pessoas.filter((p) => p.setorId === ctx.area.folder_id).length,
      por_setor: Object.fromEntries(ctx.setores.map((s) => [s.nome, s.fotos.length])),
      sem_aniversario: ctx.pessoas.filter((p) => !p.aniversario).length,
      aguardando_ficar_pronto: ctx.pessoas.filter((p) => p.etapa === "tirada").length,
      pessoas_sem_foto: q.pendentes.map((p) => p.nome),
      anotacoes: q.notas.map((n) => n.texto),
    });
  }));

  server.registerTool("rh_listar_pessoas", {
    title: "Listar funcionários",
    description: "Lista funcionários (fotos) da Área RH com setor, aniversário e andamento. Filtros opcionais: setor, busca por nome, só quem está sem aniversário.",
    inputSchema: z.object({
      setor: z.string().optional().describe('Nome do setor (ou "A organizar")'),
      busca: z.string().optional().describe("Parte do nome"),
      sem_aniversario: z.boolean().optional(),
      limite: z.number().int().min(1).max(500).optional(),
    }),
    annotations: { readOnlyHint: true },
  }, async ({ setor, busca, sem_aniversario, limite }) => seguro(async () => {
    const ctx = await lerRH();
    let l = ctx.pessoas;
    if (setor) { const s = acharSetor(ctx, setor); l = l.filter((p) => p.setorId === s.id); }
    if (busca) l = l.filter((p) => norm(p.nome).includes(norm(busca)));
    if (sem_aniversario) l = l.filter((p) => !p.aniversario);
    return json({ total: l.length, pessoas: l.slice(0, limite ?? 200).map(resumoPessoa) });
  }));

  server.registerTool("rh_aniversariantes", {
    title: "Aniversariantes",
    description: "Aniversariantes de um mês (1–12) ou dos próximos N dias (padrão: próximos 30 dias).",
    inputSchema: z.object({
      mes: z.number().int().min(1).max(12).optional(),
      proximos_dias: z.number().int().min(0).max(366).optional(),
    }),
    annotations: { readOnlyHint: true },
  }, async ({ mes, proximos_dias }) => seguro(async () => {
    const ctx = await lerRH();
    const q = await lerQuadro(ctx.area, ctx.token);
    const todos = [
      ...ctx.pessoas.map((p) => ({ nome: p.nome, setor: p.setor, aniversario: p.aniversario })),
      ...q.pendentes.map((p) => ({ nome: p.nome, setor: "(sem foto)", aniversario: p.aniversario })),
    ].filter((p) => p.aniversario);
    const l = mes
      ? todos.filter((p) => partes(p.aniversario)?.mes === mes)
      : todos.filter((p) => diasAte(p.aniversario) <= (proximos_dias ?? 30));
    l.sort((a, b) => (mes ? (a.aniversario ?? "").localeCompare(b.aniversario ?? "") : diasAte(a.aniversario) - diasAte(b.aniversario)));
    return json(l.map((p) => ({ ...p, aniversario: fmtAniversario(p.aniversario), daqui_a_dias: diasAte(p.aniversario) })));
  }));

  server.registerTool("rh_mover_pessoas", {
    title: "Mover funcionários de setor",
    description: 'Move uma ou mais pessoas para um setor (move a foto de pasta no Drive). Use o nome ou o id. Setor "A organizar" tira do setor.',
    inputSchema: z.object({
      pessoas: z.array(z.string()).min(1).max(100).describe("Nomes ou ids"),
      setor: z.string(),
    }),
    annotations: { destructiveHint: false, idempotentHint: true },
  }, async ({ pessoas, setor }) => seguro(async () => {
    const ctx = await lerRH();
    const destino = acharSetor(ctx, setor);
    const feitos: string[] = [], falhas: string[] = [];
    for (const ref of pessoas) {
      try {
        const p = acharPessoa(ctx.pessoas, ref);
        if (p.setorId !== destino.id) await moverArquivo(p.id, p.setorId, destino.id, ctx.token);
        feitos.push(p.nome);
      } catch (e) { falhas.push(e instanceof Error ? e.message : String(e)); }
    }
    if (feitos.length) { await sincronizarArea(ctx.token); await log("mcp.rh.mover", { setor: destino.nome, pessoas: feitos }); }
    return json({ setor: destino.nome, movidos: feitos, falhas });
  }));

  server.registerTool("rh_definir_aniversario", {
    title: "Definir aniversário",
    description: "Grava o aniversário (dia e mês, sem ano) de um funcionário. dia=0 e mes=0 apaga.",
    inputSchema: z.object({ pessoa: z.string(), dia: z.number().int().min(0).max(31), mes: z.number().int().min(0).max(12) }),
    annotations: { idempotentHint: true },
  }, async ({ pessoa, dia, mes }) => seguro(async () => {
    const ctx = await lerRH();
    const p = acharPessoa(ctx.pessoas, pessoa);
    const valor = dia === 0 && mes === 0 ? null : anivDe(dia, mes);
    await definirPropriedades(p.id, { aniversario: valor }, ctx.token);
    await log("mcp.rh.aniversario", { pessoa: p.nome, aniversario: valor });
    return texto(valor ? `Aniversário de ${p.nome}: ${fmtAniversario(valor)}.` : `Aniversário de ${p.nome} apagado.`);
  }));

  server.registerTool("rh_renomear_pessoa", {
    title: "Renomear funcionário",
    description: "Corrige o nome de um funcionário (renomeia o arquivo da foto no Drive).",
    inputSchema: z.object({ pessoa: z.string(), novo_nome: z.string().min(2) }),
  }, async ({ pessoa, novo_nome }) => seguro(async () => {
    const ctx = await lerRH();
    const p = acharPessoa(ctx.pessoas, pessoa);
    const r = await fetch(`https://www.googleapis.com/drive/v3/files/${p.id}?fields=name`, { headers: { Authorization: `Bearer ${ctx.token}` } }).then((x) => x.json());
    const ext = /\.([a-z0-9]+)$/i.exec(String(r?.name ?? ""))?.[1] ?? "jpg";
    await renomearArquivo(p.id, nomeArquivo(novo_nome, ext), ctx.token);
    await log("mcp.rh.renomear", { de: p.nome, para: novo_nome });
    return texto(`"${p.nome}" agora é "${novo_nome}".`);
  }));

  server.registerTool("rh_definir_andamento", {
    title: "Definir andamento",
    description: 'Muda a etapa de um funcionário no quadro "Andamento": "tirada" (Foto tirada) ou "pronto".',
    inputSchema: z.object({ pessoas: z.array(z.string()).min(1).max(100), etapa: z.enum(["tirada", "pronto"]) }),
    annotations: { idempotentHint: true },
  }, async ({ pessoas, etapa }) => seguro(async () => {
    const ctx = await lerRH();
    const feitos: string[] = [], falhas: string[] = [];
    for (const ref of pessoas) {
      try { const p = acharPessoa(ctx.pessoas, ref); await definirPropriedades(p.id, { etapa }, ctx.token); feitos.push(p.nome); }
      catch (e) { falhas.push(e instanceof Error ? e.message : String(e)); }
    }
    if (feitos.length) await log("mcp.rh.andamento", { etapa, pessoas: feitos });
    return json({ etapa: etapa === "pronto" ? "Pronto" : "Foto tirada", atualizados: feitos, falhas });
  }));

  server.registerTool("rh_criar_setor", {
    title: "Criar setor",
    description: "Cria um novo setor (pasta) na área de funcionários.",
    inputSchema: z.object({ nome: z.string().min(2) }),
  }, async ({ nome }) => seguro(async () => {
    const ctx = await lerRH();
    const limpo = nome.replace(/[_/\\]+/g, " ").trim();
    if (ctx.setores.some((s) => norm(s.nome) === norm(limpo))) return texto(`O setor "${limpo}" já existe.`);
    await criarPasta(limpo, ctx.area.folder_id, ctx.token);
    await sincronizarArea(ctx.token);
    await log("mcp.rh.setor", { nome: limpo });
    return texto(`Setor "${limpo}" criado.`);
  }));

  server.registerTool("rh_adicionar_sem_foto", {
    title: "Cadastrar pessoa sem foto",
    description: 'Coloca uma pessoa na coluna "Falta foto" do quadro Andamento (para o RH lembrar de fotografar).',
    inputSchema: z.object({
      nome: z.string().min(2), setor: z.string().optional(),
      dia: z.number().int().min(1).max(31).optional(), mes: z.number().int().min(1).max(12).optional(),
    }),
  }, async ({ nome, setor, dia, mes }) => seguro(async () => {
    const ctx = await lerRH();
    const s = setor ? acharSetor(ctx, setor) : null;
    const q = await lerQuadro(ctx.area, ctx.token);
    q.pendentes.push({
      id: crypto.randomUUID(), nome, setorId: s && s.id !== ctx.area.folder_id ? s.id : undefined,
      aniversario: dia && mes ? anivDe(dia, mes) : undefined, criado_em: new Date().toISOString(),
    });
    await salvarQuadro(ctx.area, q, ctx.token);
    await log("mcp.rh.sem_foto", { nome, setor: s?.nome });
    return texto(`${nome} adicionado em "Falta foto"${s ? ` (${s.nome})` : ""}.`);
  }));

  server.registerTool("rh_anotacao", {
    title: "Fixar anotação do RH",
    description: "Fixa um lembrete (post-it) no painel da Área RH.",
    inputSchema: z.object({ texto: z.string().min(1).max(500), cor: z.enum(["amarelo", "rosa", "azul", "verde"]).optional() }),
  }, async ({ texto: t, cor }) => seguro(async () => {
    const ctx = await lerRH();
    const q = await lerQuadro(ctx.area, ctx.token);
    q.notas.unshift({ id: crypto.randomUUID(), texto: t, cor: cor ?? "amarelo", autor: "Claude", criado_em: new Date().toISOString() });
    await salvarQuadro(ctx.area, q, ctx.token);
    await log("mcp.rh.anotacao", { texto: t });
    return texto("Anotação fixada no painel do RH.");
  }));

  server.registerTool("rh_sugerir_nomes", {
    title: "Sugerir nomes pelas fotos (reconhecimento facial do site)",
    description:
      "Compara o rosto das fotos SEM NOME (ex.: \"Dsc 7198\", \"Whatsapp Image…\") com as fotos já nomeadas da Área RH, " +
      "usando o reconhecimento facial do próprio site, e sugere quem é cada uma com o grau de confiança. Não altera nada: " +
      "depois de o usuário confirmar, use rh_renomear_pessoa. Também aponta fotos nomeadas que parecem ser a mesma pessoa (duplicadas).",
    inputSchema: z.object({ incluir_duplicadas: z.boolean().optional().describe("Também procurar fotos nomeadas que parecem a mesma pessoa") }),
    annotations: { readOnlyHint: true },
  }, async ({ incluir_duplicadas }) => seguro(async () => {
    const ctx = await lerRH();
    const arquivo = `_desc_${ctx.area.id}.json`;
    type Desc = { fotoId: string; rostos: { descriptor: number[] }[] };
    const dados = (await lerArquivoOculto<Desc[]>(ctx.area.folder_id, arquivo, ctx.token).catch(() => null))
      ?? (await lerArquivoOculto<Desc[]>(process.env.DRIVE_ROOT_FOLDER_ID ?? "", arquivo, ctx.token).catch(() => null));
    if (!dados?.length) {
      return erro("Os rostos das fotos dos funcionários ainda não foram lidos. Peça ao RH/admin para abrir a Área RH e clicar em " +
        "\"Atualizar busca por rosto\" (leva alguns minutos); depois rode esta ferramenta de novo.");
    }
    const rostos = new Map(dados.map((d) => [d.fotoId, d.rostos.map((r) => r.descriptor).filter((v) => Array.isArray(v) && v.length === 128)]));
    const dist = (a: number[], b: number[]) => { let s = 0; for (let i = 0; i < 128; i++) { const x = a[i] - b[i]; s += x * x; } return Math.sqrt(s); };
    const semNome = (n: string) => /^(dsc|img|whatsapp|photo|foto|captura)\b/i.test(norm(n));
    const nomeadas = ctx.pessoas.filter((p) => !semNome(p.nome) && rostos.get(p.id)?.length);
    const nivel = (d: number) => (d < 0.4 ? "alta" : d < 0.48 ? "provável" : d < 0.55 ? "incerta" : null);

    const melhores = (p: PessoaRH, candidatas: PessoaRH[]) => {
      const meus = rostos.get(p.id) ?? [];
      return candidatas.filter((c) => c.id !== p.id).map((c) => {
        let m = Infinity;
        for (const a of meus) for (const b of rostos.get(c.id) ?? []) m = Math.min(m, dist(a, b));
        return { c, d: m };
      }).sort((x, y) => x.d - y.d);
    };

    const sugestoes = ctx.pessoas.filter((p) => semNome(p.nome)).map((p) => {
      const meus = rostos.get(p.id) ?? [];
      if (!meus.length) return { foto: p.nome, id: p.id, setor: p.setor, sugestao: null, motivo: "rosto não lido (atualize a busca por rosto)" };
      const top = melhores(p, nomeadas).slice(0, 3).filter((x) => nivel(x.d));
      return {
        foto: p.nome, id: p.id, setor: p.setor, rostos_na_foto: meus.length,
        sugestao: top[0] ? { nome: top[0].c.nome, confianca: nivel(top[0].d), distancia: +top[0].d.toFixed(3) } : null,
        outras: top.slice(1).map((x) => ({ nome: x.c.nome, confianca: nivel(x.d), distancia: +x.d.toFixed(3) })),
        ...(top.length ? {} : { motivo: "ninguém parecido entre as fotos nomeadas (pode ser pessoa nova)" }),
      };
    });

    const duplicadas: { a: string; b: string; confianca: string | null; distancia: number }[] = [];
    if (incluir_duplicadas) {
      for (let i = 0; i < nomeadas.length; i++) for (let j = i + 1; j < nomeadas.length; j++) {
        let m = Infinity;
        for (const a of rostos.get(nomeadas[i].id)!) for (const b of rostos.get(nomeadas[j].id)!) m = Math.min(m, dist(a, b));
        if (m < 0.4) duplicadas.push({ a: `${nomeadas[i].nome} (${nomeadas[i].setor})`, b: `${nomeadas[j].nome} (${nomeadas[j].setor})`, confianca: nivel(m), distancia: +m.toFixed(3) });
      }
    }
    return json({
      fotos_com_rosto_lido: rostos.size, fotos_sem_nome: sugestoes.length,
      aviso: "Sugestões automáticas — confirme com o usuário antes de renomear (confiança alta < 0,40; provável < 0,48).",
      sugestoes, ...(incluir_duplicadas ? { possiveis_duplicadas: duplicadas } : {}),
    });
  }));

  /* ── Usuários do site ───────────────────────────────────── */
  server.registerTool("usuarios_resumo", {
    title: "Resumo dos usuários",
    description: "Quantos usuários o site tem, quantos cadastraram o rosto, quantos entraram com Google, e os cadastros mais recentes.",
    inputSchema: z.object({}),
    annotations: { readOnlyHint: true },
  }, async () => seguro(async () => {
    const l = await lerPerfis();
    const comRosto = l.filter((p) => (p.descriptors?.length ?? 0) > 0 || (p.descriptor?.length ?? 0) === 128);
    const recentes = [...l].sort((a, b) => (b.criado_em ?? "").localeCompare(a.criado_em ?? "")).slice(0, 10);
    return json({
      total: l.length, com_rosto: comRosto.length,
      google: l.filter((p) => p.origem === "google").length,
      email_ou_celular: l.filter((p) => p.origem !== "google").length,
      banco_sql_ativo: dbAtivo(),
      mais_recentes: recentes.map((p) => ({ nome: p.nome, email: p.email, criado_em: p.criado_em })),
    });
  }));

  server.registerTool("usuarios_buscar", {
    title: "Buscar usuário",
    description: "Procura usuários do site por nome ou e-mail (não devolve selfies nem dados faciais).",
    inputSchema: z.object({ texto: z.string().min(2) }),
    annotations: { readOnlyHint: true },
  }, async ({ texto: t }) => seguro(async () => {
    const alvo = norm(t);
    const l = (await lerPerfis()).filter((p) => norm(p.nome ?? "").includes(alvo) || (p.email ?? "").toLowerCase().includes(t.toLowerCase()));
    return json(l.slice(0, 30).map((p) => ({
      nome: p.nome, email: p.email, origem: p.origem ?? "simples",
      selfies: p.descriptors?.length ?? (p.descriptor ? 1 : 0), favoritos: p.favoritos?.length ?? 0,
      criado_em: p.criado_em, ultimo_login: p.ultimo_login ?? null,
    })));
  }));

  /* ── Banco SQL (somente leitura) ────────────────────────── */
  server.registerTool("sql_consulta", {
    title: "Consulta SQL (só leitura)",
    description: "Roda uma consulta SELECT no banco do site (tabelas: usuarios, usuario_rostos e as de índice facial). Só leitura; até 200 linhas.",
    inputSchema: z.object({ sql: z.string().min(6) }),
    annotations: { readOnlyHint: true },
  }, async ({ sql }) => seguro(async () => {
    if (!dbAtivo()) return erro("O banco SQL ainda não está ligado (falta DATABASE_URL no servidor).");
    await garantirTabelas();
    const c = await pool().connect();
    try {
      await c.query("BEGIN");
      await c.query("SET TRANSACTION READ ONLY");
      await c.query("SET LOCAL statement_timeout = '15s'");
      const r = await c.query(sql);
      await c.query("ROLLBACK");
      const ultimo = Array.isArray(r) ? r[r.length - 1] : r;
      const curto = (v: unknown) => {
        if (typeof v === "string" && v.startsWith("data:image")) return "[imagem]";
        if (Array.isArray(v) && v.length > 20) return `[vetor ${v.length}]`;
        return v;
      };
      const linhas = (ultimo.rows ?? []).slice(0, 200).map((row: Record<string, unknown>) =>
        Object.fromEntries(Object.entries(row).map(([k, v]) => [k, curto(v)])));
      return json({ linhas: ultimo.rowCount ?? linhas.length, resultado: linhas });
    } catch (e) {
      await c.query("ROLLBACK").catch(() => {});
      throw e;
    } finally { c.release(); }
  }));
}

