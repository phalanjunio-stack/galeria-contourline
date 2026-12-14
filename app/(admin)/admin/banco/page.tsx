"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import {
  Database, Play, Loader2, Table2, RefreshCw, ShieldAlert, Download, UploadCloud, CheckCircle, AlertTriangle,
} from "lucide-react";

interface Tabela { nome: string; colunas: { nome: string; tipo: string }[]; linhas: number }
interface Status { ativo: boolean; banco?: string; versao?: string; tabelas?: Tabela[]; erro?: string }
interface Resultado { comando?: string; colunas: string[]; linhas: Record<string, unknown>[]; total: number; cortado: boolean; ms: number }

const EXEMPLOS = [
  { nome: "Usuários", sql: "SELECT email, nome, origem, ultimo_login, criado_em\nFROM usuarios\nORDER BY criado_em DESC\nLIMIT 100;" },
  { nome: "Com rosto cadastrado", sql: "SELECT u.email, u.nome, count(r.id) AS selfies\nFROM usuarios u\nJOIN usuario_rostos r ON r.email = u.email\nGROUP BY u.email, u.nome\nORDER BY selfies DESC;" },
  { nome: "Entraram com Google", sql: "SELECT email, nome, ultimo_login\nFROM usuarios\nWHERE origem = 'google'\nORDER BY ultimo_login DESC NULLS LAST;" },
  { nome: "Mais favoritos", sql: "SELECT email, nome, cardinality(favoritos) AS favoritos\nFROM usuarios\nORDER BY favoritos DESC\nLIMIT 20;" },
];

/** Mostra valores longos (selfies em base64, vetores) de forma resumida. */
function celula(v: unknown): string {
  if (v === null || v === undefined) return "—";
  if (typeof v === "string") {
    if (v.startsWith("data:image")) return `[imagem ${Math.round(v.length * 0.75 / 1024)} KB]`;
    return v.length > 120 ? v.slice(0, 120) + "…" : v;
  }
  if (Array.isArray(v)) {
    if (v.length > 12 && v.every((x) => typeof x === "number")) return `[vetor ${v.length} números]`;
    const s = JSON.stringify(v);
    return s.length > 120 ? s.slice(0, 120) + "…" : s;
  }
  if (typeof v === "object") { const s = JSON.stringify(v); return s.length > 120 ? s.slice(0, 120) + "…" : s; }
  return String(v);
}

function baixarCsv(r: Resultado) {
  const esc = (v: unknown) => {
    const s = v === null || v === undefined ? "" : typeof v === "object" ? JSON.stringify(v) : String(v);
    return /[",\n;]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
  };
  const csv = [r.colunas.join(";"), ...r.linhas.map((l) => r.colunas.map((c) => esc(l[c])).join(";"))].join("\n");
  const a = document.createElement("a");
  a.href = URL.createObjectURL(new Blob(["﻿" + csv], { type: "text/csv;charset=utf-8" }));
  a.download = `consulta-${new Date().toISOString().slice(0, 19).replace(/[:T]/g, "-")}.csv`;
  a.click();
}

export default function BancoPage() {
  const [status, setStatus] = useState<Status | null>(null);
  const [sql, setSql] = useState(EXEMPLOS[0].sql);
  const [alterar, setAlterar] = useState(false);
  const [rodando, setRodando] = useState(false);
  const [res, setRes] = useState<Resultado | null>(null);
  const [erro, setErro] = useState("");
  const [pasta, setPasta] = useState("");
  const [importando, setImportando] = useState(false);
  const [msgImport, setMsgImport] = useState<{ ok: boolean; texto: string } | null>(null);
  const editor = useRef<HTMLTextAreaElement>(null);

  const carregar = useCallback(() => {
    fetch("/api/admin/sql").then((r) => r.json()).then(setStatus).catch(() => setStatus({ ativo: false, erro: "Falha ao consultar" }));
  }, []);
  useEffect(() => { const t = setTimeout(carregar, 0); return () => clearTimeout(t); }, [carregar]);

  async function executar() {
    if (!sql.trim() || rodando) return;
    if (alterar && !confirm("Esta consulta pode ALTERAR ou APAGAR dados de verdade. Executar?")) return;
    setRodando(true); setErro(""); setRes(null);
    try {
      const r = await fetch("/api/admin/sql", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ sql, permitirAlterar: alterar }) });
      const d = await r.json();
      if (!r.ok) setErro(d.error ?? "Erro"); else { setRes(d); if (alterar) carregar(); }
    } catch (e) { setErro(String(e)); }
    setRodando(false);
  }

  async function importar() {
    if (!pasta.trim()) return;
    setImportando(true); setMsgImport(null);
    try {
      const r = await fetch("/api/admin/importar-perfis", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ pastaId: pasta }) });
      const d = await r.json();
      setMsgImport(r.ok
        ? { ok: true, texto: `${d.lidos} usuários lidos: ${d.novos} novos e ${d.atualizados} atualizados.` }
        : { ok: false, texto: d.error ?? "Falha ao importar" });
      if (r.ok) carregar();
    } catch (e) { setMsgImport({ ok: false, texto: String(e) }); }
    setImportando(false);
  }

  function usarTabela(t: string) {
    setSql(`SELECT *\nFROM ${t}\nLIMIT 100;`);
    editor.current?.focus();
  }

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="flex items-center gap-2 text-2xl font-bold text-[#0D2B4E]">
            <Database size={22} className="text-[#2E7DD1]" /> Banco SQL
          </h1>
          <p className="mt-0.5 text-sm text-gray-500">
            Usuários, selfies e favoritos ficam aqui. {status?.ativo && status.banco ? `Banco: ${status.banco} · ${status.versao}` : ""}
          </p>
        </div>
        <button onClick={carregar} className="flex h-10 items-center gap-2 rounded-xl border border-gray-200 px-4 text-sm font-semibold text-[#2E7DD1] hover:bg-[#EFF5FF]">
          <RefreshCw size={15} /> Atualizar
        </button>
      </div>

      {status && !status.ativo && (
        <div className="flex items-start gap-3 rounded-2xl border border-amber-200 bg-amber-50 p-4 text-sm text-amber-900">
          <AlertTriangle size={18} className="mt-0.5 shrink-0" />
          <div>
            <p className="font-bold">O banco ainda não está ligado.</p>
            <p className="mt-1">Crie um serviço PostgreSQL no Easypanel e coloque a variável <code className="rounded bg-white px-1">DATABASE_URL</code> no serviço do site. Enquanto isso, os usuários continuam salvos nos arquivos (como antes).</p>
          </div>
        </div>
      )}
      {status?.erro && <div className="rounded-2xl border border-red-200 bg-red-50 p-4 text-sm text-red-700">{status.erro}</div>}

      {status?.ativo && (
        <div className="grid gap-5 lg:grid-cols-[240px_1fr]">
          {/* Tabelas */}
          <aside className="h-fit rounded-2xl border border-gray-100 bg-white p-4 shadow-sm">
            <p className="mb-3 text-xs font-bold uppercase tracking-wide text-gray-400">Tabelas</p>
            <ul className="space-y-1">
              {(status.tabelas ?? []).map((t) => (
                <li key={t.nome}>
                  <button onClick={() => usarTabela(t.nome)} title={t.colunas.map((c) => `${c.nome} (${c.tipo})`).join("\n")}
                    className="flex w-full items-center justify-between gap-2 rounded-lg px-2.5 py-2 text-left text-sm text-[#0D2B4E] hover:bg-[#EFF5FF]">
                    <span className="flex min-w-0 items-center gap-2"><Table2 size={14} className="shrink-0 text-[#2E7DD1]" /><span className="truncate">{t.nome}</span></span>
                    <span className="shrink-0 rounded-full bg-gray-100 px-2 py-0.5 text-[11px] font-bold text-gray-500">{t.linhas}</span>
                  </button>
                </li>
              ))}
            </ul>
            <p className="mt-4 mb-2 text-xs font-bold uppercase tracking-wide text-gray-400">Consultas prontas</p>
            <ul className="space-y-1">
              {EXEMPLOS.map((e) => (
                <li key={e.nome}>
                  <button onClick={() => setSql(e.sql)} className="w-full rounded-lg px-2.5 py-1.5 text-left text-sm text-gray-600 hover:bg-gray-50">{e.nome}</button>
                </li>
              ))}
            </ul>
          </aside>

          {/* Editor + resultado */}
          <section className="min-w-0 space-y-3">
            <div className="overflow-hidden rounded-2xl border border-gray-200 bg-[#0D1B2E] shadow-sm">
              <textarea ref={editor} value={sql} onChange={(e) => setSql(e.target.value)} spellCheck={false}
                onKeyDown={(e) => { if ((e.ctrlKey || e.metaKey) && e.key === "Enter") { e.preventDefault(); executar(); } }}
                className="block h-48 w-full resize-y bg-transparent p-4 font-mono text-[13px] leading-6 text-[#D6E6FF] outline-none placeholder:text-white/30"
                placeholder="SELECT * FROM usuarios LIMIT 100;" />
              <div className="flex flex-wrap items-center justify-between gap-3 border-t border-white/10 bg-white/5 px-4 py-2.5">
                <label className={`flex cursor-pointer items-center gap-2 text-xs font-semibold ${alterar ? "text-amber-300" : "text-white/60"}`}>
                  <input type="checkbox" checked={alterar} onChange={(e) => setAlterar(e.target.checked)} className="accent-amber-400" />
                  <ShieldAlert size={14} /> Permitir alterações (INSERT, UPDATE, DELETE)
                </label>
                <div className="flex items-center gap-3">
                  <span className="hidden text-[11px] text-white/40 sm:inline">Ctrl + Enter</span>
                  <button onClick={executar} disabled={rodando || !sql.trim()}
                    className="flex items-center gap-2 rounded-lg bg-[#2E7DD1] px-4 py-2 text-sm font-bold text-white hover:bg-[#3A8BE0] disabled:opacity-40">
                    {rodando ? <Loader2 size={15} className="animate-spin" /> : <Play size={15} />} Executar
                  </button>
                </div>
              </div>
            </div>

            {erro && <div className="whitespace-pre-wrap rounded-xl border border-red-200 bg-red-50 px-4 py-3 font-mono text-xs text-red-700">{erro}</div>}

            {res && (
              <div className="overflow-hidden rounded-2xl border border-gray-100 bg-white shadow-sm">
                <div className="flex flex-wrap items-center justify-between gap-2 border-b border-gray-100 px-4 py-2.5 text-xs text-gray-500">
                  <span><strong className="text-[#0D2B4E]">{res.comando}</strong> · {res.total} linha(s) · {res.ms} ms{res.cortado ? " · mostrando as primeiras 1000" : ""}</span>
                  {res.colunas.length > 0 && (
                    <button onClick={() => baixarCsv(res)} className="flex items-center gap-1.5 font-semibold text-[#2E7DD1] hover:underline"><Download size={13} /> Baixar CSV</button>
                  )}
                </div>
                {res.colunas.length > 0 ? (
                  <div className="max-h-[60vh] overflow-auto">
                    <table className="w-full text-left text-[13px]">
                      <thead className="sticky top-0 bg-[#F5F9FF] text-xs uppercase tracking-wide text-[#1A4A80]">
                        <tr>{res.colunas.map((c) => <th key={c} className="whitespace-nowrap px-3 py-2 font-bold">{c}</th>)}</tr>
                      </thead>
                      <tbody>
                        {res.linhas.map((l, i) => (
                          <tr key={i} className="border-t border-gray-50 hover:bg-gray-50/70">
                            {res.colunas.map((c) => <td key={c} className="max-w-[320px] truncate whitespace-nowrap px-3 py-2 text-gray-700" title={typeof l[c] === "string" ? String(l[c]).slice(0, 500) : undefined}>{celula(l[c])}</td>)}
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                ) : (
                  <p className="px-4 py-6 text-sm text-gray-500">Comando executado.</p>
                )}
              </div>
            )}
          </section>
        </div>
      )}

      {/* Importar usuários antigos */}
      <section className="rounded-2xl border border-gray-100 bg-white p-5 shadow-sm">
        <h2 className="flex items-center gap-2 text-lg font-bold text-[#0D2B4E]"><UploadCloud size={18} className="text-[#2E7DD1]" /> Importar usuários de uma pasta do Drive</h2>
        <p className="mt-1 mb-4 text-sm text-gray-500">
          Cole o link (ou o ID) da pasta antiga da galeria que tem o arquivo <code>_perfis.json</code>. Os usuários são juntados com os atuais — ninguém é apagado.
          A pasta precisa estar compartilhada com a conta Google do site.
        </p>
        <div className="flex flex-col gap-2 sm:flex-row">
          <input value={pasta} onChange={(e) => setPasta(e.target.value)} placeholder="https://drive.google.com/drive/folders/..."
            className="min-w-0 flex-1 rounded-xl border border-gray-200 px-3 py-2.5 text-sm focus:border-[#2E7DD1] focus:outline-none" />
          <button onClick={importar} disabled={importando || !pasta.trim()}
            className="flex items-center justify-center gap-2 rounded-xl bg-[#2E7DD1] px-5 py-2.5 text-sm font-bold text-white disabled:opacity-40">
            {importando ? <Loader2 size={15} className="animate-spin" /> : <UploadCloud size={15} />} Importar
          </button>
        </div>
        {msgImport && (
          <p className={`mt-3 flex items-center gap-2 text-sm ${msgImport.ok ? "text-emerald-700" : "text-red-600"}`}>
            {msgImport.ok ? <CheckCircle size={15} /> : <AlertTriangle size={15} />} {msgImport.texto}
          </p>
        )}
      </section>
    </div>
  );
}
