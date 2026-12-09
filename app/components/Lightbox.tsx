"use client";
import { useEffect, useCallback, useRef, useState } from "react";
import { X, Download, Share2, Heart, ChevronLeft, ChevronRight, Check, Images } from "lucide-react";
import { motion, AnimatePresence } from "framer-motion";
import { compartilharFoto } from "@/lib/compartilhar";
import { playSound } from "@/lib/sounds";

interface Props {
  fotos: { id: string; name: string }[];
  index: number;
  favoritos: Set<string>;
  nomeEvento?: string;
  onClose: () => void;
  onPrev: () => void;
  onNext: () => void;
  onToggleFav: (id: string) => void;
  /** Pula direto pra uma foto (fita de miniaturas). Sem isso, a fita anda de um em um. */
  onJump?: (index: number) => void;
}

function fullUrl(id: string) {
  return `/api/thumb?id=${id}&sz=original`;
}
function downloadUrl(id: string) {
  return `/api/download?id=${id}`;
}

/** Quantas miniaturas de cada lado da atual a fita renderiza. */
const FITA_RAIO = 7;

export default function Lightbox({
  fotos, index, favoritos, nomeEvento, onClose, onPrev, onNext, onToggleFav, onJump,
}: Props) {
  const foto = fotos[index];
  const fav = favoritos.has(foto.id);

  const [shareToast, setShareToast] = useState<string | null>(null);
  const [dir, setDir] = useState<1 | -1>(1);
  const fitaRef = useRef<HTMLDivElement>(null);
  const ativaRef = useRef<HTMLButtonElement>(null);

  const irPara = useCallback((alvo: number) => {
    if (alvo === index || alvo < 0 || alvo >= fotos.length) return;
    setDir(alvo > index ? 1 : -1);
    playSound("whoosh");
    if (onJump) { onJump(alvo); return; }
    // Sem onJump, avança um passo na direção certa.
    if (alvo > index) onNext(); else onPrev();
  }, [index, fotos.length, onJump, onNext, onPrev]);

  const handleKey = useCallback((e: KeyboardEvent) => {
    if (e.key === "Escape") { playSound("close"); onClose(); }
    if (e.key === "ArrowLeft") { setDir(-1); playSound("whoosh"); onPrev(); }
    if (e.key === "ArrowRight") { setDir(1); playSound("whoosh"); onNext(); }
  }, [onClose, onPrev, onNext]);

  useEffect(() => {
    playSound("open");
    document.addEventListener("keydown", handleKey);
    document.body.style.overflow = "hidden";
    return () => {
      document.removeEventListener("keydown", handleKey);
      document.body.style.overflow = "";
    };
  }, [handleKey]);

  // Mantém a miniatura ativa centralizada na fita
  useEffect(() => {
    ativaRef.current?.scrollIntoView({ behavior: "smooth", block: "nearest", inline: "center" });
  }, [index]);

  function handleClose() { playSound("close"); onClose(); }
  function handlePrev() { setDir(-1); playSound("whoosh"); onPrev(); }
  function handleNext() { setDir(1); playSound("whoosh"); onNext(); }
  function handleFav() { playSound("snap"); onToggleFav(foto.id); }

  async function compartilhar() {
    const r = await compartilharFoto({ fotoId: foto.id, nomeEvento });
    if (r.ok) {
      playSound("ding");
      const msg = r.canal === "clipboard" ? "Link copiado!"
        : r.canal === "whatsapp" ? "Abrindo WhatsApp..."
        : "Compartilhado!";
      setShareToast(msg);
      setTimeout(() => setShareToast(null), 2200);
    }
  }

  const inicioFita = Math.max(0, index - FITA_RAIO);
  const fita = fotos.slice(inicioFita, index + FITA_RAIO + 1);

  const botaoTopbar =
    "flex h-10 w-10 items-center justify-center rounded-2xl border border-white/10 " +
    "bg-white/[0.07] text-white/70 backdrop-blur-xl transition-all duration-200 " +
    "hover:border-white/25 hover:bg-white/15 hover:text-white";

  return (
    <motion.div
      className="fixed inset-0 z-50 flex flex-col overflow-hidden bg-[#05060f]"
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      exit={{ opacity: 0 }}
      transition={{ duration: 0.22 }}
      onClick={handleClose}
    >
      {/* ── Fundo imersivo: a própria foto, estourada e desfocada ── */}
      <AnimatePresence mode="wait">
        <motion.div
          key={`bg-${foto.id}`}
          className="pointer-events-none absolute inset-0"
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: 0.6 }}
          aria-hidden
        >
          <img
            src={`/api/thumb?id=${foto.id}&sz=600`}
            alt=""
            className="h-full w-full scale-125 object-cover opacity-40 blur-3xl saturate-150"
          />
        </motion.div>
      </AnimatePresence>
      {/* Vinheta: escurece bordas e centro-topo pra UI ficar legível */}
      <div className="pointer-events-none absolute inset-0 bg-[radial-gradient(ellipse_70%_60%_at_50%_45%,transparent_0%,rgba(5,6,15,0.75)_75%,#05060f_100%)]" />
      <div className="pointer-events-none absolute inset-x-0 top-0 h-32 bg-gradient-to-b from-[#05060f] via-[#05060f]/70 to-transparent" />

      {/* ── Topbar ── */}
      <div
        className="relative z-20 flex shrink-0 items-center gap-4 px-4 py-4 sm:px-6"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex min-w-0 items-center gap-3">
          <div className="hidden h-11 w-11 shrink-0 items-center justify-center rounded-2xl border border-white/10 bg-white/[0.07] backdrop-blur-xl sm:flex">
            <Images size={19} className="text-[#7DB9F0]" />
          </div>
          <div className="min-w-0">
            <p className="truncate text-sm font-semibold text-white">{nomeEvento ?? "Galeria"}</p>
            <p className="truncate text-xs text-white/45">{foto.name}</p>
          </div>
        </div>

        <div className="ml-auto flex items-center gap-2">
          <span className="mr-1 hidden border-r border-white/10 pr-4 text-xs tabular-nums text-white/45 sm:inline">
            {index + 1} / {fotos.length}
          </span>

          <motion.button
            whileTap={{ scale: 0.85 }}
            onClick={handleFav}
            aria-label={fav ? "Remover dos favoritos" : "Adicionar aos favoritos"}
            className={fav
              ? "flex h-10 w-10 items-center justify-center rounded-2xl border border-red-400/40 bg-red-500 text-white shadow-[0_0_18px_rgba(239,68,68,0.45)] transition-all"
              : `${botaoTopbar} hover:border-red-400/40 hover:bg-red-500/80`}
          >
            <Heart size={17} fill={fav ? "white" : "none"} />
          </motion.button>

          <motion.button whileTap={{ scale: 0.9 }} onClick={compartilhar}
            aria-label="Compartilhar foto" className={botaoTopbar}>
            <Share2 size={17} />
          </motion.button>

          <motion.a
            whileTap={{ scale: 0.9 }}
            href={downloadUrl(foto.id)}
            target="_blank"
            rel="noopener noreferrer"
            aria-label="Baixar foto"
            onClick={() => playSound("tap")}
            className={`${botaoTopbar} hover:border-[#2E7DD1]/50 hover:bg-[#2E7DD1]/50`}
          >
            <Download size={17} />
          </motion.a>

          <motion.button whileTap={{ scale: 0.9 }} onClick={handleClose}
            aria-label="Fechar" className={`${botaoTopbar} hover:border-red-400/40 hover:bg-red-500`}>
            <X size={17} />
          </motion.button>
        </div>
      </div>

      {/* ── Palco ── */}
      <div
        className="relative z-10 flex min-h-0 flex-1 items-center justify-center px-4 sm:px-20"
        onClick={(e) => e.stopPropagation()}
      >
        {index > 0 && (
          <motion.button
            whileHover={{ scale: 1.1 }}
            whileTap={{ scale: 0.94 }}
            onClick={handlePrev}
            onHoverStart={() => playSound("hover")}
            aria-label="Foto anterior"
            className="absolute left-2 z-20 flex h-12 w-12 items-center justify-center rounded-full border border-white/25
              bg-white/[0.06] text-white backdrop-blur-xl transition-colors hover:border-[#7DB9F0]/70
              hover:bg-white/15 hover:shadow-[0_0_24px_rgba(125,185,240,0.45)] sm:left-6"
          >
            <ChevronLeft size={24} />
          </motion.button>
        )}

        <AnimatePresence mode="wait" custom={dir}>
          <motion.div
            key={foto.id}
            custom={dir}
            initial={{ opacity: 0, x: dir * 50, scale: 0.97 }}
            animate={{ opacity: 1, x: 0, scale: 1 }}
            exit={{ opacity: 0, x: dir * -50, scale: 0.97 }}
            transition={{ duration: 0.24, ease: [0.22, 1, 0.36, 1] }}
            className="glow-active relative flex max-h-full items-center justify-center rounded-[22px]"
          >
            <img
              src={fullUrl(foto.id)}
              alt={foto.name}
              className="max-h-full max-w-full select-none rounded-[22px] object-contain shadow-[0_24px_70px_rgba(0,0,0,0.7)]"
              style={{ maxHeight: "calc(100vh - 230px)" }}
            />
            <img
              src="/logos/logo.png"
              alt=""
              aria-hidden
              style={{ filter: "invert(1)", mixBlendMode: "screen", opacity: 0.45 }}
              className="pointer-events-none absolute bottom-3 left-1/2 h-6 w-auto -translate-x-1/2 select-none object-contain"
            />
          </motion.div>
        </AnimatePresence>

        {index < fotos.length - 1 && (
          <motion.button
            whileHover={{ scale: 1.1 }}
            whileTap={{ scale: 0.94 }}
            onClick={handleNext}
            onHoverStart={() => playSound("hover")}
            aria-label="Próxima foto"
            className="absolute right-2 z-20 flex h-12 w-12 items-center justify-center rounded-full border border-white/25
              bg-white/[0.06] text-white backdrop-blur-xl transition-colors hover:border-[#7DB9F0]/70
              hover:bg-white/15 hover:shadow-[0_0_24px_rgba(125,185,240,0.45)] sm:right-6"
          >
            <ChevronRight size={24} />
          </motion.button>
        )}
      </div>

      <AnimatePresence>
        {shareToast && (
          <motion.div
            initial={{ opacity: 0, y: -10, scale: 0.95 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: -10, scale: 0.95 }}
            className="absolute left-1/2 top-24 z-30 flex -translate-x-1/2 items-center gap-2 rounded-2xl
              bg-emerald-500 px-4 py-2 text-sm font-semibold text-white shadow-lg"
          >
            <Check size={16} /> {shareToast}
          </motion.div>
        )}
      </AnimatePresence>

      {/* ── Fita de miniaturas ── */}
      <div
        className="relative z-20 shrink-0 border-t border-white/[0.06] bg-gradient-to-t from-[#05060f] via-[#05060f]/90 to-transparent pb-4 pt-5"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center gap-2 px-2 sm:gap-3 sm:px-4">
          <button
            onClick={handlePrev}
            disabled={index === 0}
            aria-label="Miniatura anterior"
            className="hidden h-10 w-10 shrink-0 items-center justify-center rounded-xl border border-white/10
              bg-white/[0.06] text-white/70 backdrop-blur-xl transition hover:bg-white/15 hover:text-white
              disabled:pointer-events-none disabled:opacity-25 sm:flex"
          >
            <ChevronLeft size={18} />
          </button>

          <div
            ref={fitaRef}
            className="flex flex-1 gap-2 overflow-x-auto px-1 pb-2 pt-1 sm:gap-2.5 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden"
          >
            {fita.map((f, i) => {
              const realIndex = inicioFita + i;
              const ativa = realIndex === index;
              return (
                <motion.button
                  key={f.id}
                  ref={ativa ? ativaRef : undefined}
                  whileHover={{ y: -3 }}
                  whileTap={{ scale: 0.95 }}
                  onHoverStart={() => { if (!ativa) playSound("hover"); }}
                  onClick={() => irPara(realIndex)}
                  aria-label={`Ir para a foto ${realIndex + 1}`}
                  aria-current={ativa ? "true" : undefined}
                  className={`relative h-16 w-16 shrink-0 overflow-hidden rounded-xl transition-all duration-200 sm:h-[72px] sm:w-[72px]
                    ${ativa
                      ? "ring-2 ring-[#7DB9F0] shadow-[0_0_22px_rgba(125,185,240,0.55)]"
                      : "opacity-45 ring-1 ring-white/10 hover:opacity-85 hover:ring-white/30"}`}
                >
                  <img src={`/api/thumb?id=${f.id}&sz=160`} alt="" className="h-full w-full object-cover" />
                  {ativa && (
                    <span className="pointer-events-none absolute inset-x-2 -bottom-px h-[3px] rounded-full bg-[#7DB9F0] shadow-[0_0_10px_#7DB9F0]" />
                  )}
                </motion.button>
              );
            })}
          </div>

          <button
            onClick={handleNext}
            disabled={index >= fotos.length - 1}
            aria-label="Próxima miniatura"
            className="hidden h-10 w-10 shrink-0 items-center justify-center rounded-xl border border-white/10
              bg-white/[0.06] text-white/70 backdrop-blur-xl transition hover:bg-white/15 hover:text-white
              disabled:pointer-events-none disabled:opacity-25 sm:flex"
          >
            <ChevronRight size={18} />
          </button>
        </div>

        <p className="mt-1 text-center text-xs tabular-nums text-white/35 sm:hidden">
          {index + 1} / {fotos.length}
        </p>
      </div>
    </motion.div>
  );
}
