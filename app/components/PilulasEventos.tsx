"use client";

// Galeria em pílulas: cada evento é uma pílula vertical com ícone; a ativa
// se abre mostrando a capa, o nome e a data. Desktop: passa o mouse.
// Celular: toca para abrir, toca de novo para entrar no evento.
import { useEffect, useState } from "react";
import { AnimatePresence, motion } from "framer-motion";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { ArrowUpRight } from "lucide-react";
import type { EventoItem } from "@/app/api/eventos/route";
import { fmtPeriodo } from "@/app/components/EventTile";

/** Mola com "passadinha" do ponto — dá a sensação elástica ao abrir. */
const MOLA = { type: "spring" as const, stiffness: 170, damping: 13, mass: 0.9 };

/** Cor do mês no selo de data, por categoria. */
const CORES: Record<string, string> = {
  congresso: "#2E7DD1", evento: "#D97706", confraternizacao: "#E5484D", "confraternização": "#E5484D",
};
function iconeDe(cat?: string) {
  return { cor: CORES[(cat ?? "").toLowerCase()] ?? "#12A594" };
}

export default function PilulasEventos({ eventos }: { eventos: EventoItem[] }) {
  const router = useRouter();
  // Celular: 4 pílulas; telas maiores: 6
  // Animações sempre ligadas: no Windows com "efeitos de animação" desligado o navegador pede
  // "reduzir movimento" e o site ficava aos pulos. O cliente quer o site animado.
  const reduzir = false;
  const [limite, setLimite] = useState(6);
  const estreito = limite === 4;
  useEffect(() => {
    const mq = window.matchMedia("(max-width: 640px)");
    const aplicar = () => setLimite(mq.matches ? 4 : 6);
    aplicar();
    mq.addEventListener("change", aplicar);
    return () => mq.removeEventListener("change", aplicar);
  }, []);
  const itens = eventos.filter((e) => e.capa_id).slice(0, limite);
  const [escolhido, setAtivo] = useState(0);
  const ativo = Math.min(escolhido, itens.length - 1);
  if (itens.length < 3) return null;

  return (
    <section>
      <div className="mb-6 flex flex-wrap items-end justify-between gap-3">
        <div>
          <p className="text-xs font-bold uppercase tracking-[0.2em] text-[var(--accent)]">Explore</p>
          <h2 className="font-display mt-1 text-2xl font-extrabold text-[var(--ink)] sm:text-3xl">Momentos que marcaram</h2>
        </div>
        <Link href="/eventos" className="inline-flex items-center gap-1 text-sm font-semibold text-[var(--accent)] hover:underline">
          Todos os eventos <ArrowUpRight size={15} />
        </Link>
      </div>

      <div className="pilulas flex h-[380px] gap-2 sm:h-[460px] sm:gap-3">
        {itens.map((ev, i) => {
          const aberto = i === ativo;
          const { cor } = iconeDe(ev.categoria);
          const d = new Date(`${ev.data.slice(0, 10)}T12:00:00`);
          const dia = String(d.getDate()).padStart(2, "0");
          const mes = d.toLocaleDateString("pt-BR", { month: "short" }).replace(".", "").toUpperCase();
          const palavras = ev.nome.split(" ");
          return (
            <motion.button
              key={ev.id}
              type="button"
              onMouseEnter={() => setAtivo(i)}
              onFocus={() => setAtivo(i)}
              onClick={() => (aberto ? router.push(`/eventos/${ev.id}`) : setAtivo(i))}
              aria-expanded={aberto}
              aria-label={aberto ? `Abrir ${ev.nome}` : `Mostrar ${ev.nome}`}
              // Mola: estica, passa um pouco do ponto e volta (efeito elástico)
              initial={false}
              // Formato fixo (retângulo arredondado): só a largura abre, com a mola
              animate={{ flexGrow: aberto ? (estreito ? 6 : 7) : 1 }}
              transition={reduzir ? { duration: 0 } : { flexGrow: MOLA }}
              style={{ flexBasis: 0, boxShadow: aberto ? "0 30px 60px -30px rgba(6,20,42,.55)" : "0 10px 25px -18px rgba(6,20,42,.5)" }}
              className="group relative h-full min-w-[44px] overflow-hidden rounded-[28px] text-left outline-none focus-visible:ring-4 focus-visible:ring-[var(--accent)]/40"
            >
              <motion.img src={`/api/thumb?id=${ev.capa_id}&sz=800`} alt="" loading="lazy"
                style={{ objectPosition: ev.capa_position ?? "center" }}
                initial={false}
                animate={{ scale: aberto ? 1 : 1.18 }}
                transition={reduzir ? { duration: 0 } : { type: "spring", stiffness: 90, damping: 16 }}
                className="absolute inset-0 h-full w-full object-cover" />
              <div className={`absolute inset-0 transition-colors duration-500 ${aberto ? "bg-gradient-to-t from-black/75 via-black/10 to-transparent" : "bg-[#06142A]/25 group-hover:bg-[#06142A]/10"}`} />

              {/* Selo sempre na mesma altura; centralizado na fechada, à esquerda na aberta (desliza) */}
              <div className={`absolute inset-x-0 bottom-3 flex items-center gap-3 sm:bottom-4 ${aberto ? "justify-start px-3 sm:px-4" : "justify-center px-0"}`}>
                <motion.span
                  layout="position"
                  initial={false}
                  animate={aberto ? { scale: [1, 1.35, 0.9, 1.08, 1], rotate: [0, -14, 8, -3, 0] } : { scale: 1, rotate: 0 }}
                  transition={{ duration: 0.7, ease: "easeOut", layout: MOLA }}
                  title={ev.categoria ?? "Evento"}
                  className="flex h-10 w-10 shrink-0 flex-col items-center justify-center rounded-full leading-none shadow-lg sm:h-12 sm:w-12" style={{ color: "#0B1F3A", backgroundColor: "#fff" }}>
                  {/* Data do evento: dá para saber de quando é mesmo com a pílula fechada */}
                  <span className="font-display text-sm font-extrabold sm:text-base">{dia}</span>
                  <span className="text-[8px] font-bold tracking-wide sm:text-[9px]" style={{ color: cor }}>{mes}</span>
                </motion.span>
                <AnimatePresence>
                  {aberto && (
                    <motion.span key="texto" className="min-w-0 text-white"
                      initial="fora" animate="dentro" exit="fora"
                      variants={{ dentro: { transition: { staggerChildren: 0.05, delayChildren: 0.18 } }, fora: {} }}>
                      <span className="font-display block truncate text-base font-extrabold sm:text-lg">
                        {palavras.map((w, k) => (
                          <motion.span key={k} className="inline-block"
                            variants={{ fora: { opacity: 0, y: 14, filter: "blur(4px)" }, dentro: { opacity: 1, y: 0, filter: "blur(0px)", transition: { type: "spring", stiffness: 260, damping: 18 } } }}>
                            {w}{k < palavras.length - 1 ? "\u00a0" : ""}
                          </motion.span>
                        ))}
                      </span>
                      <motion.span className="block truncate text-xs text-white/80"
                        variants={{ fora: { opacity: 0, y: 8 }, dentro: { opacity: 1, y: 0 } }}>
                        {fmtPeriodo(ev.data, ev.data_fim)} · {(ev.total_fotos ?? 0).toLocaleString("pt-BR")} fotos
                      </motion.span>
                    </motion.span>
                  )}
                </AnimatePresence>
              </div>
            </motion.button>
          );
        })}
      </div>
    </section>
  );
}
