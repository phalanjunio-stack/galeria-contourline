"use client";
import Image from "next/image";
import { Shield, ScanFace, Search, Sparkles } from "lucide-react";

interface Props {
  progresso?: number; // 0–100
  label?: string;
  /** true = busca por rosto: mostra as 3 etapas (azul → amarelo → verde).
   *  false (padrão) = só abrindo uma página: splash mais simples, sem etapas. */
  etapas?: boolean;
}

// Cada etapa tem a sua cor: azul, amarelo e verde
const STEPS = [
  { icon: Search,    label: "Buscando eventos",  cor: "#3B9BFF" },
  { icon: ScanFace,  label: "Analisando rostos", cor: "#F5C542" },
  { icon: Sparkles,  label: "Encontrando você",  cor: "#34D399" },
];

function rgba(hex: string, a: number) {
  const n = parseInt(hex.slice(1), 16);
  return `rgba(${(n >> 16) & 255},${(n >> 8) & 255},${n & 255},${a})`;
}

function stepFromLabel(label: string, progresso?: number): number {
  if (progresso !== undefined) return progresso < 30 ? 0 : progresso < 80 ? 1 : 2;
  const l = label.toLowerCase();
  if (l.includes("buscan") || l.includes("carregando") || l.includes("evento")) return 0;
  if (l.includes("analis") || l.includes("comparan") || l.includes("ia")) return 1;
  return 2;
}

export default function GaleriaLoading({ progresso, label = "Carregando fotos do evento", etapas = false }: Props) {
  const currentStep = stepFromLabel(label, progresso);

  return (
    <div
      className="fixed inset-0 z-50 flex flex-col items-center justify-center overflow-hidden"
      style={{ background: "linear-gradient(135deg, #020b18 0%, #0D2B4E 55%, #1A4A80 100%)" }}
    >
      {/* Fundo sutil — reflexo de luz */}
      <div className="absolute inset-0 pointer-events-none">
        <div className="absolute top-1/3 left-1/2 -translate-x-1/2 -translate-y-1/2 w-[600px] h-[600px] rounded-full"
          style={{ background: "radial-gradient(circle, rgba(46,125,209,0.12) 0%, transparent 70%)" }} />
      </div>

      <div className="relative flex flex-col items-center gap-10 z-10 px-6 w-full max-w-sm">

        {/* ── Orbital + logo ───────────────────────────────────── */}
        <div className="relative w-44 h-44 flex items-center justify-center">

          {/* Anel externo tracejado */}
          <div className="absolute inset-0 rounded-full border border-dashed border-white/10 animate-spin-slow" />

          {/* Anel interno */}
          <div className="absolute inset-4 rounded-full border border-[#2E7DD1]/25" />

          {/* Ponto brilhante rápido */}
          <div className="absolute inset-0 animate-orbit-fast">
            <div className="absolute top-0 left-1/2 -translate-x-1/2 -translate-y-1/2">
              <div className="w-3.5 h-3.5 rounded-full bg-[#5BA4E5] shadow-[0_0_14px_5px_rgba(91,164,229,0.65)]" />
            </div>
          </div>

          {/* Pontos orbitando devagar */}
          {[0, 72, 144, 216, 288].map((deg, i) => (
            <div key={i} className="absolute inset-0 animate-orbit-slow"
              style={{ animationDelay: `${i * -1.4}s` }}>
              <div
                className="absolute top-0 left-1/2 rounded-full"
                style={{
                  width: i % 2 === 0 ? 8 : 6,
                  height: i % 2 === 0 ? 8 : 6,
                  backgroundColor: i % 2 === 0 ? "rgba(255,255,255,0.85)" : "rgba(91,164,229,0.6)",
                  boxShadow: i % 2 === 0 ? "0 0 6px 2px rgba(255,255,255,0.35)" : "none",
                  transform: `translateX(-50%) translateY(-50%) rotate(${deg}deg) translateY(-78px) rotate(-${deg}deg)`,
                }}
              />
            </div>
          ))}

          {/* Ícone */}
          <div className="relative z-10">
            <Image src="/logos/icon.png" alt="Contourline" width={76} height={76}
              className="brightness-200 drop-shadow-[0_0_18px_rgba(91,164,229,0.55)]" priority />
          </div>
        </div>

        {/* ── Título + label ───────────────────────────────────── */}
        <div className="text-center -mt-2">
          <h2 className="text-white text-2xl font-bold tracking-wide mb-1">
            {etapas ? "Procurando suas fotos" : "Abrindo a galeria"}
          </h2>
          <p className="text-white/45 text-sm">{label}</p>
        </div>

        {/* ── Etapas (só na busca por rosto) ───────────────────── */}
        {etapas && (
          <div className="relative flex w-full">
            {STEPS.map((s, i) => {
              const done   = i < currentStep;
              const active = i === currentStep;
              const aceso  = done || active;
              const Icon   = s.icon;
              const anterior = STEPS[i - 1];
              return (
                <div key={i} className="flex-1 flex flex-col items-center relative">
                  {/* Linha até a etapa anterior — fica ATRÁS dos quadros (z-0) */}
                  {i > 0 && (
                    <div className="absolute z-0 top-[18px] -left-1/2 right-1/2 h-0.5 rounded-full bg-white/10 overflow-hidden">
                      <div className="h-full transition-all duration-700"
                        style={{
                          width: aceso ? "100%" : "0%",
                          background: `linear-gradient(90deg, ${anterior.cor}, ${s.cor})`,
                        }} />
                    </div>
                  )}
                  {/* Quadro — fundo sólido por baixo pra linha não aparecer por dentro */}
                  <div className="relative z-10 w-9 h-9 rounded-xl bg-[#0B2342]">
                    <div className={`w-full h-full rounded-xl flex items-center justify-center border transition-all duration-500 ${active ? "scale-110" : ""}`}
                      style={{
                        background:  aceso ? rgba(s.cor, done ? 0.18 : 0.28) : "rgba(255,255,255,0.05)",
                        borderColor: aceso ? rgba(s.cor, 0.6) : "rgba(255,255,255,0.1)",
                        boxShadow:   active ? `0 0 14px ${rgba(s.cor, 0.5)}` : "none",
                      }}>
                      <Icon size={16} className={active ? "animate-pulse" : ""}
                        style={{ color: aceso ? s.cor : "rgba(255,255,255,0.25)" }} />
                    </div>
                  </div>
                  {/* Label */}
                  <span className="mt-2 text-[10px] font-semibold text-center leading-tight transition-colors"
                    style={{ color: aceso ? s.cor : "rgba(255,255,255,0.2)" }}>
                    {s.label}
                  </span>
                </div>
              );
            })}
          </div>
        )}

        {/* ── Progresso ou dots ────────────────────────────────── */}
        {progresso !== undefined ? (
          <div className="w-full -mt-2">
            <div className="w-full bg-white/[0.08] rounded-full h-1.5 overflow-hidden">
              <div
                className="h-full rounded-full transition-all duration-500 relative overflow-hidden"
                style={{
                  width: `${progresso}%`,
                  background: etapas
                    ? "linear-gradient(90deg, #3B9BFF, #F5C542 50%, #34D399)"
                    : "linear-gradient(90deg, #1A4A80, #2E7DD1, #5BA4E5)",
                  backgroundSize: `${100 / Math.max(progresso, 1) * 100}% 100%`,
                }}
              >
                {/* Shimmer */}
                <div className="absolute inset-0 animate-shimmer"
                  style={{ background: "linear-gradient(90deg, transparent 0%, rgba(255,255,255,0.3) 50%, transparent 100%)", backgroundSize: "200% 100%" }} />
              </div>
            </div>
            <p className="text-xs font-bold text-center mt-2 tabular-nums"
              style={{ color: etapas ? STEPS[currentStep].cor : "#5BA4E5" }}>{progresso}%</p>
          </div>
        ) : etapas ? (
          <div className="flex gap-2 -mt-2">
            {STEPS.concat(STEPS[2]).map((s, i) => (
              <div key={i} className="w-1.5 h-1.5 rounded-full animate-bounce"
                style={{ animationDelay: `${i * 0.15}s`, backgroundColor: s.cor }} />
            ))}
          </div>
        ) : (
          /* Abrindo página: barrinha correndo, sem etapas */
          <div className="relative h-1 w-40 overflow-hidden rounded-full bg-white/[0.08] -mt-2">
            <div className="absolute inset-y-0 w-1/3 rounded-full animate-carregando"
              style={{ background: "linear-gradient(90deg, transparent, #5BA4E5, transparent)" }} />
          </div>
        )}

        {/* ── Rodapé ───────────────────────────────────────────── */}
        <div className="flex items-center gap-1.5 text-white/25 text-[11px] -mt-2">
          <Shield size={12} />
          <span>Seus dados estão protegidos</span>
        </div>
      </div>
    </div>
  );
}
