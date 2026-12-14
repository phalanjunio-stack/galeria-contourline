// /api/admin/sql — editor SQL do painel (só admin).
//   GET  → status do banco + tabelas, colunas e quantidade de linhas
//   POST { sql, permitirAlterar? } → executa. Sem permitirAlterar roda em
//        transação SOMENTE LEITURA (SELECT); com ele, grava de verdade.
import { NextRequest, NextResponse } from "next/server";
import { auth } from "@/auth";
import { dbAtivo, garantirTabelas, pool } from "@/lib/db";
import { registrarAtividade } from "@/lib/atividade";

export const dynamic = "force-dynamic";

const MAX_LINHAS = 1000;

async function admin() {
  const s = await auth();
  return s?.user?.isAdmin ? s : null;
}

export async function GET() {
  if (!(await admin())) return NextResponse.json({ error: "Acesso negado" }, { status: 403 });
  if (!dbAtivo()) return NextResponse.json({ ativo: false });
  try {
    await garantirTabelas();
    const cols = await pool().query(`
      SELECT c.table_name AS tabela, c.column_name AS coluna, c.data_type AS tipo
      FROM information_schema.columns c
      JOIN information_schema.tables t ON t.table_name = c.table_name AND t.table_schema = c.table_schema
      WHERE c.table_schema = 'public' AND t.table_type = 'BASE TABLE'
      ORDER BY c.table_name, c.ordinal_position`);
    const tabelas = new Map<string, { nome: string; colunas: { nome: string; tipo: string }[]; linhas: number }>();
    for (const r of cols.rows) {
      if (!tabelas.has(r.tabela)) tabelas.set(r.tabela, { nome: r.tabela, colunas: [], linhas: 0 });
      tabelas.get(r.tabela)!.colunas.push({ nome: r.coluna, tipo: r.tipo });
    }
    for (const t of tabelas.values()) {
      const r = await pool().query(`SELECT count(*)::int AS n FROM "${t.nome.replace(/"/g, '""')}"`);
      t.linhas = r.rows[0].n;
    }
    const v = await pool().query("SELECT current_database() AS banco, version() AS versao");
    return NextResponse.json({ ativo: true, banco: v.rows[0].banco, versao: String(v.rows[0].versao).split(" on ")[0], tabelas: [...tabelas.values()] });
  } catch (e) {
    return NextResponse.json({ ativo: true, erro: String(e instanceof Error ? e.message : e) }, { status: 500 });
  }
}

export async function POST(req: NextRequest) {
  const sessao = await admin();
  if (!sessao) return NextResponse.json({ error: "Acesso negado" }, { status: 403 });
  if (!dbAtivo()) return NextResponse.json({ error: "Banco não configurado (falta DATABASE_URL)." }, { status: 400 });

  const body = await req.json().catch(() => ({}));
  const sql = String(body.sql ?? "").trim();
  const permitirAlterar = body.permitirAlterar === true;
  if (!sql) return NextResponse.json({ error: "Escreva uma consulta." }, { status: 400 });

  await garantirTabelas();
  const c = await pool().connect();
  const inicio = Date.now();
  try {
    await c.query("BEGIN");
    if (!permitirAlterar) await c.query("SET TRANSACTION READ ONLY");
    await c.query("SET LOCAL statement_timeout = '20s'");
    const r = await c.query(sql);
    await c.query(permitirAlterar ? "COMMIT" : "ROLLBACK");
    // Várias instruções → o pg devolve uma lista; mostramos a última que trouxe linhas
    const lista = Array.isArray(r) ? r : [r];
    const ultimo = [...lista].reverse().find((x) => x.fields?.length) ?? lista[lista.length - 1];
    const linhas = (ultimo.rows ?? []) as Record<string, unknown>[];
    if (permitirAlterar) {
      await registrarAtividade({
        tipo: "banco.alterado", email: sessao.user?.email ?? "", nome: sessao.user?.name ?? "",
        detalhes: { sql: sql.slice(0, 500), linhas: ultimo.rowCount ?? 0 },
      }).catch(() => {});
    }
    return NextResponse.json({
      comando: ultimo.command,
      colunas: (ultimo.fields ?? []).map((f: { name: string }) => f.name),
      linhas: linhas.slice(0, MAX_LINHAS),
      total: ultimo.rowCount ?? linhas.length,
      cortado: linhas.length > MAX_LINHAS,
      ms: Date.now() - inicio,
    });
  } catch (e) {
    await c.query("ROLLBACK").catch(() => {});
    const msg = e instanceof Error ? e.message : String(e);
    const dica = /read-only transaction/i.test(msg)
      ? " — esta consulta altera dados. Marque “Permitir alterações” para executar."
      : "";
    return NextResponse.json({ error: msg + dica }, { status: 400 });
  } finally {
    c.release();
  }
}
