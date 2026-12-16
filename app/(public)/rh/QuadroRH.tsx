"use client";

// Área RH: painel de controle (aniversários, pendências, anotações, resumo) e
// quadros estilo Trello — "Setores" (arrastar muda a pessoa de setor no Drive)
// e "Andamento" (Falta foto → Foto tirada → Pronto).
// Arrastar funciona com mouse, dedo (segurar ~0,2s) e teclado (dnd-kit).
import { useMemo, useRef, useState } from "react";
import {
  DndContext, DragOverlay, KeyboardSensor, PointerSensor, TouchSensor, pointerWithin, rectIntersection,
  useDraggable, useDroppable, useSensor, useSensors, type CollisionDetection, type DragEndEvent, type DragStartEvent,
} from "@dnd-kit/core";
import { AnimatePresence, motion } from "framer-motion";
import {
  ChevronLeft, ChevronRight, Cake, Camera, CheckCircle2, ClipboardList, FolderInput, GripVertical, Loader2, Plus,
  StickyNote, Trash2, Upload, Users, X, Inbox, Hourglass, BadgeCheck, CalendarClock,
} from "lucide-react";
import { MESES, diasAte, ehHoje, fmtAniversario, partes } from "@/lib/aniversario";

/* ── Tipos ───────────────────────────────────────────────── */
export interface FotoRH { id: string; nome: string; aniversario?: string; etapa?: "tirada" | "pronto" }
export interface SetorRH { id: string; nome: string; fotos: FotoRH[] }
export interface PendenteRH { id: string; nome: string; setorId?: string; aniversario?: string; criado_em: string }
export interface NotaRH { id: string; texto: string; cor: string; autor: string; criado_em: string }
export interface DadosQuadro {
  area: { id: string; folder_id: string };
  setores: SetorRH[];
  organizar: FotoRH[];
  quadro: { pendentes: PendenteRH[]; notas: NotaRH[]; ordem?: string[] };
}
type Acao = (body: Record<string, unknown>) => Promise<unknown>;
interface Ctx { acao: Acao; recarregar: () => Promise<void>; avisar: (t: string) => void; erro: (t: string) => void }

interface Pessoa extends FotoRH { setorId: string; setorNome: string }

function pessoasDe(d: DadosQuadro): Pessoa[] {
  return [
    ...d.organizar.map((f) => ({ ...f, setorId: d.area.folder_id, setorNome: "A organizar" })),
    ...d.setores.flatMap((s) => s.fotos.map((f) => ({ ...f, setorId: s.id, setorNome: s.nome }))),
  ];
}

/** Envia fotos uma a uma (mostra progresso). */
async function enviarFotos(setorId: string, files: File[], extra: { nome?: string; pendenteId?: string } = {}, progresso?: (f: number, t: number) => void) {
  const falhas: string[] = [];
  for (let i = 0; i < files.length; i++) {
    const fd = new FormData();
    fd.append("setorId", setorId);
    fd.append("arquivo", files[i]);
    if (extra.nome) fd.append("nome", extra.nome);
    if (extra.pendenteId) fd.append("pendenteId", extra.pendenteId);
    const r = await fetch("/api/rh/upload", { method: "POST", body: fd }).catch(() => null);
    if (!r?.ok) falhas.push(files[i].name);
    progresso?.(i + 1, files.length);
  }
  return falhas;
}

const CORES_NOTA: Record<string, string> = { amarelo: "#FEF3C7", rosa: "#FCE7F3", azul: "#DBEAFE", verde: "#DCFCE7" };

/* ═══════════════════════ PAINEL DO TOPO ═══════════════════════ */
export function PainelRH({ dados, ctx, irPara }: { dados: DadosQuadro; ctx: Ctx; irPara: (aba: Aba) => void }) {
  const pessoas = pessoasDe(dados);
  const pendentes = dados.quadro.pendentes;
  const semana = [
    ...pessoas.map((p) => ({ id: p.id, nome: p.nome, aniversario: p.aniversario, foto: p.id as string | null, setor: p.setorNome })),
    ...pendentes.map((p) => ({ id: p.id, nome: p.nome, aniversario: p.aniversario, foto: null, setor: dados.setores.find((s) => s.id === p.setorId)?.nome ?? "" })),
  ].filter((p) => p.aniversario && diasAte(p.aniversario) <= 7).sort((a, b) => diasAte(a.aniversario) - diasAte(b.aniversario));

  const semAniversario = pessoas.filter((p) => !p.aniversario).length;
  const aguardando = pessoas.filter((p) => p.etapa === "tirada").length;
  const completos = pessoas.filter((p) => p.setorId !== dados.area.folder_id && p.aniversario && p.etapa !== "tirada").length;
  const pct = pessoas.length ? Math.round((completos / pessoas.length) * 100) : 0;

  const itensPendencia = [
    { n: dados.organizar.length, rotulo: "a organizar (sem setor)", icone: Inbox, aba: "setores" as Aba, cor: "#2E7DD1" },
    { n: pendentes.length, rotulo: "sem foto ainda", icone: Camera, aba: "andamento" as Aba, cor: "#E5484D" },
    { n: aguardando, rotulo: "fotos aguardando ficar prontas", icone: Hourglass, aba: "andamento" as Aba, cor: "#E8A317" },
    { n: semAniversario, rotulo: "sem aniversário cadastrado", icone: Cake, aba: "lista" as Aba, cor: "#8B5CF6" },
  ];

  return (
    <div className="grid gap-4 lg:grid-cols-12">
      {/* Aniversariantes da semana */}
      <section className="rounded-2xl border border-[var(--line)] bg-[var(--card-bg)] p-5 lg:col-span-5">
        <h2 className="flex items-center gap-2 text-sm font-bold uppercase tracking-wide text-amber-600"><Cake size={16} /> Aniversariantes da semana</h2>
        {semana.length === 0 ? (
          <p className="mt-4 text-sm text-[var(--ink-soft)]">Ninguém faz aniversário nos próximos 7 dias.</p>
        ) : (
          <ul className="mt-3 space-y-2">
            {semana.slice(0, 6).map((p) => {
              const d = diasAte(p.aniversario);
              return (
                <li key={p.id} className={`flex items-center gap-3 rounded-xl p-2 ${d === 0 ? "bg-amber-50" : ""}`}>
                  {p.foto
                    ? <img src={`/api/thumb?id=${p.foto}&sz=120`} alt="" loading="lazy" decoding="async" className="h-10 w-10 shrink-0 rounded-full object-cover" />
                    : <span className="grid h-10 w-10 shrink-0 place-items-center rounded-full bg-[var(--line)] text-sm font-bold text-[var(--ink-soft)]">{p.nome[0]}</span>}
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-sm font-semibold text-[var(--ink)]">{p.nome}</p>
                    <p className="truncate text-xs text-[var(--ink-soft)]">{p.setor} · {fmtAniversario(p.aniversario)}</p>
                  </div>
                  <span className={`shrink-0 rounded-full px-2.5 py-1 text-[11px] font-bold ${d === 0 ? "text-[#7A4B00]" : "text-[var(--ink-soft)]"}`}
                    style={d === 0 ? { backgroundColor: "#FDE68A" } : undefined}>
                    {d === 0 ? "🎂 Hoje!" : d === 1 ? "Amanhã" : `em ${d} dias`}
                  </span>
                </li>
              );
            })}
          </ul>
        )}
      </section>

      {/* Pendências */}
      <section className="rounded-2xl border border-[var(--line)] bg-[var(--card-bg)] p-5 lg:col-span-4">
        <h2 className="flex items-center gap-2 text-sm font-bold uppercase tracking-wide text-[var(--accent)]"><ClipboardList size={16} /> Pendências</h2>
        <ul className="mt-3 space-y-1.5">
          {itensPendencia.map((it) => (
            <li key={it.rotulo}>
              <button onClick={() => irPara(it.aba)} disabled={it.n === 0}
                className="flex w-full items-center gap-3 rounded-xl px-2 py-2 text-left transition hover:bg-[var(--line)]/50 disabled:cursor-default disabled:hover:bg-transparent">
                <span className="grid h-9 w-9 shrink-0 place-items-center rounded-xl" style={{ backgroundColor: `${it.cor}1A`, color: it.cor }}><it.icone size={17} /></span>
                <span className={`font-display text-xl font-extrabold ${it.n ? "text-[var(--ink)]" : "text-[var(--ink-soft)]/50"}`}>{it.n}</span>
                <span className="text-sm text-[var(--ink-soft)]">{it.rotulo}</span>
                {it.n === 0 && <CheckCircle2 size={15} className="ml-auto text-emerald-500" />}
              </button>
            </li>
          ))}
        </ul>
      </section>

      {/* Resumo da equipe */}
      <section className="rounded-2xl border border-[var(--line)] bg-[var(--card-bg)] p-5 lg:col-span-3">
        <h2 className="flex items-center gap-2 text-sm font-bold uppercase tracking-wide text-emerald-600"><Users size={16} /> Resumo</h2>
        <div className="mt-3 flex items-center gap-4">
          <div className="relative h-20 w-20 shrink-0">
            <svg viewBox="0 0 36 36" className="h-20 w-20 -rotate-90">
              <circle cx="18" cy="18" r="15.5" fill="none" stroke="var(--line)" strokeWidth="4" />
              <motion.circle cx="18" cy="18" r="15.5" fill="none" stroke="#10B981" strokeWidth="4" strokeLinecap="round"
                strokeDasharray={97.4} initial={{ strokeDashoffset: 97.4 }} animate={{ strokeDashoffset: 97.4 * (1 - pct / 100) }}
                transition={{ duration: 1.2, ease: [0.2, 0.8, 0.2, 1] }} />
            </svg>
            <span className="absolute inset-0 grid place-items-center font-display text-lg font-extrabold text-[var(--ink)]">{pct}%</span>
          </div>
          <div className="text-sm text-[var(--ink-soft)]">
            <p><strong className="text-[var(--ink)]">{pessoas.length + pendentes.length}</strong> pessoas</p>
            <p><strong className="text-[var(--ink)]">{completos}</strong> completas</p>
            <p className="text-xs">(setor + aniversário + pronta)</p>
          </div>
        </div>
        <ul className="mt-3 space-y-1.5">
          {dados.setores.map((s) => {
            const max = Math.max(1, ...dados.setores.map((x) => x.fotos.length));
            return (
              <li key={s.id} className="text-xs">
                <div className="flex justify-between text-[var(--ink-soft)]"><span className="truncate">{s.nome}</span><span>{s.fotos.length}</span></div>
                <div className="mt-0.5 h-1.5 overflow-hidden rounded-full bg-[var(--line)]">
                  <motion.div className="h-full rounded-full bg-[var(--accent)]" initial={{ width: 0 }} animate={{ width: `${(s.fotos.length / max) * 100}%` }} transition={{ duration: 0.9 }} />
                </div>
              </li>
            );
          })}
        </ul>
      </section>

      {/* Anotações */}
      <Notas notas={dados.quadro.notas} ctx={ctx} />
    </div>
  );
}

function Notas({ notas, ctx }: { notas: NotaRH[]; ctx: Ctx }) {
  const [texto, setTexto] = useState("");
  const [cor, setCor] = useState("amarelo");
  const [salvando, setSalvando] = useState(false);
  async function add(e: React.FormEvent) {
    e.preventDefault();
    if (!texto.trim()) return;
    setSalvando(true);
    try { await ctx.acao({ acao: "nota-add", texto, cor }); setTexto(""); await ctx.recarregar(); }
    catch (err) { ctx.erro(String(err instanceof Error ? err.message : err)); }
    setSalvando(false);
  }
  async function del(nid: string) {
    try { await ctx.acao({ acao: "nota-del", nid }); await ctx.recarregar(); } catch (err) { ctx.erro(String(err)); }
  }
  return (
    <section className="rounded-2xl border border-[var(--line)] bg-[var(--card-bg)] p-5 lg:col-span-12">
      <h2 className="flex items-center gap-2 text-sm font-bold uppercase tracking-wide text-[var(--ink-soft)]"><StickyNote size={16} /> Anotações do RH</h2>
      <div className="mt-4 flex flex-wrap gap-4">
        <form onSubmit={add} className="flex w-full flex-col gap-2 rounded-xl p-3 shadow-sm sm:w-60" style={{ backgroundColor: CORES_NOTA[cor] }}>
          <textarea value={texto} onChange={(e) => setTexto(e.target.value)} rows={3} placeholder="Lembrete para a equipe…"
            className="w-full resize-none bg-transparent text-sm text-[#3B2F14] placeholder:text-[#3B2F14]/50 focus:outline-none" />
          <div className="flex items-center gap-1.5">
            {Object.entries(CORES_NOTA).map(([k, v]) => (
              <button type="button" key={k} onClick={() => setCor(k)} aria-label={`Cor ${k}`}
                className={`h-5 w-5 rounded-full border-2 ${cor === k ? "border-[#3B2F14]" : "border-white"}`} style={{ backgroundColor: v }} />
            ))}
            <button disabled={salvando || !texto.trim()} className="ml-auto inline-flex items-center gap-1 rounded-lg bg-[#3B2F14] px-2.5 py-1 text-xs font-bold text-white disabled:opacity-40">
              {salvando ? <Loader2 size={12} className="animate-spin" /> : <Plus size={12} />} Fixar
            </button>
          </div>
        </form>
        <AnimatePresence>
          {notas.map((n, i) => (
            <motion.div key={n.id} layout
              initial={{ opacity: 0, scale: 0.9, rotate: 0 }} animate={{ opacity: 1, scale: 1, rotate: i % 2 ? 1.5 : -1.5 }} exit={{ opacity: 0, scale: 0.85 }}
              whileHover={{ rotate: 0, y: -4, scale: 1.02 }}
              className="group relative w-full rounded-xl p-3 pr-8 text-sm text-[#3B2F14] shadow-md sm:w-60"
              style={{ backgroundColor: CORES_NOTA[n.cor] ?? CORES_NOTA.amarelo }}>
              <p className="whitespace-pre-wrap break-words">{n.texto}</p>
              <p className="mt-2 text-[11px] opacity-60">{n.autor.split(" ")[0]} · {new Date(n.criado_em).toLocaleDateString("pt-BR")}</p>
              <button onClick={() => del(n.id)} aria-label="Remover anotação"
                className="absolute right-2 top-2 rounded p-1 opacity-50 transition hover:bg-black/10 hover:opacity-100"><X size={13} /></button>
            </motion.div>
          ))}
        </AnimatePresence>
      </div>
    </section>
  );
}

/* ═══════════════════════ QUADROS (KANBAN) ═══════════════════════ */
export type Aba = "setores" | "andamento" | "lista";

interface Arrastado { coluna: string; pessoa?: Pessoa; pendente?: PendenteRH; tipo?: "coluna"; titulo?: string }

interface Coluna {
  id: string;
  titulo: string;
  icone: typeof Inbox;
  cor: string;
  itens: { chave: string; pessoa?: Pessoa; pendente?: PendenteRH }[];
  aceita: (origem: string, tipo: "foto" | "pendente") => boolean;
  topo?: React.ReactNode;
  vazio: string;
}

// Solta onde o ponteiro está; se não houver, a coluna que mais se sobrepõe.
const colisao: CollisionDetection = (args) => {
  const p = pointerWithin(args);
  return p.length ? p : rectIntersection(args);
};

export function QuadroRH({ dados, ctx, aba }: { dados: DadosQuadro; ctx: Ctx; aba: "setores" | "andamento" }) {
  // Animações sempre ligadas: no Windows com "efeitos de animação" desligado o navegador pede
  // "reduzir movimento" e o site ficava aos pulos. O cliente quer o site animado.
  const reduzir = false;
  // Cópia local para o cartão mudar de coluna na hora (o Drive confirma em seguida)
  const [movidos, setMovidos] = useState<Record<string, { setorId?: string; etapa?: "tirada" | "pronto" }>>({});
  const [ativo, setAtivo] = useState<Arrastado | null>(null);
  const [editando, setEditando] = useState<Pessoa | null>(null);
  // Ordem das colunas (só no quadro por setor) — o RH arrasta pela alça do título
  const [ordemLocal, setOrdemLocal] = useState<string[] | null>(null);

  const sensores = useSensors(
    useSensor(PointerSensor, { activationConstraint: { distance: 6 } }),
    useSensor(TouchSensor, { activationConstraint: { delay: 180, tolerance: 6 } }),
    useSensor(KeyboardSensor),
  );

  const pessoas = useMemo(() => pessoasDe(dados).map((p) => {
    const m = movidos[p.id];
    if (!m) return p;
    const setorNome = m.setorId ? (m.setorId === dados.area.folder_id ? "A organizar" : dados.setores.find((s) => s.id === m.setorId)?.nome ?? p.setorNome) : p.setorNome;
    return { ...p, setorId: m.setorId ?? p.setorId, setorNome, etapa: m.etapa ?? p.etapa };
  }), [dados, movidos]);

  const colunasBase: Coluna[] = aba === "setores"
    ? [
        {
          id: dados.area.folder_id, titulo: "A organizar", icone: Inbox, cor: "#64748B", vazio: "Nada para organizar 🎉",
          itens: pessoas.filter((p) => p.setorId === dados.area.folder_id).map((p) => ({ chave: p.id, pessoa: p })),
          aceita: (_o, t) => t === "foto",
          topo: <BotaoEnviar setorId={dados.area.folder_id} ctx={ctx} rotulo="Enviar fotos" />,
        },
        ...dados.setores.map((s) => ({
          id: s.id, titulo: s.nome, icone: FolderInput, cor: "#2E7DD1", vazio: "Arraste fotos para cá",
          itens: pessoas.filter((p) => p.setorId === s.id).map((p) => ({ chave: p.id, pessoa: p })),
          aceita: (_o: string, t: string) => t === "foto",
          topo: <BotaoEnviar setorId={s.id} ctx={ctx} rotulo="Enviar" />,
        })),
      ]
    : [
        {
          id: "falta", titulo: "Falta foto", icone: Camera, cor: "#E5484D", vazio: "Todo mundo já tem foto",
          itens: dados.quadro.pendentes.map((p) => ({ chave: `pendente:${p.id}`, pendente: p })),
          aceita: () => false,
          topo: <NovaPessoa dados={dados} ctx={ctx} />,
        },
        {
          id: "tirada", titulo: "Foto tirada", icone: Hourglass, cor: "#E8A317", vazio: "Arraste para cá as fotos em revisão",
          itens: pessoas.filter((p) => p.etapa === "tirada").map((p) => ({ chave: p.id, pessoa: p })),
          aceita: (o, t) => t === "foto" && o !== "tirada",
        },
        {
          id: "pronto", titulo: "Pronto", icone: BadgeCheck, cor: "#10B981", vazio: "Arraste para cá o que ficou pronto",
          itens: pessoas.filter((p) => p.etapa !== "tirada").map((p) => ({ chave: p.id, pessoa: p })),
          aceita: (o, t) => t === "foto" && o !== "pronto",
        },
      ];

  const ordem = ordemLocal ?? dados.quadro.ordem ?? [];
  const colunas = aba === "setores" && ordem.length
    ? [...colunasBase].sort((a, b) => {
        const ia = ordem.indexOf(a.id), ib = ordem.indexOf(b.id);
        return (ia < 0 ? 999 : ia) - (ib < 0 ? 999 : ib);
      })
    : colunasBase;

  async function reordenar(de: string, para: string) {
    const ids = colunas.map((c) => c.id);
    const i = ids.indexOf(de), j = ids.indexOf(para);
    if (i < 0 || j < 0 || i === j) return;
    ids.splice(j, 0, ids.splice(i, 1)[0]);
    setOrdemLocal(ids);
    try { await ctx.acao({ acao: "quadro-ordem", ordem: ids }); ctx.avisar("Ordem das colunas salva"); }
    catch (err) { setOrdemLocal(null); ctx.erro(`Não consegui salvar a ordem: ${err instanceof Error ? err.message : err}`); }
  }

  function inicio(e: DragStartEvent) {
    setAtivo((e.active.data.current as Arrastado) ?? null);
  }

  async function fim(e: DragEndEvent) {
    setAtivo(null);
    const origem = (e.active.data.current as { coluna: string })?.coluna;
    const destino = e.over?.id as string | undefined;
    if ((e.active.data.current as Arrastado)?.tipo === "coluna") {
      if (destino && destino !== origem) await reordenar(origem, destino);
      return;
    }
    const pessoa = (e.active.data.current as { pessoa?: Pessoa })?.pessoa;
    if (!destino || !pessoa || destino === origem) return;
    const col = colunas.find((c) => c.id === destino);
    if (!col?.aceita(origem, "foto")) return;

    const mudanca = aba === "setores" ? { setorId: destino } : { etapa: destino as "tirada" | "pronto" };
    setMovidos((m) => ({ ...m, [pessoa.id]: { ...m[pessoa.id], ...mudanca } }));
    try {
      if (aba === "setores") await ctx.acao({ acao: "mover", id: pessoa.id, para: destino });
      else await ctx.acao({ acao: "etapa", id: pessoa.id, etapa: destino });
      ctx.avisar(aba === "setores" ? `${pessoa.nome} → ${col.titulo}` : `${pessoa.nome}: ${col.titulo}`);
      await ctx.recarregar();
      setMovidos((m) => { const c = { ...m }; delete c[pessoa.id]; return c; });
    } catch (err) {
      setMovidos((m) => { const c = { ...m }; delete c[pessoa.id]; return c; });
      ctx.erro(`Não consegui mover ${pessoa.nome}: ${err instanceof Error ? err.message : err}`);
    }
  }

  return (
    <>
      <p className="mb-3 text-xs text-[var(--ink-soft)]">
        {aba === "setores"
          ? "Arraste as fotos entre as colunas para colocar cada pessoa no setor certo. No celular, segure o cartão um instante antes de arrastar."
          : "Cadastre quem ainda não tem foto em “Falta foto”. Depois de enviar a foto, arraste de “Foto tirada” para “Pronto”."}
        {" "}Clique num cartão para editar nome, aniversário e setor.
      </p>
      <DndContext sensors={sensores} collisionDetection={colisao} onDragStart={inicio} onDragEnd={fim} onDragCancel={() => setAtivo(null)}>
        <PalcoRolavel>
          {colunas.map((c) => (
            <ColunaView key={c.id} coluna={c} arrastando={ativo} ctx={ctx} dados={dados} onEditar={setEditando}
              reordenavel={aba === "setores"} />
          ))}
        </PalcoRolavel>
        <DragOverlay dropAnimation={reduzir ? null : { duration: 260, easing: "cubic-bezier(.2,.8,.2,1)" }}>
          {ativo?.tipo === "coluna"
            ? <div className="flex w-72 rotate-[-2deg] items-center gap-2 rounded-2xl border border-[var(--accent)] bg-[var(--card-bg)] px-4 py-3 text-sm font-bold text-[var(--ink)] shadow-2xl">
                <GripVertical size={15} className="text-[var(--accent)]" /> {ativo.titulo}
              </div>
            : ativo && <CartaoVisual pessoa={ativo.pessoa} pendente={ativo.pendente} dados={dados} flutuando />}
        </DragOverlay>
      </DndContext>
      <AnimatePresence>
        {editando && <EditarPessoa pessoa={editando} dados={dados} ctx={ctx} fechar={() => setEditando(null)} />}
      </AnimatePresence>
    </>
  );
}

function ColunaView({ coluna, arrastando, ctx, dados, onEditar, reordenavel }: {
  coluna: Coluna; arrastando: Arrastado | null; ctx: Ctx; dados: DadosQuadro; onEditar: (p: Pessoa) => void; reordenavel?: boolean;
}) {
  const { setNodeRef, isOver } = useDroppable({ id: coluna.id });
  const { setNodeRef: refAlca, attributes: attrAlca, listeners: ouvintesAlca, isDragging: colunaArrastando } =
    useDraggable({ id: `col:${coluna.id}`, data: { tipo: "coluna", coluna: coluna.id, titulo: coluna.titulo }, disabled: !reordenavel });
  const movendoColuna = arrastando?.tipo === "coluna";
  const podeSoltar = movendoColuna
    ? arrastando.coluna !== coluna.id
    : !!arrastando?.pessoa && arrastando.coluna !== coluna.id && coluna.aceita(arrastando.coluna, "foto");
  return (
    <div ref={setNodeRef}
      className={`flex w-72 shrink-0 snap-start flex-col rounded-2xl border transition-all duration-200 ${isOver && podeSoltar
        ? "scale-[1.01] border-[var(--accent)] bg-[color-mix(in_srgb,var(--accent)_8%,var(--card-bg))] shadow-lg"
        : podeSoltar
          ? "border-dashed border-[var(--accent)]/50 bg-[color-mix(in_srgb,var(--line)_35%,var(--card-bg))]"
          : "border-[var(--line)] bg-[color-mix(in_srgb,var(--line)_35%,var(--card-bg))]"}`}>
      <div className={`flex items-center gap-2 px-3 pb-2 pt-3 ${colunaArrastando ? "opacity-40" : ""}`}>
        {reordenavel && (
          <button type="button" ref={refAlca} {...attrAlca} {...ouvintesAlca} data-alca
            title="Arraste para mudar a ordem das colunas" aria-label={`Mover a coluna ${coluna.titulo}`}
            className="-ml-1 cursor-grab touch-none rounded-md p-1 text-[var(--ink-soft)]/50 transition hover:bg-[var(--line)] hover:text-[var(--ink)] active:cursor-grabbing">
            <GripVertical size={15} />
          </button>
        )}
        <span className="grid h-7 w-7 place-items-center rounded-lg" style={{ backgroundColor: `${coluna.cor}1F`, color: coluna.cor }}><coluna.icone size={15} /></span>
        <h3 className="min-w-0 flex-1 truncate text-sm font-bold text-[var(--ink)]">{coluna.titulo}</h3>
        <motion.span key={coluna.itens.length} initial={{ scale: 1.3 }} animate={{ scale: 1 }}
          className="rounded-full bg-[var(--card-bg)] px-2 py-0.5 text-xs font-bold text-[var(--ink-soft)] shadow-sm">{coluna.itens.length}</motion.span>
      </div>
      {coluna.topo && <div className="px-3 pb-2">{coluna.topo}</div>}
      <div className="flex max-h-[62vh] min-h-[120px] flex-col gap-2 overflow-y-auto px-3 pb-3">
        {coluna.itens.length === 0 && (
          <p className="rounded-xl border border-dashed border-[var(--line)] px-3 py-6 text-center text-xs text-[var(--ink-soft)]">{coluna.vazio}</p>
        )}
        {coluna.itens.map((it) => (
          <CartaoArrastavel key={it.chave} chave={it.chave} coluna={coluna.id} pessoa={it.pessoa} pendente={it.pendente}
            dados={dados} ctx={ctx} onEditar={onEditar} />
        ))}
      </div>
    </div>
  );
}

function CartaoArrastavel({ chave, coluna, pessoa, pendente, dados, ctx, onEditar }: {
  chave: string; coluna: string; pessoa?: Pessoa; pendente?: PendenteRH; dados: DadosQuadro; ctx: Ctx; onEditar: (p: Pessoa) => void;
}) {
  const { setNodeRef, attributes, listeners, isDragging } = useDraggable({ id: chave, data: { coluna, pessoa, pendente }, disabled: !pessoa });
  return (
    <motion.div layout="position" ref={setNodeRef} data-cartao {...(pessoa ? { ...attributes, ...listeners } : {})}
      initial={{ opacity: 0, y: 8 }} animate={{ opacity: isDragging ? 0.3 : 1, y: 0 }} transition={{ duration: 0.25 }}
      onClick={() => { if (pessoa) onEditar(pessoa); }}
      className={`touch-manipulation outline-none focus-visible:ring-2 focus-visible:ring-[var(--accent)] ${pessoa ? "cursor-grab active:cursor-grabbing" : ""} rounded-xl`}>
      <CartaoVisual pessoa={pessoa} pendente={pendente} dados={dados} ctx={ctx} />
    </motion.div>
  );
}

function CartaoVisual({ pessoa, pendente, dados, ctx, flutuando }: { pessoa?: Pessoa; pendente?: PendenteRH; dados: DadosQuadro; ctx?: Ctx; flutuando?: boolean }) {
  const nome = pessoa?.nome ?? pendente?.nome ?? "";
  const aniversario = pessoa?.aniversario ?? pendente?.aniversario;
  const setorNome = pessoa?.setorNome ?? dados.setores.find((s) => s.id === pendente?.setorId)?.nome ?? "Sem setor";
  return (
    <div className={`group flex items-center gap-3 rounded-xl border bg-[var(--card-bg)] p-2 transition-shadow ${flutuando
      ? "rotate-[2.5deg] scale-105 border-[var(--accent)] shadow-2xl"
      : `border-[var(--line)] shadow-sm hover:shadow-md ${ehHoje(aniversario) ? "ring-2 ring-amber-300" : ""}`}`}>
      {pessoa
        ? <img src={`/api/thumb?id=${pessoa.id}&sz=160`} alt="" loading="lazy" decoding="async" draggable={false} className="h-16 w-12 shrink-0 rounded-lg object-cover" />
        : <span className="grid h-16 w-12 shrink-0 place-items-center rounded-lg bg-[var(--line)] text-lg font-bold text-[var(--ink-soft)]">{nome[0]?.toUpperCase()}</span>}
      <div className="min-w-0 flex-1">
        <p className="truncate text-sm font-semibold text-[var(--ink)]">{nome}</p>
        <p className="truncate text-[11px] text-[var(--ink-soft)]">{setorNome}</p>
        <p className={`mt-0.5 flex items-center gap-1 text-[11px] ${aniversario ? "text-amber-600" : "text-[var(--ink-soft)]/70"}`}>
          <Cake size={11} /> {aniversario ? fmtAniversario(aniversario, true) : "sem aniversário"}
        </p>
        {pendente && ctx && <EnviarFotoPendente pendente={pendente} dados={dados} ctx={ctx} />}
      </div>
      {pessoa && !flutuando && <GripVertical size={15} className="shrink-0 text-[var(--ink-soft)]/40 transition group-hover:text-[var(--ink-soft)]" />}
    </div>
  );
}

/* ── Palco do quadro: rola para os lados agarrando o fundo, setas e barra visível ── */
function PalcoRolavel({ children }: { children: React.ReactNode }) {
  const ref = useRef<HTMLDivElement>(null);
  const puxando = useRef<{ x: number; inicio: number } | null>(null);
  const [agarrado, setAgarrado] = useState(false);

  function baixar(e: React.PointerEvent<HTMLDivElement>) {
    if (e.button !== 0 || e.pointerType !== "mouse") return;
    // Só no fundo: cartões, alças, botões e campos continuam com o comportamento normal
    if ((e.target as HTMLElement).closest("[data-cartao],[data-alca],button,input,select,textarea,a,form")) return;
    puxando.current = { x: e.clientX, inicio: ref.current?.scrollLeft ?? 0 };
    setAgarrado(true);
    (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId);
  }
  function mover(e: React.PointerEvent<HTMLDivElement>) {
    if (!puxando.current || !ref.current) return;
    ref.current.scrollLeft = puxando.current.inicio - (e.clientX - puxando.current.x);
  }
  function soltar() { puxando.current = null; setAgarrado(false); }
  const rolar = (d: number) => ref.current?.scrollBy({ left: d, behavior: "smooth" });

  return (
    <div className="relative">
      <div ref={ref} onPointerDown={baixar} onPointerMove={mover} onPointerUp={soltar} onPointerCancel={soltar}
        className={`quadro-scroll -mx-4 flex gap-4 overflow-x-auto px-4 pb-3 lg:-mx-0 lg:px-0 ${agarrado ? "cursor-grabbing select-none" : "cursor-grab"}`}>
        {children}
        <div className="w-2 shrink-0" aria-hidden />
      </div>
      <button type="button" onClick={() => rolar(-340)} aria-label="Ver colunas à esquerda"
        className="absolute -left-3 top-24 z-10 hidden h-10 w-10 place-items-center rounded-full border border-[var(--line)] bg-[var(--card-bg)] text-[var(--ink)] shadow-lg transition hover:scale-110 lg:grid">
        <ChevronLeft size={18} />
      </button>
      <button type="button" onClick={() => rolar(340)} aria-label="Ver colunas à direita"
        className="absolute -right-3 top-24 z-10 hidden h-10 w-10 place-items-center rounded-full border border-[var(--line)] bg-[var(--card-bg)] text-[var(--ink)] shadow-lg transition hover:scale-110 lg:grid">
        <ChevronRight size={18} />
      </button>
    </div>
  );
}

/* ── Botões e formulários dos quadros ────────────────────── */
function BotaoEnviar({ setorId, ctx, rotulo }: { setorId: string; ctx: Ctx; rotulo: string }) {
  const ref = useRef<HTMLInputElement>(null);
  const [prog, setProg] = useState<{ f: number; t: number } | null>(null);
  async function enviar(files: FileList | null) {
    if (!files?.length) return;
    const lista = Array.from(files);
    setProg({ f: 0, t: lista.length });
    const falhas = await enviarFotos(setorId, lista, {}, (f, t) => setProg({ f, t }));
    setProg(null);
    if (ref.current) ref.current.value = "";
    await ctx.recarregar();
    if (falhas.length) ctx.erro(`Não enviou: ${falhas.join(", ")}`); else ctx.avisar(`${lista.length} foto(s) enviada(s)`);
  }
  return (
    <>
      <input ref={ref} type="file" accept="image/*" multiple hidden onChange={(e) => enviar(e.target.files)} />
      <button onClick={() => ref.current?.click()} disabled={!!prog}
        className="flex w-full items-center justify-center gap-1.5 rounded-lg border border-dashed border-[var(--line)] py-1.5 text-xs font-semibold text-[var(--ink-soft)] transition hover:border-[var(--accent)] hover:text-[var(--accent)] disabled:opacity-60">
        {prog ? <><Loader2 size={13} className="animate-spin" /> {prog.f}/{prog.t}</> : <><Upload size={13} /> {rotulo}</>}
      </button>
    </>
  );
}

function EnviarFotoPendente({ pendente, dados, ctx }: { pendente: PendenteRH; dados: DadosQuadro; ctx: Ctx }) {
  const ref = useRef<HTMLInputElement>(null);
  const [enviando, setEnviando] = useState(false);
  async function enviar(files: FileList | null) {
    if (!files?.[0]) return;
    setEnviando(true);
    const falhas = await enviarFotos(pendente.setorId ?? dados.area.folder_id, [files[0]], { nome: pendente.nome, pendenteId: pendente.id });
    setEnviando(false);
    await ctx.recarregar();
    if (falhas.length) ctx.erro("Não consegui enviar a foto"); else ctx.avisar(`Foto de ${pendente.nome} enviada`);
  }
  async function remover() {
    if (!confirm(`Tirar ${pendente.nome} da lista?`)) return;
    try { await ctx.acao({ acao: "pendente-del", pid: pendente.id }); await ctx.recarregar(); } catch (e) { ctx.erro(String(e)); }
  }
  return (
    <div className="mt-1.5 flex items-center gap-1.5">
      <input ref={ref} type="file" accept="image/*" hidden onChange={(e) => enviar(e.target.files)} />
      <button onClick={() => ref.current?.click()} disabled={enviando}
        className="inline-flex items-center gap-1 rounded-md bg-[#2E7DD1] px-2 py-1 text-[11px] font-bold text-white disabled:opacity-60">
        {enviando ? <Loader2 size={11} className="animate-spin" /> : <Camera size={11} />} Enviar foto
      </button>
      <button onClick={remover} aria-label="Remover da lista" className="rounded-md p-1 text-[var(--ink-soft)] hover:bg-red-50 hover:text-red-500"><Trash2 size={12} /></button>
    </div>
  );
}

function SeletorAniversario({ dia, mes, setDia, setMes }: { dia: string; mes: string; setDia: (v: string) => void; setMes: (v: string) => void }) {
  return (
    <div className="flex items-center gap-1.5">
      <Cake size={14} className="shrink-0 text-[var(--ink-soft)]" />
      <select value={dia} onChange={(e) => setDia(e.target.value)} aria-label="Dia"
        className="min-w-0 flex-1 rounded-lg border border-[var(--line)] bg-[var(--card-bg)] px-2 py-1.5 text-sm text-[var(--ink)]">
        <option value="">Dia</option>
        {Array.from({ length: 31 }, (_, i) => <option key={i} value={i + 1}>{i + 1}</option>)}
      </select>
      <select value={mes} onChange={(e) => setMes(e.target.value)} aria-label="Mês"
        className="min-w-0 flex-[2] rounded-lg border border-[var(--line)] bg-[var(--card-bg)] px-2 py-1.5 text-sm text-[var(--ink)]">
        <option value="">Mês</option>
        {MESES.map((m, i) => <option key={m} value={i + 1}>{m}</option>)}
      </select>
    </div>
  );
}

const juntarAniversario = (dia: string, mes: string) => (dia && mes ? `${mes.padStart(2, "0")}-${dia.padStart(2, "0")}` : "");

function NovaPessoa({ dados, ctx }: { dados: DadosQuadro; ctx: Ctx }) {
  const [aberto, setAberto] = useState(false);
  const [nome, setNome] = useState("");
  const [setorId, setSetorId] = useState("");
  const [dia, setDia] = useState("");
  const [mes, setMes] = useState("");
  const [salvando, setSalvando] = useState(false);
  async function salvar(e: React.FormEvent) {
    e.preventDefault();
    if (!nome.trim()) return;
    setSalvando(true);
    try {
      await ctx.acao({ acao: "pendente-add", nome, setorId, aniversario: juntarAniversario(dia, mes) });
      setNome(""); setDia(""); setMes(""); setAberto(false);
      await ctx.recarregar();
      ctx.avisar("Pessoa adicionada");
    } catch (err) { ctx.erro(String(err instanceof Error ? err.message : err)); }
    setSalvando(false);
  }
  if (!aberto) {
    return (
      <button onClick={() => setAberto(true)}
        className="flex w-full items-center justify-center gap-1.5 rounded-lg border border-dashed border-[var(--line)] py-1.5 text-xs font-semibold text-[var(--ink-soft)] transition hover:border-[var(--accent)] hover:text-[var(--accent)]">
        <Plus size={13} /> Adicionar pessoa
      </button>
    );
  }
  return (
    <motion.form initial={{ opacity: 0, height: 0 }} animate={{ opacity: 1, height: "auto" }} onSubmit={salvar}
      className="space-y-2 overflow-hidden rounded-xl border border-[var(--line)] bg-[var(--card-bg)] p-2.5">
      <input autoFocus value={nome} onChange={(e) => setNome(e.target.value)} placeholder="Nome completo"
        className="w-full rounded-lg border border-[var(--line)] bg-transparent px-2 py-1.5 text-sm text-[var(--ink)] focus:border-[var(--accent)] focus:outline-none" />
      <select value={setorId} onChange={(e) => setSetorId(e.target.value)}
        className="w-full rounded-lg border border-[var(--line)] bg-[var(--card-bg)] px-2 py-1.5 text-sm text-[var(--ink)]">
        <option value="">Setor (opcional)</option>
        {dados.setores.map((s) => <option key={s.id} value={s.id}>{s.nome}</option>)}
      </select>
      <SeletorAniversario dia={dia} mes={mes} setDia={setDia} setMes={setMes} />
      <div className="flex justify-end gap-2">
        <button type="button" onClick={() => setAberto(false)} className="rounded-lg px-2.5 py-1 text-xs text-[var(--ink-soft)]">Cancelar</button>
        <button disabled={salvando || !nome.trim()} className="inline-flex items-center gap-1 rounded-lg bg-[#2E7DD1] px-3 py-1 text-xs font-bold text-white disabled:opacity-40">
          {salvando && <Loader2 size={12} className="animate-spin" />} Adicionar
        </button>
      </div>
    </motion.form>
  );
}

function EditarPessoa({ pessoa, dados, ctx, fechar }: { pessoa: Pessoa; dados: DadosQuadro; ctx: Ctx; fechar: () => void }) {
  const p = partes(pessoa.aniversario);
  const [nome, setNome] = useState(pessoa.nome);
  const [dia, setDia] = useState(p ? String(p.dia) : "");
  const [mes, setMes] = useState(p ? String(p.mes) : "");
  const [setorId, setSetorId] = useState(pessoa.setorId);
  const [etapa, setEtapa] = useState<"tirada" | "pronto">(pessoa.etapa === "tirada" ? "tirada" : "pronto");
  const [salvando, setSalvando] = useState(false);

  async function salvar(e: React.FormEvent) {
    e.preventDefault();
    setSalvando(true);
    try {
      const aniversario = juntarAniversario(dia, mes);
      const dadosFoto: Record<string, unknown> = { acao: "dados-foto", id: pessoa.id };
      if (nome.trim() && nome !== pessoa.nome) dadosFoto.nome = nome.trim();
      if (aniversario !== (pessoa.aniversario ?? "")) dadosFoto.aniversario = aniversario;
      if (Object.keys(dadosFoto).length > 2) await ctx.acao(dadosFoto);
      if (setorId !== pessoa.setorId) await ctx.acao({ acao: "mover", id: pessoa.id, para: setorId });
      if (etapa !== (pessoa.etapa === "tirada" ? "tirada" : "pronto")) await ctx.acao({ acao: "etapa", id: pessoa.id, etapa });
      await ctx.recarregar();
      ctx.avisar(`${nome} atualizado`);
      fechar();
    } catch (err) { ctx.erro(String(err instanceof Error ? err.message : err)); }
    setSalvando(false);
  }
  async function apagar() {
    if (!confirm(`Apagar a foto de ${pessoa.nome}?\nVai para a lixeira do Drive (dá para recuperar por 30 dias).`)) return;
    try { await ctx.acao({ acao: "apagar", id: pessoa.id }); await ctx.recarregar(); ctx.avisar("Foto apagada"); fechar(); }
    catch (err) { ctx.erro(String(err)); }
  }

  return (
    <motion.div className="fixed inset-0 z-[80] flex items-end justify-center bg-[#06142A]/70 p-0 backdrop-blur-sm sm:items-center sm:p-4"
      initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} onClick={fechar}>
      <motion.form onSubmit={salvar} onClick={(e) => e.stopPropagation()}
        initial={{ y: 40, opacity: 0 }} animate={{ y: 0, opacity: 1 }} exit={{ y: 30, opacity: 0 }}
        transition={{ type: "spring", stiffness: 280, damping: 28 }}
        className="w-full max-w-md overflow-hidden rounded-t-3xl bg-[var(--card-bg)] shadow-2xl sm:rounded-3xl">
        <div className="flex gap-4 p-5">
          <img src={`/api/thumb?id=${pessoa.id}&sz=300`} alt="" className="h-32 w-24 shrink-0 rounded-2xl object-cover shadow" />
          <div className="min-w-0 flex-1 space-y-2.5">
            <label className="block text-xs font-semibold text-[var(--ink-soft)]">Nome
              <input value={nome} onChange={(e) => setNome(e.target.value)}
                className="mt-1 w-full rounded-lg border border-[var(--line)] bg-transparent px-2.5 py-1.5 text-sm font-semibold text-[var(--ink)] focus:border-[var(--accent)] focus:outline-none" />
            </label>
            <div className="text-xs font-semibold text-[var(--ink-soft)]">Aniversário<div className="mt-1"><SeletorAniversario dia={dia} mes={mes} setDia={setDia} setMes={setMes} /></div></div>
          </div>
        </div>
        <div className="grid grid-cols-2 gap-3 px-5">
          <label className="text-xs font-semibold text-[var(--ink-soft)]">Setor
            <select value={setorId} onChange={(e) => setSetorId(e.target.value)}
              className="mt-1 w-full rounded-lg border border-[var(--line)] bg-[var(--card-bg)] px-2 py-1.5 text-sm text-[var(--ink)]">
              <option value={dados.area.folder_id}>A organizar</option>
              {dados.setores.map((s) => <option key={s.id} value={s.id}>{s.nome}</option>)}
            </select>
          </label>
          <label className="text-xs font-semibold text-[var(--ink-soft)]">Andamento
            <select value={etapa} onChange={(e) => setEtapa(e.target.value as "tirada" | "pronto")}
              className="mt-1 w-full rounded-lg border border-[var(--line)] bg-[var(--card-bg)] px-2 py-1.5 text-sm text-[var(--ink)]">
              <option value="tirada">Foto tirada</option>
              <option value="pronto">Pronto</option>
            </select>
          </label>
        </div>
        <div className="mt-5 flex items-center justify-between gap-2 border-t border-[var(--line)] px-5 py-3">
          <button type="button" onClick={apagar} className="inline-flex items-center gap-1.5 rounded-lg px-2 py-1.5 text-sm text-red-500 hover:bg-red-50"><Trash2 size={14} /> Apagar</button>
          <div className="flex gap-2">
            <button type="button" onClick={fechar} className="rounded-lg px-3 py-1.5 text-sm text-[var(--ink-soft)]">Cancelar</button>
            <button disabled={salvando} className="inline-flex items-center gap-1.5 rounded-lg bg-[#2E7DD1] px-4 py-1.5 text-sm font-bold text-white disabled:opacity-50">
              {salvando && <Loader2 size={14} className="animate-spin" />} Salvar
            </button>
          </div>
        </div>
      </motion.form>
    </motion.div>
  );
}

/* ── Abas ─────────────────────────────────────────────────── */
export function AbasRH({ aba, setAba, contagem }: { aba: Aba; setAba: (a: Aba) => void; contagem: Record<Aba, number> }) {
  const abas: { id: Aba; rotulo: string; icone: typeof Inbox }[] = [
    { id: "setores", rotulo: "Quadro por setor", icone: FolderInput },
    { id: "andamento", rotulo: "Andamento", icone: CalendarClock },
    { id: "lista", rotulo: "Lista e setores", icone: ClipboardList },
  ];
  return (
    <div className="no-scrollbar flex gap-1 overflow-x-auto rounded-2xl border border-[var(--line)] bg-[var(--card-bg)] p-1">
      {abas.map((a) => (
        <button key={a.id} onClick={() => setAba(a.id)}
          className={`relative flex shrink-0 items-center gap-2 rounded-xl px-4 py-2 text-sm font-semibold transition-colors ${aba === a.id ? "text-white" : "text-[var(--ink-soft)] hover:text-[var(--ink)]"}`}>
          {aba === a.id && <motion.span layoutId="aba-rh" className="absolute inset-0 rounded-xl bg-[#2E7DD1] shadow" transition={{ type: "spring", stiffness: 380, damping: 32 }} />}
          <a.icone size={15} className="relative" />
          <span className="relative">{a.rotulo}</span>
          {contagem[a.id] > 0 && <span className={`relative rounded-full px-1.5 text-[11px] font-bold ${aba === a.id ? "bg-white/25" : "bg-[var(--line)]"}`}>{contagem[a.id]}</span>}
        </button>
      ))}
    </div>
  );
}

