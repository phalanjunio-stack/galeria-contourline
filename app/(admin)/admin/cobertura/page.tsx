"use client";
import { useEffect, useState } from "react";
import Link from "next/link";
import {
  Target, Loader2, RefreshCw, AlertTriangle, CheckCircle2,
  ScanFace, UserX, Users, Images, ArrowRight, CameraOff,
} from "lucide-react";
import type { CoberturaEvento, CoberturaPerfil } from "@/app/api/admin/cobertura/route";

interface Resumo {
  eventosTotal: number;
  eventosIndexados: number;
  eventosPendentes: number;
  perfisTotal: number;
  perfisSemFoto: number;
  perfisSemSelfie: number;
  fotosComRosto: number;
  fotosAtribuidas: number;
  fotosSemDono: number;
  pctCobertura: number;
}

interface Dados {
  eventos: CoberturaEvento[];
  perfis: CoberturaPerfil[];
  resumo: Resumo;
}

function fmt(n: number) {
  return n.toLocaleString("pt-BR");
}

function fmtData(iso: string | null) {
  if (!iso) return "nunca";
  return new Date(iso).toLocaleDateString("pt-BR", { day: "2-digit", month: "short", year: "numeric" });
}

/** Barra de cobertura: quanto das fotos com rosto chegou em alguém. */
function Barra({ pct }: { pct: number }) {
  const cor = pct >= 60 ? "bg-emerald-500" : pct >= 30 ? "bg-amber-500" : "bg-red-500";
  return (
    <div className="h-2 w-full overflow-hidden rounded-full bg-gray-100">
      <div className={`h-full rounded-full transition-all ${cor}`} style={{ width: `${Math.min(100, pct)}%` }} />
    </div>
  );
}

export default function AdminCoberturaPage() {
  const [dados, setDados] = useState<Dados | null>(null);
  const [carregando, setCarregando] = useState(true);
  const [erro, setErro] = useState("");

  function carregar() {
    setCarregando(true);
    setErro("");
    fetch("/api/admin/cobertura", { cache: "no-store" })
      .then((r) => (r.ok ? r.json() : Promise.reject(new Error("Falha ao carregar"))))
      .then(setDados)
      .catch((e) => setErro(e instanceof Error ? e.message : String(e)))
      .finally(() => setCarregando(false));
  }

  useEffect(() => {
    const id = window.setTimeout(carregar, 0);
    return () => window.clearTimeout(id);
  }, []);

  if (carregando) {
    return (
      <div className="flex items-center justify-center gap-2 py-24 text-[#2E7DD1]">
        <Loader2 size={20} className="animate-spin" />
        <span className="text-sm font-medium">Analisando a indexação...</span>
      </div>
    );
  }

  if (erro || !dados) {
    return (
      <div className="flex flex-col items-center gap-3 py-24 text-center">
        <AlertTriangle size={32} className="text-red-400" />
        <p className="text-sm text-gray-500">{erro || "Sem dados"}</p>
        <button onClick={carregar} className="rounded-xl border border-gray-200 px-4 py-2 text-sm font-semibold text-[#2E7DD1]">
          Tentar de novo
        </button>
      </div>
    );
  }

  const { eventos, perfis, resumo } = dados;
  const pendentes = eventos.filter((e) => e.reconhecimentoFacial && !e.indexado);
  const semFoto = perfis.filter((p) => p.totalFotos === 0);

  return (
    <div>
      <div className="mb-6 flex flex-wrap items-start justify-between gap-3">
        <div>
          <h1 className="flex items-center gap-2 text-2xl font-bold text-[#0D2B4E]">
            <Target size={24} className="text-[#2E7DD1]" /> Cobertura
          </h1>
          <p className="mt-1 text-sm text-gray-500">
            Quanto das fotos realmente chega até as pessoas — e quem ficou sem nada.
          </p>
        </div>
        <button
          onClick={carregar}
          className="flex h-10 items-center gap-2 rounded-xl border border-gray-200 px-4 text-sm font-semibold text-[#2E7DD1] transition hover:bg-[#EFF5FF]"
        >
          <RefreshCw size={14} /> Atualizar
        </button>
      </div>

      {/* ── O número que importa ── */}
      <div className="mb-6 rounded-2xl border border-gray-100 bg-white p-6 shadow-sm">
        <div className="flex flex-wrap items-end justify-between gap-4">
          <div>
            <p className="text-xs font-bold uppercase tracking-wider text-gray-400">Taxa de entrega</p>
            <p className="mt-1 text-4xl font-black text-[#0D2B4E]">{resumo.pctCobertura}%</p>
            <p className="mt-1 text-sm text-gray-500">
              {fmt(resumo.fotosAtribuidas)} de {fmt(resumo.fotosComRosto)} fotos com rosto chegaram a alguém
            </p>
          </div>
          <div className="text-right">
            <p className="text-3xl font-black text-red-500">{fmt(resumo.fotosSemDono)}</p>
            <p className="text-sm text-gray-500">fotos com rosto sem dono</p>
          </div>
        </div>
        <div className="mt-4">
          <Barra pct={resumo.pctCobertura} />
        </div>
        <p className="mt-3 text-xs text-gray-400">
          Rosto detectado mas não reconhecido = alguém apareceu na foto e não tem cadastro, ou a
          selfie não bateu. É aqui que mora o &quot;acessei e não achei minhas fotos&quot;.
        </p>
      </div>

      {/* ── Alertas acionáveis ── */}
      <div className="mb-6 grid gap-4 md:grid-cols-3">
        <div className="rounded-2xl border border-gray-100 bg-white p-5 shadow-sm">
          <div className="mb-2 flex items-center gap-2">
            <CameraOff size={16} className={pendentes.length ? "text-amber-500" : "text-emerald-500"} />
            <p className="text-sm font-bold text-[#0D2B4E]">Eventos não indexados</p>
          </div>
          <p className="text-3xl font-black text-[#0D2B4E]">{pendentes.length}</p>
          {pendentes.length > 0 ? (
            <>
              <p className="mt-1 text-xs text-gray-500">
                {pendentes.map((e) => e.nome).join(" · ")}
              </p>
              <Link
                href="/admin/reconhecimento"
                className="mt-3 inline-flex items-center gap-1.5 rounded-xl bg-amber-500 px-3 py-1.5 text-xs font-bold text-white transition hover:bg-amber-600"
              >
                Indexar agora <ArrowRight size={12} />
              </Link>
            </>
          ) : (
            <p className="mt-1 text-xs text-emerald-600">Todos os eventos com IA já foram processados.</p>
          )}
        </div>

        <div className="rounded-2xl border border-gray-100 bg-white p-5 shadow-sm">
          <div className="mb-2 flex items-center gap-2">
            <UserX size={16} className={resumo.perfisSemFoto ? "text-red-500" : "text-emerald-500"} />
            <p className="text-sm font-bold text-[#0D2B4E]">Cadastrados sem nenhuma foto</p>
          </div>
          <p className="text-3xl font-black text-[#0D2B4E]">{resumo.perfisSemFoto}</p>
          <p className="mt-1 text-xs text-gray-500">
            de {resumo.perfisTotal} perfis. Cadastraram o rosto e saíram de mãos vazias.
          </p>
        </div>

        <div className="rounded-2xl border border-gray-100 bg-white p-5 shadow-sm">
          <div className="mb-2 flex items-center gap-2">
            <ScanFace size={16} className={resumo.perfisSemSelfie ? "text-amber-500" : "text-emerald-500"} />
            <p className="text-sm font-bold text-[#0D2B4E]">Perfis sem selfie</p>
          </div>
          <p className="text-3xl font-black text-[#0D2B4E]">{resumo.perfisSemSelfie}</p>
          <p className="mt-1 text-xs text-gray-500">
            Sem descritor facial, a busca nunca encontra essas pessoas.
          </p>
        </div>
      </div>

      {/* ── Por evento ── */}
      <div className="mb-6 overflow-hidden rounded-2xl border border-gray-100 bg-white shadow-sm">
        <div className="flex items-center gap-2 border-b border-gray-100 px-5 py-4">
          <Images size={16} className="text-[#2E7DD1]" />
          <h2 className="font-bold text-[#0D2B4E]">Cobertura por evento</h2>
        </div>

        <div className="divide-y divide-gray-50">
          {eventos.map((e) => {
            const pct = e.fotosComRosto > 0 ? Math.round((e.fotosAtribuidas / e.fotosComRosto) * 100) : 0;
            return (
              <div key={e.id} className="px-5 py-4">
                <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    {e.indexado
                      ? <CheckCircle2 size={15} className="shrink-0 text-emerald-500" />
                      : <AlertTriangle size={15} className="shrink-0 text-amber-500" />}
                    <span className="font-semibold text-[#0D2B4E]">{e.nome}</span>
                    {!e.indexado && (
                      <span className="rounded-full bg-amber-50 px-2 py-0.5 text-[10px] font-bold uppercase text-amber-600">
                        não indexado
                      </span>
                    )}
                  </div>
                  <span className="text-sm font-bold text-[#0D2B4E]">{pct}%</span>
                </div>

                <Barra pct={pct} />

                <div className="mt-2.5 flex flex-wrap gap-x-5 gap-y-1 text-xs text-gray-500">
                  <span>{fmt(e.totalFotos)} fotos no Drive</span>
                  <span>{fmt(e.fotosIndexadas)} indexadas</span>
                  <span>{fmt(e.fotosComRosto)} com rosto</span>
                  <span className="font-semibold text-emerald-600">{fmt(e.fotosAtribuidas)} entregues</span>
                  {e.fotosSemDono > 0 && (
                    <span className="font-semibold text-red-500">{fmt(e.fotosSemDono)} sem dono</span>
                  )}
                  {e.pessoasDistintas > 0 && (
                    <span>
                      {e.pessoasDistintas} pessoas distintas
                      {e.pessoasUmaFoto > 0 && ` (${e.pessoasUmaFoto} em 1 foto só)`}
                    </span>
                  )}
                  <span className="text-gray-400">indexado em {fmtData(e.processadoEm)}</span>
                </div>

                {e.indexado && e.pessoasDistintas > e.usuariosEncontrados && (
                  <p className="mt-2 text-xs text-[#1A4A80]">
                    A IA separou <strong>{e.pessoasDistintas}</strong> pessoas diferentes neste evento,
                    mas só <strong>{e.usuariosEncontrados}</strong> têm cadastro. As outras{" "}
                    {e.pessoasDistintas - e.usuariosEncontrados} estão nas fotos sem conseguir se achar.
                  </p>
                )}
              </div>
            );
          })}
        </div>
      </div>

      {/* ── Quem saiu sem nada ── */}
      <div className="overflow-hidden rounded-2xl border border-gray-100 bg-white shadow-sm">
        <div className="flex items-center gap-2 border-b border-gray-100 px-5 py-4">
          <Users size={16} className="text-[#2E7DD1]" />
          <h2 className="font-bold text-[#0D2B4E]">Pessoas cadastradas</h2>
          <span className="text-xs text-gray-400">menos fotos primeiro</span>
        </div>

        {perfis.length === 0 ? (
          <p className="py-10 text-center text-sm text-gray-400">Nenhum perfil cadastrado</p>
        ) : (
          <div className="divide-y divide-gray-50">
            {perfis.map((p) => (
              <div key={p.email || p.nome} className="flex items-center gap-3 px-5 py-3">
                <div className="min-w-0 flex-1">
                  <p className="truncate text-sm font-semibold text-[#0D2B4E]">{p.nome}</p>
                  <p className="truncate text-xs text-gray-400">{p.email}</p>
                </div>

                <div className="hidden shrink-0 text-right sm:block">
                  <p className="text-xs text-gray-400">
                    {p.selfies === 0
                      ? <span className="font-semibold text-amber-600">sem selfie</span>
                      : `${p.selfies} selfie${p.selfies > 1 ? "s" : ""}`}
                  </p>
                  {p.eventos.length > 0 && (
                    <p className="max-w-[200px] truncate text-xs text-gray-400">{p.eventos.join(", ")}</p>
                  )}
                </div>

                <div className="w-20 shrink-0 text-right">
                  {p.totalFotos === 0 ? (
                    <span className="rounded-full bg-red-50 px-2.5 py-1 text-xs font-bold text-red-600">
                      0 fotos
                    </span>
                  ) : (
                    <span className="text-sm font-bold text-[#0D2B4E]">{fmt(p.totalFotos)}</span>
                  )}
                </div>
              </div>
            ))}
          </div>
        )}

        {semFoto.length > 0 && (
          <div className="border-t border-gray-100 bg-[#EFF5FF]/50 px-5 py-3">
            <p className="text-xs text-[#1A4A80]">
              <strong>{semFoto.length} pessoa{semFoto.length > 1 ? "s" : ""}</strong> cadastrou o rosto e
              não recebeu nenhuma foto. Confira se a selfie tem qualidade e se os eventos em que
              estiveram já foram indexados.
            </p>
          </div>
        )}
      </div>
    </div>
  );
}
