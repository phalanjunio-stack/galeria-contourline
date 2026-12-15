"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { History, Check, Loader2, ExternalLink } from "lucide-react";

interface Dados { anos: { ano: number; eventos: string[] }[]; historias: Record<string, string>; limite: number }

export default function TunelAdminPage() {
  const [dados, setDados] = useState<Dados | null>(null);
  const [textos, setTextos] = useState<Record<string, string>>({});
  const [salvando, setSalvando] = useState<number | null>(null);
  const [salvo, setSalvo] = useState<number | null>(null);
  const [erro, setErro] = useState("");

  useEffect(() => {
    fetch("/api/admin/tunel").then((r) => r.json()).then((j) => {
      if (j.error) { setErro(j.error); return; }
      setDados(j);
      setTextos(j.historias ?? {});
    }).catch(() => setErro("Não consegui carregar."));
  }, []);

  async function salvar(ano: number) {
    setSalvando(ano); setErro("");
    const r = await fetch("/api/admin/tunel", {
      method: "POST", headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ ano, texto: textos[String(ano)] ?? "" }),
    }).then((x) => x.json()).catch(() => ({ error: "Falha ao salvar" }));
    setSalvando(null);
    if (r.error) { setErro(r.error); return; }
    setDados((d) => (d ? { ...d, historias: r.historias } : d));
    setSalvo(ano); setTimeout(() => setSalvo(null), 2000);
  }

  return (
    <div className="max-w-4xl space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="flex items-center gap-2 text-2xl font-bold text-[#0D2B4E]"><History size={22} className="text-[#2E7DD1]" /> Túnel do Tempo</h1>
          <p className="mt-0.5 text-sm text-gray-500">Escreva um texto curto contando a história de cada ano. Ele aparece no capítulo do ano, depois do túnel. Ano sem texto mostra só as fotos.</p>
        </div>
        <Link href="/tunel" target="_blank" className="inline-flex items-center gap-1.5 rounded-xl border border-gray-200 px-3 py-2 text-sm text-gray-600 hover:bg-gray-50">
          Ver o túnel <ExternalLink size={14} />
        </Link>
      </div>

      {erro && <p className="rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">{erro}</p>}
      {!dados && !erro && <p className="flex items-center gap-2 text-sm text-gray-500"><Loader2 size={15} className="animate-spin" /> Carregando os anos…</p>}

      {dados?.anos.map((a) => {
        const chave = String(a.ano);
        const texto = textos[chave] ?? "";
        const mudou = texto.trim() !== (dados.historias[chave] ?? "");
        return (
          <section key={a.ano} className="rounded-2xl border border-gray-100 bg-white p-5 shadow-sm">
            <div className="flex items-baseline justify-between gap-3">
              <h2 className="text-xl font-extrabold text-[#0D2B4E]">{a.ano}</h2>
              <span className="text-xs text-gray-400">{texto.length}/{dados.limite}</span>
            </div>
            <p className="mt-1 line-clamp-2 text-xs text-gray-400">{a.eventos.join(" · ")}</p>
            <textarea value={texto} maxLength={dados.limite} rows={4}
              onChange={(e) => setTextos((t) => ({ ...t, [chave]: e.target.value }))}
              placeholder={`Ex.: Em ${a.ano} a Contourline…`}
              className="mt-3 w-full resize-y rounded-xl border border-gray-200 px-3 py-2.5 text-sm text-[#0D2B4E] outline-none focus:border-[#2E7DD1]" />
            <div className="mt-2 flex justify-end">
              <button onClick={() => salvar(a.ano)} disabled={!mudou || salvando === a.ano}
                className="inline-flex items-center gap-1.5 rounded-xl bg-[#0D2B4E] px-4 py-2 text-sm font-semibold text-white disabled:opacity-40">
                {salvando === a.ano ? <Loader2 size={14} className="animate-spin" /> : salvo === a.ano ? <Check size={14} /> : null}
                {salvo === a.ano ? "Salvo" : "Salvar"}
              </button>
            </div>
          </section>
        );
      })}
    </div>
  );
}
