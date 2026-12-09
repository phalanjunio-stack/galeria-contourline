"use client";
import Link from "next/link";
import { Calendar, Camera, Layers, ScanFace, ChevronRight, Sparkles } from "lucide-react";
import type { EventoItem, EventoDia } from "@/app/api/eventos/route";

function fmtData(iso: string) {
  if (!iso) return "";
  try {
    const base = iso.length <= 10 ? `${iso}T12:00:00` : iso;
    return new Date(base).toLocaleDateString("pt-BR", { day: "2-digit", month: "long", year: "numeric" });
  } catch { return iso; }
}

interface Props {
  evento: EventoItem;
  slug: string;
  minhasFotosPorDia?: Record<string, number>;
}

export default function EventoOverview({ evento, slug, minhasFotosPorDia = {} }: Props) {
  const dias = evento.dias ?? [];
  const totalFotos = dias.reduce((s, d) => s + (d.total_fotos ?? 0), 0) || evento.total_fotos;
  const minhasTotal = Object.values(minhasFotosPorDia).reduce((s, n) => s + n, 0);
  // Área de funcionários: cada "dia" é um setor
  const setor = evento.tipo === "funcionarios";

  return (
    <div className="w-full max-w-7xl mx-auto px-4 lg:px-8 py-6">
      {/* Resumo */}
      <div className="grid lg:grid-cols-3 gap-4 mb-8">
        <div className="lg:col-span-2 rounded-2xl border border-[#2E7DD1]/15 bg-white/90 p-4 shadow-sm dark:bg-[#0a1a2f]/80">
          <div className="mb-3 flex items-center justify-between gap-3">
            <div className="flex items-center gap-2">
              <Sparkles size={15} className="text-[#2E7DD1]" />
              <span className="text-[11px] font-bold uppercase tracking-wider text-[#1A4A80] dark:text-[#5BA4E5]">Resumo</span>
            </div>
            <span className="inline-flex items-center gap-1.5 rounded-full bg-emerald-50 px-2.5 py-1 text-[11px] font-bold text-emerald-700">
              <span className="h-1.5 w-1.5 rounded-full bg-emerald-500" />
              IA ativa
            </span>
          </div>
          <div className="grid grid-cols-3 gap-2">
            <ResumoStat value={dias.length.toString()} label={setor ? `setor${dias.length !== 1 ? "es" : ""}` : `dia${dias.length !== 1 ? "s" : ""}`} />
            <ResumoStat value={totalFotos.toLocaleString("pt-BR")} label="fotos" />
            <ResumoStat value={minhasTotal.toString()} label="suas fotos" />
          </div>
        </div>

        {/* Ações */}
        <div className="flex flex-col gap-2.5">
          <Link href={`/eventos/${slug}?view=minhas`}
            className="h-14 rounded-2xl bg-gradient-to-r from-[#2E7DD1] to-[#1A4A80] text-white font-bold text-sm flex items-center justify-center gap-2 shadow-lg hover:opacity-90 transition">
            <ScanFace size={16} /> Buscar minhas fotos no evento inteiro
          </Link>
          <Link href={`/eventos/${slug}?view=todas`}
            className="h-12 rounded-2xl border border-[#2E7DD1]/30 dark:border-[#5BA4E5]/30 text-[#1A4A80] dark:text-[#5BA4E5] font-bold text-sm flex items-center justify-center gap-2 hover:bg-[#EFF5FF] dark:hover:bg-white/5 transition">
            Ver todas as fotos do evento
          </Link>
        </div>
      </div>

      {/* Cards dos dias */}
      <div className="mb-4 inline-flex items-center gap-2 rounded-2xl bg-white/90 px-4 py-2 shadow-sm ring-1 ring-[#2E7DD1]/10 dark:bg-[#0a1a2f]/80">
        <Layers size={18} className="text-[#2E7DD1]" />
        <h2 className="text-xl font-bold text-[#0D2B4E] dark:text-white">{setor ? "Escolha um setor" : "Escolha um dia"}</h2>
      </div>
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
        {dias.map((d, i) => <DiaCard key={d.id} dia={d} ordem={i + 1} slug={slug} minhas={minhasFotosPorDia[d.id]} setor={setor} />)}
      </div>
    </div>
  );
}

function ResumoStat({ value, label }: { value: string; label: string }) {
  return (
    <div className="rounded-xl bg-[#EFF5FF] px-3 py-3 text-center ring-1 ring-[#2E7DD1]/10 dark:bg-white/5">
      <div className="text-xl font-black leading-none text-[#0D2B4E] dark:text-white">{value}</div>
      <div className="mt-1 text-[11px] font-semibold text-gray-500 dark:text-white/55">{label}</div>
    </div>
  );
}

function DiaCard({ dia, ordem, slug, minhas, setor }: { dia: EventoDia; ordem: number; slug: string; minhas?: number; setor?: boolean }) {
  const status = dia.status ?? "disponivel";
  const statusLabel = status === "processando" ? "Processando" : status === "fechado" ? "Fechado" : "Disponível";
  const statusColor = status === "processando" ? "bg-amber-400" : status === "fechado" ? "bg-gray-400" : "bg-emerald-400";

  return (
    <article className="group bg-white dark:bg-[#0a1a2f]/80 border border-[#2E7DD1]/15 dark:border-[#5BA4E5]/15 rounded-2xl overflow-hidden shadow-md hover:shadow-xl transition-all duration-300 hover:-translate-y-0.5">
      {/* Capa clicável — landscape, sem número grande sobreposto */}
      <Link href={`/eventos/${slug}?dia=${dia.id}`} className="block relative aspect-[16/10] bg-gradient-to-br from-[#2E7DD1] to-[#1A4A80] overflow-hidden">
        {dia.capa_id && (
          <img
            src={`/api/thumb?id=${dia.capa_id}&sz=600`}
            alt={dia.titulo}
            style={{ objectPosition: dia.capa_position ?? "center" }}
            className="absolute inset-0 h-full w-full object-cover group-hover:scale-105 transition-transform duration-500"
          />
        )}
        <div className="absolute inset-0 bg-gradient-to-t from-[#0D2B4E]/60 via-transparent to-[#0D2B4E]/10" />
        <span className="absolute bottom-3 left-3 inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-gradient-to-r from-[#2E7DD1] to-[#1A4A80] text-white text-xs font-bold shadow-md">
          {setor ? "Setor" : `Dia ${ordem}`}
        </span>
        <span className={`absolute top-3 right-3 inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-black/40 backdrop-blur text-white text-[10px] font-bold`}>
          <span className={`w-1.5 h-1.5 rounded-full ${statusColor}`} /> {statusLabel}
        </span>
      </Link>

      <div className="p-4 space-y-3">
        <div>
          <h3 className="font-bold text-[#0D2B4E] dark:text-white text-base leading-tight">{dia.titulo}</h3>
          {!setor && (
            <p className="text-xs text-gray-500 dark:text-gray-400 flex items-center gap-1.5 mt-1">
              <Calendar size={11} /> {fmtData(dia.data)}
            </p>
          )}
        </div>
        {dia.descricao && <p className="text-xs text-gray-500 dark:text-gray-400 line-clamp-2">{dia.descricao}</p>}

        <div className="flex items-center gap-4 text-xs">
          <div className="flex items-center gap-1.5 text-[#1A4A80] dark:text-[#5BA4E5] font-semibold">
            <Camera size={12} />
            {(dia.total_fotos ?? 0).toLocaleString("pt-BR")} fotos
          </div>
          {typeof minhas === "number" && minhas > 0 && (
            <div className="flex items-center gap-1.5 text-emerald-600 dark:text-emerald-400 font-semibold">
              <ScanFace size={12} /> {minhas} suas
            </div>
          )}
        </div>

        <div className="grid grid-cols-2 gap-2 pt-1">
          <Link href={`/eventos/${slug}?dia=${dia.id}`}
            className="h-9 rounded-xl border border-gray-200 dark:border-white/10 text-[#0D2B4E] dark:text-white text-xs font-bold flex items-center justify-center gap-1 hover:bg-gray-50 dark:hover:bg-white/5 transition">
            Ver fotos <ChevronRight size={11} />
          </Link>
          <Link href={`/eventos/${slug}?dia=${dia.id}&view=minhas`}
            className="h-9 rounded-xl bg-gradient-to-r from-[#2E7DD1] to-[#1A4A80] text-white text-xs font-bold flex items-center justify-center gap-1 hover:opacity-90 transition shadow">
            <ScanFace size={11} /> Minhas
          </Link>
        </div>
      </div>
    </article>
  );
}
