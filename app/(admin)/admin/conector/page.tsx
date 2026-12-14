"use client";

import { useEffect, useState } from "react";
import { Bot, Copy, Check, AlertTriangle, ShieldCheck, Eye, EyeOff } from "lucide-react";

const EXEMPLOS = [
  "Quantas pessoas ainda estão em “A organizar” na Área RH?",
  "Coloca a Aline Saraiva e o Vitor Ribeiro no COMERCIAL.",
  "Quem faz aniversário nos próximos 15 dias?",
  "O aniversário da Camila é 12 de março — cadastra pra mim.",
  "Lista todos os eventos de 2026 com o número de fotos.",
  "Fixa um lembrete no painel do RH: fotografar o time novo na sexta.",
  "Quem são as fotos DSC sem nome? Sugere pelo rosto.",
];

const FERRAMENTAS = [
  ["Eventos", "listar eventos, datas, locais e número de fotos"],
  ["Área RH", "resumo, listar pessoas, aniversariantes, mover de setor, aniversário, renomear, andamento, criar setor, pessoas sem foto, anotações e sugerir nomes de fotos sem nome pelo reconhecimento facial do site"],
  ["Usuários", "resumo de cadastros e busca por nome/e-mail (sem selfies nem dados faciais)"],
  ["Banco SQL", "consultas só de leitura (quando o banco estiver ligado)"],
];

export default function ConectorPage() {
  const [dados, setDados] = useState<{ ativo: boolean; url: string | null } | null>(null);
  const [mostrar, setMostrar] = useState(false);
  const [copiado, setCopiado] = useState(false);

  useEffect(() => { fetch("/api/admin/conector").then((r) => r.json()).then(setDados).catch(() => setDados({ ativo: false, url: null })); }, []);

  function copiar() {
    if (!dados?.url) return;
    navigator.clipboard.writeText(dados.url);
    setCopiado(true);
    setTimeout(() => setCopiado(false), 2000);
  }
  const oculto = dados?.url ? dados.url.replace(/\/api\/mcp\/.+$/, "/api/mcp/••••••••••••••••") : "";

  return (
    <div className="max-w-4xl space-y-6">
      <div>
        <h1 className="flex items-center gap-2 text-2xl font-bold text-[#0D2B4E]"><Bot size={22} className="text-[#2E7DD1]" /> Conector IA (MCP)</h1>
        <p className="mt-0.5 text-sm text-gray-500">Conecte o Claude ao site e peça as coisas em conversa: organizar o RH, consultar eventos, aniversariantes…</p>
      </div>

      {dados && !dados.ativo && (
        <div className="flex items-start gap-3 rounded-2xl border border-amber-200 bg-amber-50 p-4 text-sm text-amber-900">
          <AlertTriangle size={18} className="mt-0.5 shrink-0" />
          <p>O conector está desligado. Coloque a variável <code className="rounded bg-white px-1">MCP_CHAVE</code> (uma senha longa, 24+ caracteres) no serviço do site no Easypanel e implante de novo.</p>
        </div>
      )}

      {dados?.ativo && dados.url && (
        <section className="rounded-2xl border border-gray-100 bg-white p-5 shadow-sm">
          <p className="mb-2 text-xs font-bold uppercase tracking-wide text-gray-400">Endereço do conector</p>
          <div className="flex flex-col gap-2 sm:flex-row">
            <code className="min-w-0 flex-1 truncate rounded-xl border border-gray-200 bg-gray-50 px-3 py-2.5 text-sm text-[#0D2B4E]">{mostrar ? dados.url : oculto}</code>
            <div className="flex gap-2">
              <button onClick={() => setMostrar((m) => !m)} className="flex items-center gap-1.5 rounded-xl border border-gray-200 px-3 py-2 text-sm text-gray-600 hover:bg-gray-50">
                {mostrar ? <EyeOff size={15} /> : <Eye size={15} />} {mostrar ? "Esconder" : "Mostrar"}
              </button>
              <button onClick={copiar} className="flex items-center gap-1.5 rounded-xl bg-[#2E7DD1] px-4 py-2 text-sm font-bold text-white hover:bg-[#3A8BE0]">
                {copiado ? <Check size={15} /> : <Copy size={15} />} {copiado ? "Copiado" : "Copiar"}
              </button>
            </div>
          </div>
          <p className="mt-3 flex items-start gap-2 text-xs text-gray-500">
            <ShieldCheck size={14} className="mt-0.5 shrink-0 text-emerald-600" />
            Quem tiver este endereço age como administrador. Não compartilhe. Para trocar, mude a MCP_CHAVE no Easypanel. Tudo o que a IA altera aparece em Atividade.
          </p>
        </section>
      )}

      <section className="grid gap-4 md:grid-cols-3">
        {[
          ["Claude no navegador (claude.ai)", ["Configurações → Conectores", "“Adicionar conector personalizado”", "Nome: Galeria Contourline", "Cole o endereço acima e salve", "Na conversa, ative o conector no botão de ferramentas"]],
          ["Claude Desktop", ["Configurações → Conectores", "“Adicionar conector personalizado”", "Cole o endereço acima", "Reinicie a conversa"]],
          ["Claude Code (terminal)", ["Rode o comando:", "claude mcp add --transport http galeria <endereço>", "Depois peça na conversa"]],
        ].map(([titulo, passos]) => (
          <div key={titulo as string} className="rounded-2xl border border-gray-100 bg-white p-5 shadow-sm">
            <p className="mb-3 font-bold text-[#0D2B4E]">{titulo as string}</p>
            <ol className="list-decimal space-y-1.5 pl-4 text-sm text-gray-600">
              {(passos as string[]).map((p) => <li key={p} className={p.startsWith("claude ") ? "list-none -ml-4 rounded-lg bg-gray-900 px-2.5 py-1.5 font-mono text-xs text-emerald-300" : ""}>{p}</li>)}
            </ol>
          </div>
        ))}
      </section>

      <section className="rounded-2xl border border-gray-100 bg-white p-5 shadow-sm">
        <p className="mb-3 font-bold text-[#0D2B4E]">O que dá para pedir</p>
        <div className="flex flex-wrap gap-2">
          {EXEMPLOS.map((e) => <span key={e} className="rounded-full bg-[#EFF5FF] px-3 py-1.5 text-sm text-[#1A4A80]">“{e}”</span>)}
        </div>
        <ul className="mt-4 space-y-1.5 text-sm text-gray-600">
          {FERRAMENTAS.map(([n, d]) => <li key={n}><strong className="text-[#0D2B4E]">{n}:</strong> {d}</li>)}
        </ul>
      </section>
    </div>
  );
}
