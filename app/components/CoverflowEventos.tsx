"use client";

// Carrossel em profundidade: o evento em foco no centro, vizinhos menores e
// esmaecidos dos lados. Tudo deriva de uma posição contínua (`pos`), então o
// arrasto segue o dedo quadro a quadro e, ao soltar, desliza com embalo até
// encaixar. Também: setas, teclado (← →), trackpad/roda lateral, clique nos
// vizinhos, inclinação 3D no cartão do centro e passagem automática suave.
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import {
  animate, motion, useMotionValue, useSpring, useTransform,
  type MotionValue, type PanInfo,
} from "framer-motion";
import { ArrowLeft, ArrowRight, Camera, ImageIcon, MapPin } from "lucide-react";
import type { EventoItem } from "@/app/api/eventos/route";
import { fmtPeriodo } from "@/app/components/EventTile";

const VISIVEIS = 2;          // cartões visíveis de cada lado
const PASSO = 0.58;          // distância entre cartões (fração da largura do cartão)
const AUTOPLAY_MS = 6000;
const MOLA = { type: "spring" as const, stiffness: 170, damping: 26, mass: 0.9 };
/** Troca pelas setas / automática: começa devagar, acelera no meio e assenta macio no fim. */
const TROCA = { type: "tween" as const, duration: 0.95, ease: [0.7, 0, 0.25, 1] as [number, number, number, number] };

function rotulo(c: string) {
  const fixos: Record<string, string> = { confraternizacao: "Confraternização", celebracao: "Celebração" };
  return fixos[c.toLowerCase()] ?? c.charAt(0).toUpperCase() + c.slice(1);
}

/** Distância (com sinal, fracionária) do cartão i até a posição p. */
function distancia(i: number, p: number, n: number, loop: boolean) {
  let o = i - p;
  if (loop) o = ((o % n) + n + n / 2) % n - n / 2;
  return o;
}

export default function CoverflowEventos({ eventos }: { eventos: EventoItem[] }) {
  // Animações sempre ligadas: no Windows com "efeitos de animação" desligado o navegador pede
  // "reduzir movimento" e o site ficava aos pulos. O cliente quer o site animado.
  const reduzir = false;
  const categorias = useMemo(() => {
    const c = new Map<string, number>();
    for (const e of eventos) if (e.categoria) c.set(e.categoria, (c.get(e.categoria) ?? 0) + 1);
    return [...c.entries()].sort((a, b) => b[1] - a[1]).map(([nome]) => nome);
  }, [eventos]);
  const [categoria, setCategoria] = useState<string | null>(null);
  const lista = useMemo(
    () => eventos.filter((e) => e.capa_id && (!categoria || e.categoria === categoria)),
    [eventos, categoria],
  );
  const n = lista.length;
  const loop = n >= 4;

  const pos = useMotionValue(0);              // posição contínua (pode passar de n; o loop dá a volta)
  const [atual, setAtual] = useState(0);      // índice no centro (para texto, pontos e acessibilidade)
  const palco = useRef<HTMLDivElement>(null);
  const arrastou = useRef(false);
  const inicio = useRef(0);
  const pausado = useRef(false);
  const animacao = useRef<ReturnType<typeof animate> | null>(null);

  const normalizar = useCallback((p: number) => (loop ? ((Math.round(p) % n) + n) % n : Math.max(0, Math.min(n - 1, Math.round(p)))), [loop, n]);

  useEffect(() => pos.on("change", (p) => {
    const i = normalizar(p);
    setAtual((a) => (a === i ? a : i));
  }), [pos, normalizar]);

  /** Largura de um "passo" em px (para converter o arrasto em posição). */
  const passoPx = () => {
    const card = palco.current?.querySelector<HTMLElement>("[data-centro='1']") ?? palco.current?.querySelector<HTMLElement>(".coverflow-card");
    return (card?.offsetWidth ?? 320) * PASSO;
  };

  const irPara = useCallback((alvo: number, jeito: "troca" | "mola" = "troca") => {
    if (!n) return;
    const destino = loop ? alvo : Math.max(0, Math.min(n - 1, alvo));
    animacao.current?.stop();
    // Vários cartões de uma vez: um pouco mais de tempo, para não "voar"
    const dist = Math.abs(destino - pos.get());
    const troca = { ...TROCA, duration: Math.min(1.6, TROCA.duration + Math.max(0, dist - 1) * 0.18) };
    animacao.current = animate(pos, destino, jeito === "mola" ? MOLA : troca);
  }, [loop, n, pos]);

  const passo = useCallback((d: number) => irPara(Math.round(pos.get()) + d), [irPara, pos]);

  // Trocou a categoria → volta pro começo
  useEffect(() => { animacao.current?.stop(); pos.set(0); }, [categoria, pos]);

  // Passagem automática (pausa com mouse em cima, foco, arrasto ou aba escondida)
  useEffect(() => {
    if (n < 2) return;
    const t = setInterval(() => {
      if (!pausado.current && document.visibilityState === "visible") passo(1);
    }, AUTOPLAY_MS);
    return () => clearInterval(t);
  }, [n, passo]);

  // Arrasto: a posição acompanha o dedo; ao soltar, embalo + encaixe
  function aoComecar() {
    animacao.current?.stop();
    arrastou.current = false;
    inicio.current = pos.get();
    pausado.current = true;
  }
  function aoArrastar(_: unknown, info: PanInfo) {
    if (Math.abs(info.offset.x) > 6) arrastou.current = true;
    let p = inicio.current - info.offset.x / passoPx();
    if (!loop) { // resistência elástica nas pontas
      if (p < 0) p = p * 0.35;
      if (p > n - 1) p = n - 1 + (p - (n - 1)) * 0.35;
    }
    pos.set(p);
  }
  function aoSoltar(_: unknown, info: PanInfo) {
    const projetado = pos.get() - (info.velocity.x / passoPx()) * 0.22;
    const limite = 4;
    const alvo = Math.round(Math.max(inicio.current - limite, Math.min(inicio.current + limite, projetado)));
    irPara(alvo, "mola"); // soltou o arrasto: desliza com embalo
    pausado.current = false;
  }

  // Trackpad / roda na horizontal
  const rodaTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  function aoRolar(e: React.WheelEvent) {
    if (Math.abs(e.deltaX) <= Math.abs(e.deltaY)) return;
    animacao.current?.stop();
    pos.set(pos.get() + e.deltaX / passoPx());
    if (rodaTimer.current) clearTimeout(rodaTimer.current);
    rodaTimer.current = setTimeout(() => irPara(Math.round(pos.get()), "mola"), 140);
  }

  if (!eventos.some((e) => e.capa_id)) return null;
  const foco = lista[atual];

  return (
    <section
      aria-roledescription="carrossel"
      aria-label="Eventos em destaque"
      tabIndex={0}
      onKeyDown={(e) => { if (e.key === "ArrowRight") passo(1); if (e.key === "ArrowLeft") passo(-1); }}
      onMouseEnter={() => { pausado.current = true; }}
      onMouseLeave={() => { pausado.current = false; }}
      onFocus={() => { pausado.current = true; }}
      onBlur={() => { pausado.current = false; }}
      className="coverflow relative outline-none"
    >
      <div className="mx-auto max-w-2xl text-center">
        <p className="text-xs font-bold uppercase tracking-[0.2em] text-[var(--accent)]">Galeria</p>
        <h2 className="font-display mt-2 text-3xl font-extrabold text-[var(--ink)] sm:text-4xl">Nosso diário visual</h2>
        <p className="mt-2 text-[var(--ink-soft)]">Arraste, deslize ou use as setas — cada evento pelas lentes de quem esteve lá.</p>
      </div>

      {/* Pílulas de categoria */}
      <div className="no-scrollbar -mx-4 mt-7 flex gap-2 overflow-x-auto px-4 sm:justify-center">
        {[null, ...categorias].map((c) => {
          const ativo = categoria === c;
          return (
            <button key={c ?? "todos"} onClick={() => setCategoria(c)}
              className={`relative shrink-0 rounded-full border px-5 py-2 text-sm font-semibold transition-colors duration-300 ${ativo
                ? "border-transparent text-[var(--page-bg)]"
                : "border-[var(--line)] text-[var(--ink)] hover:border-[var(--ink)]"}`}>
              {ativo && (
                <motion.span layoutId="coverflow-cat" className="absolute inset-0 -z-0 rounded-full bg-[var(--ink)] shadow-lg"
                  transition={{ type: "spring", stiffness: 380, damping: 32 }} />
              )}
              <span className="relative">{c ? rotulo(c) : "Todos"}</span>
            </button>
          );
        })}
        <Link href="/eventos"
          className="inline-flex shrink-0 items-center gap-2 rounded-full border border-[var(--ink)] px-5 py-2 text-sm font-semibold text-[var(--ink)] transition hover:bg-[var(--ink)] hover:text-[var(--page-bg)]">
          Ver todos <ArrowRight size={15} />
        </Link>
      </div>

      {/* Palco (as laterais são cortadas na borda, sem criar rolagem lateral) */}
      <div className="-mx-4 [overflow-x:clip] px-4 lg:-mx-8 lg:px-8">
        <motion.div
          ref={palco}
          className="relative mt-8 h-[420px] cursor-grab select-none [perspective:1400px] active:cursor-grabbing sm:h-[500px]"
          style={{ touchAction: "pan-y" }}
          onPanStart={aoComecar} onPan={aoArrastar} onPanEnd={aoSoltar}
          onWheel={aoRolar}
        >
          {lista.map((ev, i) => {
            const o = distancia(i, atual, n, loop);
            if (Math.abs(o) > VISIVEIS + 1) return null;
            return (
              <Cartao key={ev.id} ev={ev} i={i} n={n} loop={loop} pos={pos} centro={i === atual}
                onAbrirVizinho={() => { if (!arrastou.current) irPara(Math.round(pos.get()) + distancia(i, pos.get(), n, loop)); }}
                bloquearClique={() => arrastou.current} />
            );
          })}
        </motion.div>
      </div>

      {/* Setas + posição */}
      <div className="mt-6 flex items-center justify-center gap-4">
        <BotaoSeta direcao={-1} onClick={() => passo(-1)} desativado={!loop && atual === 0} />
        <div className="flex items-center gap-1.5" aria-hidden>
          {lista.map((ev, i) => (
            <button key={ev.id} tabIndex={-1}
              onClick={() => irPara(Math.round(pos.get()) + distancia(i, pos.get(), n, loop))}
              className={`h-1.5 rounded-full transition-all duration-500 ease-out ${i === atual ? "w-7 bg-[var(--accent)]" : "w-1.5 bg-[var(--line)] hover:bg-[var(--ink-soft)]"}`} />
          ))}
        </div>
        <BotaoSeta direcao={1} onClick={() => passo(1)} desativado={!loop && atual >= n - 1} />
      </div>
      <p className="sr-only" aria-live="polite">{foco ? `${atual + 1} de ${n}: ${foco.nome}` : ""}</p>
    </section>
  );
}

function BotaoSeta({ direcao, onClick, desativado }: { direcao: 1 | -1; onClick: () => void; desativado: boolean }) {
  const Icone = direcao > 0 ? ArrowRight : ArrowLeft;
  return (
    <motion.button whileHover={{ scale: 1.08 }} whileTap={{ scale: 0.92 }}
      onClick={onClick} disabled={desativado} aria-label={direcao > 0 ? "Próximo evento" : "Evento anterior"}
      className="grid h-12 w-12 place-items-center rounded-full border border-[var(--ink)] text-[var(--ink)] transition-colors hover:bg-[var(--ink)] hover:text-[var(--page-bg)] disabled:opacity-25">
      <Icone size={18} />
    </motion.button>
  );
}

function Cartao({ ev, i, n, loop, pos, centro, onAbrirVizinho, bloquearClique }: {
  ev: EventoItem; i: number; n: number; loop: boolean; pos: MotionValue<number>; centro: boolean;
  onAbrirVizinho: () => void; bloquearClique: () => boolean;
}) {
  // Tudo calculado a cada quadro a partir da posição contínua
  const off = useTransform(pos, (p) => distancia(i, p, n, loop));
  const x = useTransform(off, (o) => `calc(-50% + ${o * PASSO * 100}%)`);
  const scale = useTransform(off, (o) => 1 - Math.min(Math.abs(o), 3) * 0.14);
  const rotateY = useTransform(off, (o) => Math.max(-28, Math.min(28, -o * 11)));
  const opacity = useTransform(off, (o) => {
    const d = Math.abs(o);
    return Math.max(0, Math.min(1, 1 - d * 0.1 - Math.max(0, d - VISIVEIS) * 1.6));
  });
  const filter = useTransform(off, (o) => `brightness(${1 - Math.min(Math.abs(o), 3) * 0.17}) saturate(${1 - Math.min(Math.abs(o), 3) * 0.12})`);
  const zIndex = useTransform(off, (o) => 50 - Math.round(Math.abs(o) * 10));
  const textoOpacity = useTransform(off, (o) => Math.max(0, 1 - Math.abs(o) * 2.6));
  const textoY = useTransform(off, (o) => Math.min(24, Math.abs(o) * 40));
  const sombra = useTransform(off, (o) => {
    const k = Math.max(0, 1 - Math.abs(o));
    return `0 ${20 + k * 30}px ${40 + k * 50}px -28px rgba(6,20,42,${0.35 + k * 0.25})`;
  });

  // Inclinação 3D seguindo o mouse (só no cartão do centro)
  const tiltX = useSpring(0, { stiffness: 200, damping: 20 });
  const tiltY = useSpring(0, { stiffness: 200, damping: 20 });
  const brilhoX = useTransform(tiltY, (v) => `${50 + v * 4}%`);
  const brilho = useTransform(brilhoX, (bx) => `radial-gradient(circle at ${bx} 20%, rgba(255,255,255,.22), transparent 55%)`);
  function mover(e: React.MouseEvent<HTMLDivElement>) {
    if (!centro) return;
    const r = e.currentTarget.getBoundingClientRect();
    tiltY.set(((e.clientX - r.left) / r.width - 0.5) * 10);
    tiltX.set(-((e.clientY - r.top) / r.height - 0.5) * 8);
  }
  function sair() { tiltX.set(0); tiltY.set(0); }

  return (
    <motion.div
      data-centro={centro ? "1" : "0"}
      className="coverflow-card absolute left-1/2 top-1/2 aspect-[4/5] w-[62vw] max-w-[340px] [transform-style:preserve-3d] sm:w-[30vw] sm:max-w-[360px]"
      style={{ x, y: "-50%", scale, rotateY, opacity, zIndex }}
      onClick={() => { if (!centro) onAbrirVizinho(); }}
      aria-hidden={!centro}
    >
      <motion.div
        onMouseMove={mover} onMouseLeave={sair}
        style={{ rotateX: tiltX, rotateY: tiltY, filter, boxShadow: sombra }}
        className="relative h-full w-full overflow-hidden rounded-[28px] bg-[#0B1F3A]"
      >
        <img src={`/api/thumb?id=${ev.capa_id}&sz=800`} alt={centro ? ev.nome : ""} draggable={false}
          style={{ objectPosition: ev.capa_position ?? "center" }}
          className="pointer-events-none h-full w-full object-cover" />
        <div className="pointer-events-none absolute inset-0 bg-gradient-to-t from-[#06142A]/90 via-[#06142A]/10 to-transparent" />
        {centro && <motion.div aria-hidden className="pointer-events-none absolute inset-0" style={{ background: brilho }} />}

        <motion.div className="absolute inset-x-0 bottom-0 p-5 text-white sm:p-6" style={{ opacity: textoOpacity, y: textoY }}>
          {ev.categoria && (
            <span className="mb-2 inline-block rounded-full bg-white/15 px-3 py-1 text-[11px] font-bold uppercase tracking-wider backdrop-blur">{rotulo(ev.categoria)}</span>
          )}
          <h3 className="font-display line-clamp-2 text-xl font-extrabold leading-tight sm:text-2xl">{ev.nome}</h3>
          <p className="mt-1.5 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-white/75">
            <span>{fmtPeriodo(ev.data, ev.data_fim)}</span>
            {ev.local && <span className="inline-flex items-center gap-1 capitalize"><MapPin size={11} />{ev.local.toLowerCase()}</span>}
            <span className="inline-flex items-center gap-1"><Camera size={11} />{(ev.total_fotos ?? 0).toLocaleString("pt-BR")}</span>
          </p>
          {centro && (
            <Link href={`/eventos/${ev.id}`} draggable={false}
              onClick={(e) => { if (bloquearClique()) e.preventDefault(); }}
              style={{ backgroundColor: "#fff", color: "#0B1F3A" }}
              className="mt-4 inline-flex items-center gap-2 rounded-full px-4 py-2 text-sm font-bold transition-[gap] duration-300 hover:gap-3">
              <ImageIcon size={15} /> Ver fotos <ArrowRight size={14} />
            </Link>
          )}
        </motion.div>
      </motion.div>
    </motion.div>
  );
}
