"use client";

// Túnel do Tempo — rolar a página = voar por um túnel 3D da história da Contourline.
// Anos são portais de luz; fotos vêm na sua direção em molduras de polaroid.
// Nostalgia: anos antigos em sépia com granulado e data carimbada; ganham cor até hoje.
import { useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import {
  AnimatePresence, motion, useMotionValue, useMotionValueEvent, useScroll, useSpring, useTransform, animate, type MotionValue,
} from "framer-motion";
import { ArrowDown, Download, Rewind, X, Images, Loader2, Hand } from "lucide-react";

interface FotoTunel { id: string; evento: string; w?: number; h?: number }
interface CapituloEvento { evento: string; fotos: FotoTunel[] }
interface AnoTunel { ano: number; eventos: string[]; fotos: FotoTunel[]; capitulos?: CapituloEvento[]; historia?: string }
type Item = { tipo: "ano"; ano: number; eventos: string[] } | { tipo: "foto"; ano: number; foto: FotoTunel; k: number };

const PASSO = 620;        // distância (px) até cada portal de ano
const PASSO_FOTO = 380;   // distância entre fotos (mais juntas: cabem mais sem alongar demais)
const INICIO = -900;      // onde a câmera começa
const ANG_OURO = 2.39996; // ângulo de ouro: espalha as fotos em volta do túnel sem repetir
const LONGE = -5200;      // a partir daqui o item começa a aparecer (lá no fundo)
const PERTO = 700;        // depois daqui o item já passou pela câmera

// Índices dos itens que estão dentro do túnel visível para a câmera na posição c
function faixaVisivel(pos: number[], c: number): [number, number] {
  let a = 0;
  while (a < pos.length && pos[a] < c - PERTO) a++;
  let b = a;
  while (b < pos.length && pos[b] <= c - LONGE) b++;
  return [Math.max(0, a - 1), b + 1];
}

export default function TunelView() {
  const [anos, setAnos] = useState<AnoTunel[] | null>(null);
  const [erro, setErro] = useState("");
  const [aberta, setAberta] = useState<{ foto: FotoTunel; ano: number } | null>(null);
  const [rebobinando, setRebobinando] = useState(false);

  useEffect(() => {
    fetch("/api/tunel").then((r) => r.json()).then((j) => {
      if (j.anos?.length) setAnos(j.anos); else setErro(j.error ?? "Não consegui abrir o túnel agora.");
    }).catch(() => setErro("Não consegui abrir o túnel agora."));
  }, []);

  const itens = useMemo<Item[]>(() => {
    const l: Item[] = [];
    let k = 0;
    for (const a of anos ?? []) {
      l.push({ tipo: "ano", ano: a.ano, eventos: a.eventos });
      for (const f of a.fotos) l.push({ tipo: "foto", ano: a.ano, foto: f, k: k++ });
    }
    return l;
  }, [anos]);

  // Profundidade de cada item no túnel (portais mais afastados, fotos mais juntas)
  const pos = useMemo(() => {
    const p: number[] = [];
    let z = 0;
    itens.forEach((it, i) => { if (i > 0) z += it.tipo === "ano" ? PASSO : PASSO_FOTO; p.push(z); });
    return p;
  }, [itens]);

  const primeiro = anos?.[0]?.ano ?? 2022;
  const ultimo = anos?.[anos.length - 1]?.ano ?? 2026;

  // Progresso da rolagem dentro do túnel → posição da câmera (com mola, para ficar macio)
  const tunel = useRef<HTMLDivElement>(null);
  const { scrollYProgress } = useScroll({ target: tunel, offset: ["start start", "end end"] });
  const suave = useSpring(scrollYProgress, { stiffness: 70, damping: 22, mass: 0.6 });
  const fim = (pos[pos.length - 1] ?? PASSO) + 500;
  const camera = useTransform(suave, (p) => INICIO + p * (fim - INICIO));

  // Ano atual (para o painel e a linha do tempo)
  // Só ficam montados os itens perto da câmera (os outros nem existem na página) —
  // assim cada quadro anima ~10 itens em vez de 60.
  const [anoAtual, setAnoAtual] = useState<number | null>(null);
  const [janela, setJanela] = useState<[number, number]>([0, 14]);
  useMotionValueEvent(camera, "change", (c) => {
    let atual: number | null = null;
    for (let i = 0; i < itens.length; i++) if (pos[i] <= c + 350) atual = itens[i].ano;
    setAnoAtual((a) => (a === atual ? a : atual));
    const [a, b] = faixaVisivel(pos, c);
    setJanela((j) => (j[0] === a && j[1] === b ? j : [a, b]));
  });

  function irParaAno(ano: number) {
    const i = itens.findIndex((it) => it.tipo === "ano" && it.ano === ano);
    const el = tunel.current;
    if (i < 0 || !el) return;
    const alvoCam = pos[i] - 300;
    const p = (alvoCam - INICIO) / (fim - INICIO);
    const topo = el.offsetTop + p * (el.offsetHeight - window.innerHeight);
    window.scrollTo({ top: topo, behavior: "smooth" });
  }

  async function rebobinar() {
    setRebobinando(true);
    await animate(window.scrollY, 0, {
      duration: 2.2, ease: [0.65, 0, 0.35, 1],
      onUpdate: (v) => window.scrollTo(0, v),
    });
    setRebobinando(false);
  }

  return (
    <div className="tunel-pagina -mb-24 bg-[#05070D] text-white lg:-mb-0">
      {/* ── Entrada ───────────────────────────────────── */}
      <section className="relative -mt-16 flex min-h-[100svh] flex-col items-center justify-center overflow-hidden px-6 text-center">
        <div aria-hidden className="tunel-estrelas absolute inset-0" />
        <div aria-hidden className="pointer-events-none absolute left-1/2 top-1/2 h-[70vmin] w-[70vmin] -translate-x-1/2 -translate-y-1/2 rounded-full border border-[#8FC2F5]/20 shadow-[0_0_120px_20px_rgba(46,125,209,0.25)_inset]" />
        <motion.p initial={{ opacity: 0, letterSpacing: "0.6em" }} animate={{ opacity: 1, letterSpacing: "0.3em" }} transition={{ duration: 1.4 }}
          className="relative text-xs font-bold uppercase text-[#8FC2F5]">Contourline · {primeiro} → {ultimo}</motion.p>
        <motion.h1 initial={{ opacity: 0, scale: 0.92, filter: "blur(10px)" }} animate={{ opacity: 1, scale: 1, filter: "blur(0px)" }}
          transition={{ duration: 1.2, delay: 0.2, ease: [0.2, 0.8, 0.2, 1] }}
          className="font-display relative mt-4 text-5xl font-extrabold sm:text-7xl">Túnel do Tempo</motion.h1>
        <motion.p initial={{ opacity: 0, y: 12 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.9, duration: 0.8 }}
          className="relative mt-4 max-w-md text-lg text-white/70">Lembra de onde tudo começou?</motion.p>
        <motion.button initial={{ opacity: 0, y: 12 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 1.3, duration: 0.8 }}
          onClick={() => tunel.current && window.scrollTo({ top: tunel.current.offsetTop, behavior: "smooth" })}
          className="group relative mt-10 inline-flex items-center gap-2 rounded-full border border-white/25 bg-white/10 px-6 py-3 font-semibold backdrop-blur transition hover:bg-white/20">
          Entrar no túnel <ArrowDown size={16} className="animate-bounce" />
        </motion.button>
        {erro && <p className="relative mt-6 text-sm text-red-300">{erro}</p>}
        {!anos && !erro && <p className="relative mt-6 flex items-center gap-2 text-sm text-white/50"><Loader2 size={14} className="animate-spin" /> Juntando as memórias…</p>}
      </section>

      {/* ── O túnel ───────────────────────────────────── */}
      {/* o trilho existe desde o início (a rolagem precisa medi-lo); o conteúdo entra quando as fotos chegam */}
      <div ref={tunel} style={{ height: anos ? `${Math.max(3, (fim - INICIO) / PASSO) * 55}vh` : "1px" }} className="relative">
        {anos && (
          <div className="sticky top-0 h-[100svh] overflow-hidden [perspective:900px]">
            <div aria-hidden className="tunel-aneis absolute inset-0" />
            <div className="pointer-events-none absolute inset-0 [transform-style:preserve-3d]">
              {itens.map((it, i) => i < janela[0] || i > janela[1] ? null : it.tipo === "ano"
                ? <Portal key={`a${it.ano}`} z0={pos[i]} camera={camera} ano={it.ano} />
                : <Polaroid key={it.foto.id} z0={pos[i]} camera={camera} item={it} primeiro={primeiro} ultimo={ultimo}
                    onAbrir={() => setAberta({ foto: it.foto, ano: it.ano })} />)}
            </div>

            {/* Granulado de filme + vinheta (mais forte nos anos antigos) */}
            <div aria-hidden className="tunel-grao pointer-events-none absolute inset-0"
              style={{ opacity: anoAtual ? 0.35 - ((anoAtual - primeiro) / Math.max(1, ultimo - primeiro)) * 0.25 : 0.3 }} />
            <div aria-hidden className="pointer-events-none absolute inset-0 shadow-[inset_0_0_180px_60px_rgba(0,0,0,0.85)]" />

            {/* Painel: ano atual + eventos (máquina de escrever) */}
            <AnimatePresence mode="wait">
              {anoAtual && (
                <motion.div key={anoAtual} initial={{ opacity: 0, x: -16 }} animate={{ opacity: 1, x: 0 }} exit={{ opacity: 0, x: -10 }}
                  className="pointer-events-none absolute left-4 top-20 max-w-[60vw] sm:left-8 sm:top-24">
                  <p className="font-display text-4xl font-extrabold text-white/90 sm:text-6xl">{anoAtual}</p>
                  <p key={`t${anoAtual}`} className="tunel-maquina mt-1 font-mono text-xs text-[#F5C26B] sm:text-sm"
                    style={{ ["--letras" as string]: Math.min(60, (anos.find((a) => a.ano === anoAtual)?.eventos.slice(0, 4).join(" · ").length ?? 20)) }}>
                    {anos.find((a) => a.ano === anoAtual)?.eventos.slice(0, 4).join(" · ")}
                  </p>
                </motion.div>
              )}
            </AnimatePresence>

            {/* Dica de interação */}
            <p className="pointer-events-none absolute inset-x-0 bottom-40 flex justify-center lg:bottom-6">
              <span className="inline-flex items-center gap-2 rounded-full border border-white/15 bg-black/45 px-4 py-2 text-xs text-white/75">
                <Hand size={14} /> Toque para ampliar · arraste a foto para o lado
              </span>
            </p>

            {/* Linha do tempo (pular para um ano) */}
            <div className="absolute right-2 top-1/2 -translate-y-1/2 sm:right-5">
              <div className="flex flex-col items-center gap-1 rounded-full border border-white/15 bg-black/40 p-1 backdrop-blur">
                {anos.map((a) => (
                  <button key={a.ano} onClick={() => irParaAno(a.ano)}
                    className={`relative rounded-full px-3 py-1.5 text-xs font-bold transition sm:px-4 sm:text-sm ${anoAtual === a.ano ? "text-[#05070D]" : "text-white/60 hover:text-white"}`}>
                    {anoAtual === a.ano && <motion.span layoutId="tunel-ano" className="absolute inset-0 rounded-full bg-white" transition={{ type: "spring", stiffness: 380, damping: 30 }} />}
                    <span className="relative">{a.ano}</span>
                  </button>
                ))}
              </div>
            </div>
          </div>
        )}
      </div>

      {/* ── Capítulos: a história ano a ano ──────────── */}
      {anos && <Capitulos anos={anos} primeiro={primeiro} ultimo={ultimo} onAbrir={(foto, ano) => setAberta({ foto, ano })} />}

      {/* ── Fim ───────────────────────────────────────── */}
      {anos && (
        <section className="relative flex min-h-[90svh] flex-col items-center justify-center overflow-hidden px-6 pb-24 text-center">
          <div aria-hidden className="pointer-events-none absolute -top-40 left-1/2 h-96 w-96 -translate-x-1/2 rounded-full bg-[#2E7DD1]/30 blur-3xl" />
          <motion.h2 initial={{ opacity: 0, y: 20 }} whileInView={{ opacity: 1, y: 0 }} viewport={{ once: true }} transition={{ duration: 0.9 }}
            className="font-display relative text-4xl font-extrabold sm:text-6xl">…e a história continua</motion.h2>
          <motion.p initial={{ opacity: 0 }} whileInView={{ opacity: 1 }} viewport={{ once: true }} transition={{ delay: 0.4 }}
            className="relative mt-4 max-w-lg text-white/70">Cada evento novo vira memória. Encontre as suas fotos e faça parte do próximo capítulo.</motion.p>
          <div className="relative mt-10 flex flex-wrap justify-center gap-3">
            <Link href="/eventos" className="inline-flex items-center gap-2 rounded-full px-6 py-3 font-bold" style={{ backgroundColor: "#fff", color: "#05070D" }}>
              <Images size={17} /> Ver os eventos
            </Link>
            <button onClick={rebobinar} className="inline-flex items-center gap-2 rounded-full border border-white/25 px-6 py-3 font-semibold transition hover:bg-white/10">
              <Rewind size={17} /> Rebobinar
            </button>
          </div>
        </section>
      )}

      {/* Efeito VHS enquanto rebobina */}
      <AnimatePresence>
        {rebobinando && (
          <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} className="tunel-vhs pointer-events-none fixed inset-0 z-[70]">
            <span className="absolute left-6 top-24 font-mono text-2xl font-bold text-white drop-shadow-[2px_0_#ff004c,-2px_0_#00e5ff]">◀◀ REBOBINANDO</span>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Foto ampliada + baixar */}
      <AnimatePresence>
        {aberta && (
          <motion.div className="fixed inset-0 z-[80] flex items-center justify-center bg-black/85 p-4 backdrop-blur-sm"
            initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} onClick={() => setAberta(null)}>
            <motion.figure onClick={(e) => e.stopPropagation()}
              initial={{ scale: 0.85, rotate: -3, opacity: 0 }} animate={{ scale: 1, rotate: 0, opacity: 1 }} exit={{ scale: 0.9, opacity: 0 }}
              transition={{ type: "spring", stiffness: 240, damping: 22 }}
              className="relative max-w-3xl rounded-md p-3 pb-16 shadow-2xl" style={{ backgroundColor: "#F7F3EA" }}>
              {/* tamanho reservado pela proporção; a versão pequena aparece na hora e a grande entra por cima */}
              <div className="relative overflow-hidden rounded-sm bg-[#e9e2d3]"
                style={{
                  aspectRatio: aberta.foto.w && aberta.foto.h ? `${aberta.foto.w} / ${aberta.foto.h}` : "4 / 3",
                  width: aberta.foto.w && aberta.foto.h && aberta.foto.h > aberta.foto.w ? "min(80vw, 52vh)" : "min(84vw, 860px)",
                }}>
                <img src={`/api/thumb?id=${aberta.foto.id}&sz=600`} alt="" aria-hidden className="absolute inset-0 h-full w-full object-cover blur-[2px]" />
                <img src={`/api/thumb?id=${aberta.foto.id}&sz=1600`} alt={aberta.foto.evento}
                  onLoad={(e) => { e.currentTarget.style.opacity = "1"; }}
                  style={{ opacity: 0, transition: "opacity .6s ease" }}
                  className="absolute inset-0 h-full w-full object-cover" />
              </div>
              <figcaption className="absolute inset-x-4 bottom-4 flex items-center justify-between gap-3 text-[#2B2418]">
                <span className="min-w-0 truncate font-semibold">{aberta.foto.evento} · {aberta.ano}</span>
                <a href={`/api/download?id=${aberta.foto.id}`} target="_blank" rel="noreferrer"
                  className="inline-flex shrink-0 items-center gap-1.5 rounded-full bg-[#2B2418] px-4 py-2 text-sm font-bold text-white transition hover:bg-black">
                  <Download size={15} /> Baixar
                </a>
              </figcaption>
              <button onClick={() => setAberta(null)} aria-label="Fechar"
                className="absolute -right-3 -top-3 grid h-10 w-10 place-items-center rounded-full bg-black text-white shadow-lg"><X size={18} /></button>
            </motion.figure>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}

/* Portal do ano: anel de luz com o ano gigante */
function Portal({ z0, camera, ano }: { z0: number; camera: MotionValue<number>; ano: number }) {
  const z = useTransform(camera, (c) => c - z0);
  const opacity = useTransform(z, [LONGE, -3600, -300, 450, PERTO], [0, 1, 1, 0.25, 0]);
  const transform = useTransform(z, (v) => `translate(-50%, -50%) translate3d(0, 0, ${v}px)`);
  return (
    <motion.div style={{ transform, opacity, willChange: "transform, opacity" }} className="pointer-events-none absolute left-1/2 top-1/2 grid h-[78vmin] w-[78vmin] place-items-center rounded-full border-2 border-[#8FC2F5]/50 shadow-[0_0_80px_10px_rgba(143,194,245,0.35),inset_0_0_80px_10px_rgba(143,194,245,0.25)]">
      <span className="font-display text-[22vmin] font-extrabold leading-none text-white/90 [text-shadow:0_0_40px_rgba(143,194,245,0.8)]">{ano}</span>
    </motion.div>
  );
}

/* Foto em moldura de polaroid, com filtro de época. Dá para arrastar para o lado. */
function Polaroid({ z0, camera, item, primeiro, ultimo, onAbrir }: {
  z0: number; camera: MotionValue<number>; item: Extract<Item, { tipo: "foto" }>; primeiro: number; ultimo: number; onAbrir: () => void;
}) {
  const ang = item.k * ANG_OURO;
  const raioX = 30 + (item.k % 3) * 4;   // vw
  const raioY = 26 + (item.k % 2) * 6;   // vh
  const x = Math.cos(ang) * raioX, y = Math.sin(ang) * raioY;
  const giro = ((item.k * 37) % 14) - 7;
  const z = useTransform(camera, (c) => c - z0);
  const opacity = useTransform(z, [LONGE, -3600, 250, 650], [0, 1, 1, 0]);
  const transform = useTransform(z, (v) => `translate(-50%, -50%) translate3d(${x}vw, ${y}vh, ${v}px) rotateZ(${giro}deg)`);
  const pointerEvents = useTransform(z, (v) => (v > -1800 && v < 500 ? "auto" : "none"));

  // Arrastar: a foto desliza para o lado e gira um pouco, como uma foto de verdade na mesa
  const arrasteX = useMotionValue(0);
  const inclina = useTransform(arrasteX, [-400, 0, 400], [-18, 0, 18]);
  const arrastou = useRef(false);

  // Época: quanto mais antigo, mais sépia e menos cor
  const t = (item.ano - primeiro) / Math.max(1, ultimo - primeiro); // 0 = começo, 1 = hoje
  const filtro = `sepia(${(0.75 * (1 - t)).toFixed(2)}) saturate(${(0.65 + 0.45 * t).toFixed(2)}) contrast(${(1.12 - 0.08 * t).toFixed(2)}) brightness(${(0.95 + 0.05 * t).toFixed(2)})`;
  const vertical = item.foto.w && item.foto.h ? item.foto.h > item.foto.w : false;

  return (
    <motion.div style={{ transform, opacity, pointerEvents, willChange: "transform, opacity" }} className="absolute left-1/2 top-1/2">
      <motion.button type="button" drag="x" dragElastic={0.15} dragTransition={{ power: 0.35, timeConstant: 260 }}
        style={{ x: arrasteX, rotate: inclina }}
        onDragStart={() => { arrastou.current = true; }}
        onDragEnd={() => { setTimeout(() => { arrastou.current = false; }, 0); }}
        onClick={() => { if (!arrastou.current) onAbrir(); }}
        whileDrag={{ scale: 1.06, cursor: "grabbing" }}
        className="relative block cursor-grab rounded-[3px] p-2 pb-9 text-left shadow-[0_20px_50px_-10px_rgba(0,0,0,0.8)] transition-[box-shadow] hover:shadow-[0_0_0_3px_#F5C26B,0_20px_50px_-10px_rgba(0,0,0,0.8)]"
        aria-label={`${item.foto.evento}, ${item.ano} — ampliar (arraste para o lado para tirar da frente)`}>
        <span className="absolute inset-0 rounded-[3px]" style={{ backgroundColor: "#F7F3EA" }} />
        <span className={`relative block overflow-hidden ${vertical ? "h-[34vmin] w-[25vmin]" : "h-[25vmin] w-[34vmin]"}`}>
          <img src={`/api/thumb?id=${item.foto.id}&sz=600`} alt="" decoding="async" draggable={false}
            style={{ filter: filtro }} className="pointer-events-none h-full w-full object-cover" />
          {/* data carimbada, estilo câmera antiga */}
          <span className="absolute bottom-1 right-1.5 font-mono text-[10px] font-bold tracking-wider text-[#FF9A3C] [text-shadow:0_0_4px_rgba(255,120,0,0.9)]">
            {"'"}{String(item.ano).slice(2)}
          </span>
        </span>
        <span className="relative mt-1.5 block max-w-[30vmin] truncate font-[cursive] text-xs text-[#3B3226] sm:text-sm">{item.foto.evento}</span>
      </motion.button>
    </motion.div>
  );
}

/* Depois do túnel: um capítulo por ano, com a história (se o admin escreveu) e as fotos de cada evento */
function Capitulos({ anos, primeiro, ultimo, onAbrir }: {
  anos: AnoTunel[]; primeiro: number; ultimo: number; onAbrir: (foto: FotoTunel, ano: number) => void;
}) {
  return (
    <section className="relative px-4 pb-10 pt-24 sm:px-8">
      <div className="mx-auto max-w-6xl">
        <motion.div initial={{ opacity: 0, y: 20 }} whileInView={{ opacity: 1, y: 0 }} viewport={{ once: true, margin: "-80px" }} transition={{ duration: 0.8 }}
          className="mb-16 text-center">
          <p className="text-xs font-bold uppercase tracking-[0.3em] text-[#8FC2F5]">Capítulos</p>
          <h2 className="font-display mt-3 text-4xl font-extrabold sm:text-5xl">A história, ano a ano</h2>
        </motion.div>

        <div className="relative">
          {/* fio da linha do tempo */}
          <div aria-hidden className="absolute bottom-0 left-[11px] top-2 w-px bg-gradient-to-b from-[#8FC2F5]/60 via-white/15 to-transparent sm:left-[15px]" />
          {anos.map((a) => {
            const t = (a.ano - primeiro) / Math.max(1, ultimo - primeiro);
            const filtro = `sepia(${(0.55 * (1 - t)).toFixed(2)}) saturate(${(0.8 + 0.3 * t).toFixed(2)})`;
            const capitulos = (a.capitulos ?? []).filter((c) => c.fotos.length);
            return (
              <article key={a.ano} id={`capitulo-${a.ano}`} className="relative mb-20 scroll-mt-24 pl-10 sm:pl-14">
                <span aria-hidden className="absolute left-0 top-3 h-6 w-6 rounded-full border-2 border-[#8FC2F5] bg-[#05070D] shadow-[0_0_20px_rgba(143,194,245,0.6)] sm:h-8 sm:w-8" />
                <motion.h3 initial={{ opacity: 0, x: -20 }} whileInView={{ opacity: 1, x: 0 }} viewport={{ once: true, margin: "-60px" }} transition={{ duration: 0.6 }}
                  className="font-display text-5xl font-extrabold text-white/95 sm:text-7xl">{a.ano}</motion.h3>
                {a.historia && (
                  <motion.p initial={{ opacity: 0, y: 12 }} whileInView={{ opacity: 1, y: 0 }} viewport={{ once: true, margin: "-60px" }} transition={{ duration: 0.7, delay: 0.1 }}
                    className="mt-4 max-w-2xl whitespace-pre-line text-base leading-relaxed text-white/75 sm:text-lg">{a.historia}</motion.p>
                )}

                <div className="mt-8 space-y-10">
                  {capitulos.map((c) => (
                    <motion.div key={c.evento} initial={{ opacity: 0, y: 24 }} whileInView={{ opacity: 1, y: 0 }} viewport={{ once: true, margin: "-60px" }} transition={{ duration: 0.6 }}>
                      <p className="mb-3 flex items-center gap-2 font-mono text-sm text-[#F5C26B]">
                        <span className="h-px w-6 bg-[#F5C26B]/60" /> {c.evento}
                      </p>
                      <div className="grid grid-cols-2 gap-2 sm:grid-cols-4 sm:gap-3 lg:grid-cols-5">
                        {c.fotos.map((f, j) => (
                          <button key={f.id} type="button" onClick={() => onAbrir(f, a.ano)}
                            className={`group relative overflow-hidden rounded-lg bg-white/5 ${j === 0 ? "col-span-2 row-span-2 aspect-[4/3] sm:aspect-auto" : "aspect-square"}`}
                            aria-label={`${c.evento}, ${a.ano} — ampliar`}>
                            <img src={`/api/thumb?id=${f.id}&sz=${j === 0 ? 800 : 400}`} alt="" loading="lazy" decoding="async"
                              style={{ ["--filtro" as string]: filtro }}
                              className="h-full w-full object-cover transition duration-500 [filter:var(--filtro)] group-hover:scale-105 group-hover:[filter:none]" />
                          </button>
                        ))}
                      </div>
                    </motion.div>
                  ))}
                </div>
              </article>
            );
          })}
        </div>
      </div>
    </section>
  );
}
