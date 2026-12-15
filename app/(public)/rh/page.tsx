"use client";
import { useCallback, useEffect, useRef, useState } from "react";
import Link from "next/link";
import { signIn } from "next-auth/react";
import { MESES, fmtAniversario, partes, ehHoje, ehEsteMes } from "@/lib/aniversario";
import { AnimatePresence, motion } from "framer-motion";
import { PainelRH, QuadroRH, AbasRH, type Aba, type DadosQuadro } from "./QuadroRH";
import {
  Users, FolderPlus, Upload, Trash2, Pencil, Check, X, Loader2, Lock, Copy, ScanFace,
  ExternalLink, ChevronDown, ChevronRight, Search, UserPlus, Building2, Eye, Cake,
} from "lucide-react";

interface Foto  { id: string; nome: string; aniversario?: string; etapa?: "tirada" | "pronto" }
interface Setor { id: string; nome: string; fotos: Foto[] }
interface Dados {
  usuario: { email: string; nome: string; isAdmin: boolean };
  area: { id: string; nome: string; senha: string; folder_id: string } | null;
  setores: Setor[];
  equipe?: string[];
  leitores?: string[];
  organizar?: Foto[];
  quadro?: DadosQuadro["quadro"];
}

async function acao(body: Record<string, unknown>) {
  const r = await fetch("/api/rh", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) });
  const j = await r.json().catch(() => ({}));
  if (!r.ok) throw new Error(j.error ?? "Erro");
  return j;
}

export default function AreaRHPage() {
  const [dados,   setDados]   = useState<Dados | null>(null);
  const [negado,  setNegado]  = useState(false);
  const [erro,    setErro]    = useState("");
  const [ocupado, setOcupado] = useState("");
  const [aviso,   setAviso]   = useState("");
  const [aba,     setAba]     = useState<Aba>("setores");

  const carregar = useCallback(async () => {
    const r = await fetch("/api/rh", { cache: "no-store" });
    if (r.status === 403) { setNegado(true); return; }
    const j = await r.json().catch(() => null);
    if (!r.ok || !j) { setErro(j?.error ?? "Não foi possível carregar."); return; }
    setDados(j);
  }, []);

  useEffect(() => { carregar(); }, [carregar]);

  function avisar(t: string) { setAviso(t); window.setTimeout(() => setAviso(""), 2600); }

  async function rodar(rotulo: string, fn: () => Promise<unknown>, ok?: string) {
    setOcupado(rotulo); setErro("");
    try { await fn(); await carregar(); if (ok) avisar(ok); }
    catch (e) { setErro(e instanceof Error ? e.message : String(e)); }
    finally { setOcupado(""); }
  }

  if (negado) {
    return (
      <div className="mx-auto flex max-w-md flex-col items-center px-6 py-24 text-center">
        <div className="mb-4 grid h-14 w-14 place-items-center rounded-2xl gradient-primary text-white shadow"><Lock size={24} /></div>
        <h1 className="font-display text-2xl font-bold text-[var(--ink)]">Área RH</h1>
        <p className="mt-2 mb-6 text-sm text-[var(--ink-soft)]">
          Entre com a conta Google cadastrada pelo administrador pra gerenciar as fotos dos funcionários.
        </p>
        <button onClick={() => signIn("google", { redirectTo: "/rh" }, { scope: "openid email profile", prompt: "select_account", access_type: "online" })}
          className="btn-primary">Entrar com Google</button>
      </div>
    );
  }

  if (!dados) {
    return (
      <div className="flex min-h-[60vh] items-center justify-center">
        {erro ? <p className="text-sm text-red-500">{erro}</p> : <Loader2 size={30} className="animate-spin text-[#2E7DD1]" />}
      </div>
    );
  }

  const { area, setores, usuario } = dados;
  const totalFotos = setores.reduce((s, x) => s + x.fotos.length, 0);
  const dadosQuadro: DadosQuadro | null = area ? {
    area: { id: area.id, folder_id: area.folder_id },
    setores, organizar: dados.organizar ?? [], quadro: dados.quadro ?? { pendentes: [], notas: [] },
  } : null;
  const ctx = {
    acao, recarregar: carregar, avisar,
    erro: (t: string) => { setErro(t); window.setTimeout(() => setErro(""), 6000); },
  };

  return (
    <div className="mx-auto max-w-7xl space-y-6 px-4 py-10 lg:px-8">
      <header className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <p className="mb-1 text-xs font-semibold uppercase tracking-[0.16em] text-[var(--accent)]">Área RH</p>
          <h1 className="font-display text-3xl font-extrabold text-[var(--ink)]">Fotos dos funcionários</h1>
          <p className="mt-1 text-sm text-[var(--ink-soft)]">
            Olá, {usuario.nome.split(" ")[0]}. Organize as fotos por setor; tudo fica em ordem alfabética.
          </p>
        </div>
        {usuario.isAdmin && (
          <Link href="/admin" className="inline-flex items-center gap-1.5 text-sm font-semibold text-[var(--accent)] hover:underline">
            Painel admin <ExternalLink size={14} />
          </Link>
        )}
      </header>

      {/* Avisos flutuantes (não empurram a página) */}
      <div className="pointer-events-none fixed inset-x-0 bottom-24 z-[90] flex flex-col items-center gap-2 px-4 lg:bottom-8">
        <AnimatePresence>
          {aviso && (
            <motion.div key="aviso" initial={{ opacity: 0, y: 20, scale: 0.95 }} animate={{ opacity: 1, y: 0, scale: 1 }} exit={{ opacity: 0, y: 10 }}
              className="rounded-full px-5 py-2.5 text-sm font-semibold text-white shadow-xl" style={{ backgroundColor: "#059669" }}>{aviso}</motion.div>
          )}
          {erro && (
            <motion.div key="erro" initial={{ opacity: 0, y: 20, scale: 0.95 }} animate={{ opacity: 1, y: 0, scale: 1 }} exit={{ opacity: 0, y: 10 }}
              className="max-w-lg rounded-2xl px-5 py-2.5 text-sm font-semibold text-white shadow-xl" style={{ backgroundColor: "#DC2626" }}>{erro}</motion.div>
          )}
        </AnimatePresence>
      </div>

      {!area ? (
        <CriarArea ocupado={!!ocupado} onCriar={() => rodar("criar", () => acao({ acao: "criar-area" }), "Área criada!")} />
      ) : (
        <>
          {dadosQuadro && <PainelRH dados={dadosQuadro} ctx={ctx} irPara={setAba} />}

          <ConfigArea area={area} totalFotos={totalFotos} setores={setores} ocupado={ocupado}
            totalLiberados={dados.leitores?.length}
            onIndexar={() => rodar("indexar", async () => {
              const r = await fetch("/api/indexar-remoto/iniciar", {
                method: "POST", headers: { "Content-Type": "application/json" },
                body: JSON.stringify({ eventoId: area.id, eventoNome: area.nome, folderId: area.folder_id, folderIds: setores.map(s => s.id) }),
              });
              if (!r.ok) throw new Error((await r.json().catch(() => ({}))).error ?? "Falha ao iniciar a busca por rosto");
            }, "Busca por rosto atualizando — leva alguns minutos")}
            onAviso={avisar} />

          <AbasRH aba={aba} setAba={setAba} contagem={{
            setores: dados.organizar?.length ?? 0,
            andamento: (dados.quadro?.pendentes.length ?? 0) + setores.reduce((n, x) => n + x.fotos.filter((f) => f.etapa === "tirada").length, 0),
            lista: 0,
          }} />

          <AnimatePresence mode="wait">
            <motion.div key={aba} initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: -6 }} transition={{ duration: 0.25 }}
              className="space-y-6">
              {dadosQuadro && aba === "setores" && <QuadroRH dados={dadosQuadro} ctx={ctx} aba="setores" />}
              {dadosQuadro && aba === "andamento" && <QuadroRH dados={dadosQuadro} ctx={ctx} aba="andamento" />}
              {aba === "lista" && (
                <>
                  <NovoSetor ocupado={!!ocupado} onCriar={(nome) => rodar("setor", () => acao({ acao: "criar-setor", nome }), `Setor "${nome}" criado`)} />

                  {setores.length === 0 ? (
                    <div className="rounded-2xl border border-dashed border-[var(--line)] p-10 text-center text-sm text-[var(--ink-soft)]">
                      Nenhum setor ainda. Crie o primeiro acima (ex: Comercial, Financeiro, RH).
                    </div>
                  ) : (
                    <div className="space-y-4">
                      {/* Fotos soltas na pasta principal (sem setor) — aberta por padrão */}
                      {(dados.organizar?.length ?? 0) > 0 && (
                        <SetorCard key="organizar" fixo abertoInicial
                          setor={{ id: area.folder_id, nome: "A organizar", fotos: dados.organizar ?? [] }}
                          destinos={[{ id: area.folder_id, nome: "A organizar" }, ...setores.map((x) => ({ id: x.id, nome: x.nome }))]}
                          onRecarregar={carregar} onErro={setErro} onAviso={avisar}
                          onAcao={(rotulo, body, ok) => rodar(rotulo, () => acao(body), ok)} ocupado={ocupado} />
                      )}
                      {setores.map((s) => (
                        <SetorCard key={s.id} setor={s} destinos={[{ id: area.folder_id, nome: "A organizar" }, ...setores.map((x) => ({ id: x.id, nome: x.nome }))]} onRecarregar={carregar} onErro={setErro} onAviso={avisar}
                          onAcao={(rotulo, body, ok) => rodar(rotulo, () => acao(body), ok)} ocupado={ocupado} />
                      ))}
                    </div>
                  )}
                </>
              )}
            </motion.div>
          </AnimatePresence>
        </>
      )}

      {usuario.isAdmin && area && dados.leitores && (
        <ListaEmails titulo="Quem pode ver as fotos" icone={<Eye size={18} />} emails={dados.leitores} ocupado={!!ocupado}
          descricao="Só estes e-mails (com login Google) abrem a página de fotos dos funcionários. Só o admin edita esta lista."
          placeholder="email@gmail.com (pode colar vários)"
          onSalvar={(emails) => rodar("leitores", () => acao({ acao: "leitores", emails }), "Lista de acesso atualizada")} />
      )}

      {usuario.isAdmin && dados.equipe && (
        <ListaEmails titulo="Equipe do RH" icone={<UserPlus size={18} />} emails={dados.equipe} ocupado={!!ocupado}
          descricao="Quem estiver aqui entra com o Google e vê a Área RH (organiza as fotos dos funcionários, sem o painel admin)."
          placeholder="email@gmail.com da pessoa do RH"
          onSalvar={(emails) => rodar("equipe", () => acao({ acao: "equipe", emails }), "Equipe do RH atualizada")} />
      )}
    </div>
  );
}

/* ── Criar área ──────────────────────────────────────────── */
function CriarArea({ ocupado, onCriar }: { ocupado: boolean; onCriar: () => void }) {
  return (
    <section className="rounded-2xl border border-[var(--line)] bg-[var(--card-bg)] p-8 text-center">
      <div className="mx-auto mb-4 grid h-14 w-14 place-items-center rounded-2xl gradient-primary text-white shadow"><Users size={24} /></div>
      <h2 className="font-display text-xl font-bold text-[var(--ink)]">Criar a área de fotos dos funcionários</h2>
      <p className="mx-auto mt-2 mb-6 max-w-md text-sm text-[var(--ink-soft)]">
        Cria uma pasta no Drive e uma página escondida (não aparece no site). Só entra quem fizer login
        com Google usando um e-mail que o admin liberou.
      </p>
      <div className="mx-auto flex max-w-sm justify-center gap-2">
        <button disabled={ocupado} onClick={() => onCriar()} className="btn-primary btn-sm">
          {ocupado ? <Loader2 size={15} className="animate-spin" /> : "Criar"}
        </button>
      </div>
    </section>
  );
}

/* ── Link, quem vê e busca por rosto ─────────────────────── */
function ConfigArea({ area, totalFotos, setores, ocupado, totalLiberados, onIndexar, onAviso }: {
  area: NonNullable<Dados["area"]>; totalFotos: number; setores: Setor[]; ocupado: string;
  totalLiberados?: number; onIndexar: () => void; onAviso: (t: string) => void;
}) {
  const link = typeof window !== "undefined" ? `${window.location.origin}/funcionarios` : "";
  return (
    <section className="grid gap-4 rounded-2xl border border-[var(--line)] bg-[var(--card-bg)] p-5 lg:grid-cols-[1fr_1fr_auto]">
      <div className="min-w-0">
        <p className="mb-1.5 text-xs font-bold uppercase tracking-wide text-[var(--ink-soft)]">Link da página (envie aos funcionários)</p>
        <div className="flex gap-2">
          <code className="min-w-0 flex-1 truncate rounded-lg border border-[var(--line)] px-3 py-2 text-xs text-[var(--ink)]">{link}</code>
          <button onClick={() => { navigator.clipboard.writeText(link); onAviso("Link copiado"); }}
            className="inline-flex shrink-0 items-center gap-1 rounded-lg bg-[#2E7DD1] px-3 py-2 text-xs font-bold text-white"><Copy size={13} /> Copiar</button>
          <a href="/funcionarios" target="_blank" rel="noreferrer"
            className="inline-flex shrink-0 items-center rounded-lg border border-[var(--line)] px-2.5 text-[var(--ink-soft)] hover:text-[var(--accent)]" title="Abrir página"><ExternalLink size={14} /></a>
        </div>
        <p className="mt-1.5 text-xs text-[var(--ink-soft)]">{setores.length} setores · {totalFotos} fotos</p>
      </div>
      <div>
        <p className="mb-1.5 text-xs font-bold uppercase tracking-wide text-[var(--ink-soft)]">Quem pode ver</p>
        <p className="flex items-center gap-2 text-sm text-[var(--ink)]">
          <Lock size={14} className="text-[#2E7DD1]" />
          Login Google com e-mail liberado
          {typeof totalLiberados === "number" && <span className="text-[var(--ink-soft)]">· {totalLiberados} liberado(s)</span>}
        </p>
        <p className="mt-1.5 text-xs text-[var(--ink-soft)]">Admin e equipe do RH sempre veem. A senha antiga não vale mais.</p>
      </div>
      <div className="flex items-end">
        <button disabled={!!ocupado || totalFotos === 0} onClick={onIndexar}
          className="inline-flex w-full items-center justify-center gap-2 rounded-lg border border-[#2E7DD1] px-4 py-2 text-sm font-bold text-[#2E7DD1] hover:bg-[#2E7DD1]/10 disabled:opacity-40"
          title="Depois de enviar fotos novas, atualize pra elas aparecerem na busca por rosto">
          {ocupado === "indexar" ? <Loader2 size={15} className="animate-spin" /> : <ScanFace size={15} />} Atualizar busca por rosto
        </button>
      </div>
    </section>
  );
}

/* ── Novo setor ──────────────────────────────────────────── */
function NovoSetor({ ocupado, onCriar }: { ocupado: boolean; onCriar: (nome: string) => void }) {
  const [nome, setNome] = useState("");
  return (
    <form onSubmit={e => { e.preventDefault(); if (nome.trim()) { onCriar(nome.trim()); setNome(""); } }}
      className="flex gap-2">
      <div className="relative flex-1">
        <Building2 size={15} className="absolute left-3 top-1/2 -translate-y-1/2 text-[var(--ink-soft)]" />
        <input value={nome} onChange={e => setNome(e.target.value)} placeholder="Novo setor (ex: Comercial)"
          className="w-full rounded-xl border border-[var(--line)] bg-[var(--card-bg)] py-2.5 pl-9 pr-3 text-sm text-[var(--ink)] focus:border-[#2E7DD1] focus:outline-none" />
      </div>
      <button disabled={ocupado || !nome.trim()} className="btn-primary btn-sm disabled:opacity-40"><FolderPlus size={15} /> Criar setor</button>
    </form>
  );
}

/* ── Setor: fotos em ordem alfabética, enviar, renomear, apagar ─ */
function SetorCard({ setor, destinos, ocupado, onAcao, onRecarregar, onErro, onAviso, fixo = false, abertoInicial = false }: {
  setor: Setor; destinos: { id: string; nome: string }[]; ocupado: string;
  /** Pasta principal ("A organizar"): sem renomear/apagar */
  fixo?: boolean; abertoInicial?: boolean;
  onAcao: (rotulo: string, body: Record<string, unknown>, ok?: string) => void;
  onRecarregar: () => Promise<void>; onErro: (e: string) => void; onAviso: (t: string) => void;
}) {
  const [aberto,    setAberto]    = useState(abertoInicial);
  const [busca,     setBusca]     = useState("");
  const [enviando,  setEnviando]  = useState<{ feitos: number; total: number } | null>(null);
  const [editNome,  setEditNome]  = useState<string | null>(null);
  const inputRef = useRef<HTMLInputElement>(null);

  async function enviar(files: FileList | null) {
    if (!files?.length) return;
    const lista = Array.from(files);
    setEnviando({ feitos: 0, total: lista.length });
    const falhas: string[] = [];
    for (let i = 0; i < lista.length; i++) {
      const fd = new FormData();
      fd.append("setorId", setor.id);
      fd.append("arquivo", lista[i]);
      const r = await fetch("/api/rh/upload", { method: "POST", body: fd }).catch(() => null);
      if (!r?.ok) falhas.push(lista[i].name);
      setEnviando({ feitos: i + 1, total: lista.length });
    }
    setEnviando(null);
    if (inputRef.current) inputRef.current.value = "";
    await onRecarregar();
    setAberto(true);
    if (falhas.length) onErro(`Não enviou: ${falhas.join(", ")}`);
    else onAviso(`${lista.length} foto(s) enviada(s) para ${setor.nome}`);
  }

  const fotos = busca ? setor.fotos.filter(f => f.nome.toLowerCase().includes(busca.toLowerCase())) : setor.fotos;

  return (
    <section className="overflow-hidden rounded-2xl border border-[var(--line)] bg-[var(--card-bg)]">
      <div className="flex flex-wrap items-center gap-3 px-5 py-4">
        <button onClick={() => setAberto(a => !a)} className="flex min-w-0 flex-1 items-center gap-3 text-left">
          {aberto ? <ChevronDown size={18} className="text-[var(--ink-soft)]" /> : <ChevronRight size={18} className="text-[var(--ink-soft)]" />}
          {editNome === null ? (
            <span className="font-display truncate text-lg font-bold text-[var(--ink)]">{setor.nome}</span>
          ) : (
            <input autoFocus value={editNome} onClick={e => e.stopPropagation()} onChange={e => setEditNome(e.target.value)}
              onKeyDown={e => { if (e.key === "Enter") { onAcao("renomear", { acao: "renomear-setor", id: setor.id, nome: editNome }); setEditNome(null); } if (e.key === "Escape") setEditNome(null); }}
              className="min-w-0 flex-1 rounded-lg border border-[#2E7DD1] bg-transparent px-2 py-1 text-base font-bold text-[var(--ink)] focus:outline-none" />
          )}
          <span className="shrink-0 rounded-full bg-[color-mix(in_srgb,var(--accent)_12%,transparent)] px-2.5 py-0.5 text-xs font-bold text-[var(--accent)]">
            {setor.fotos.length} {setor.fotos.length === 1 ? "foto" : "fotos"}
          </span>
        </button>
        <div className="flex items-center gap-1.5">
          {!fixo && (<>
          <button title="Renomear setor" onClick={() => setEditNome(editNome === null ? setor.nome : null)}
            className="rounded-lg p-2 text-[var(--ink-soft)] hover:bg-[var(--line)]"><Pencil size={15} /></button>
          <button title="Apagar setor"
            onClick={() => { if (confirm(`Apagar o setor "${setor.nome}" e as ${setor.fotos.length} fotos dele?\nVai pra lixeira do Drive (dá pra recuperar por 30 dias).`)) onAcao("apagar", { acao: "apagar", id: setor.id }, "Setor apagado"); }}
            className="rounded-lg p-2 text-[var(--ink-soft)] hover:bg-red-50 hover:text-red-500"><Trash2 size={15} /></button>
          </>)}
          <input ref={inputRef} type="file" accept="image/*" multiple hidden onChange={e => enviar(e.target.files)} />
          <button disabled={!!enviando || !!ocupado} onClick={() => inputRef.current?.click()} className="btn-primary btn-sm disabled:opacity-50">
            {enviando ? <><Loader2 size={14} className="animate-spin" /> {enviando.feitos}/{enviando.total}</> : <><Upload size={14} /> Enviar fotos</>}
          </button>
        </div>
      </div>

      {aberto && (
        <div className="border-t border-[var(--line)] px-5 py-4">
          <p className="mb-3 text-xs text-[var(--ink-soft)]">
            O nome da foto é o nome do funcionário (é por ele que fica a ordem alfabética). Clique no lápis pra corrigir o nome e colocar o aniversário.
          </p>
          {setor.fotos.length > 8 && (
            <div className="relative mb-3 max-w-xs">
              <Search size={14} className="absolute left-3 top-1/2 -translate-y-1/2 text-[var(--ink-soft)]" />
              <input value={busca} onChange={e => setBusca(e.target.value)} placeholder="Procurar nome"
                className="w-full rounded-lg border border-[var(--line)] bg-transparent py-2 pl-8 pr-3 text-sm text-[var(--ink)] focus:outline-none" />
            </div>
          )}
          {fotos.length === 0 ? (
            <p className="py-6 text-center text-sm text-[var(--ink-soft)]">Nenhuma foto. Use “Enviar fotos”.</p>
          ) : (
            <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-6">
              {fotos.map(f => <FotoItem key={f.id} foto={f} setorId={setor.id} destinos={destinos} onAcao={onAcao} />)}
            </div>
          )}
        </div>
      )}
    </section>
  );
}

function FotoItem({ foto, setorId, destinos, onAcao }: {
  foto: Foto; setorId: string; destinos: { id: string; nome: string }[];
  onAcao: (rotulo: string, body: Record<string, unknown>, ok?: string) => void;
}) {
  const [destino, setDestino] = useState(setorId);
  const [editando, setEditando] = useState(false);
  const [nome, setNome] = useState(foto.nome);
  const p = partes(foto.aniversario);
  const [dia, setDia] = useState(p ? String(p.dia) : "");
  const [mes, setMes] = useState(p ? String(p.mes) : "");
  const hoje = ehHoje(foto.aniversario);

  function salvar(e: React.FormEvent) {
    e.preventDefault();
    const aniversario = dia && mes ? `${mes.padStart(2, "0")}-${dia.padStart(2, "0")}` : "";
    const body: Record<string, unknown> = { acao: "dados-foto", id: foto.id };
    if (nome.trim() && nome !== foto.nome) body.nome = nome.trim();
    if (aniversario !== (foto.aniversario ?? "")) body.aniversario = aniversario;
    if (Object.keys(body).length > 2) onAcao("dados", body, "Funcionário atualizado");
    if (destino !== setorId) {
      onAcao("mover", { acao: "mover", id: foto.id, para: destino }, `${foto.nome} → ${destinos.find((d) => d.id === destino)?.nome ?? "setor"}`);
    }
    setEditando(false);
  }

  return (
    <div className={`group overflow-hidden rounded-xl border ${hoje ? "border-amber-400 shadow-[0_0_0_3px_rgba(251,191,36,.25)]" : "border-[var(--line)]"}`}>
      <div className="relative aspect-[3/4] bg-[var(--line)]">
        <img src={`/api/thumb?id=${foto.id}&sz=300`} alt={foto.nome} loading="lazy" className="h-full w-full object-cover" />
        {hoje && <span className="absolute left-1.5 top-1.5 rounded-full px-2 py-0.5 text-[10px] font-bold text-[#7A4B00] shadow" style={{ backgroundColor: "#FDE68A" }}>🎂 Hoje!</span>}
        <div className="absolute right-1.5 top-1.5 flex gap-1 opacity-0 transition group-hover:opacity-100">
          <button title="Editar nome e aniversário" onClick={() => setEditando(true)} className="rounded-md p-1.5 text-[#0D2B4E] shadow" style={{ backgroundColor: "rgba(255,255,255,.92)" }}><Pencil size={12} /></button>
          <button title="Apagar" onClick={() => { if (confirm(`Apagar a foto de ${foto.nome}?`)) onAcao("apagar", { acao: "apagar", id: foto.id }, "Foto apagada"); }}
            className="rounded-md p-1.5 text-red-500 shadow" style={{ backgroundColor: "rgba(255,255,255,.92)" }}><Trash2 size={12} /></button>
        </div>
      </div>
      {editando ? (
        <form className="space-y-1.5 p-2" onSubmit={salvar}>
          <input autoFocus value={nome} onChange={e => setNome(e.target.value)} placeholder="Nome"
            className="w-full rounded border border-[#2E7DD1] bg-transparent px-1.5 py-1 text-xs text-[var(--ink)] focus:outline-none" />
          <div className="flex items-center gap-1">
            <Cake size={13} className="shrink-0 text-[var(--ink-soft)]" />
            <select value={dia} onChange={e => setDia(e.target.value)} aria-label="Dia do aniversário"
              className="min-w-0 flex-1 rounded border border-[var(--line)] bg-transparent px-1 py-1 text-xs text-[var(--ink)]">
              <option value="">Dia</option>
              {Array.from({ length: 31 }, (_, i) => <option key={i} value={i + 1}>{i + 1}</option>)}
            </select>
            <select value={mes} onChange={e => setMes(e.target.value)} aria-label="Mês do aniversário"
              className="min-w-0 flex-[2] rounded border border-[var(--line)] bg-transparent px-1 py-1 text-xs text-[var(--ink)]">
              <option value="">Mês</option>
              {MESES.map((m, i) => <option key={m} value={i + 1}>{m}</option>)}
            </select>
          </div>
          <select value={destino} onChange={e => setDestino(e.target.value)} aria-label="Setor"
            className="w-full rounded border border-[var(--line)] bg-[var(--card-bg)] px-1 py-1 text-xs text-[var(--ink)]">
            {destinos.map((d) => <option key={d.id} value={d.id}>{d.id === setorId ? `Setor: ${d.nome}` : `Mover para ${d.nome}`}</option>)}
          </select>
          <div className="flex justify-end gap-2">
            <button type="button" onClick={() => { setNome(foto.nome); setDestino(setorId); setEditando(false); }} className="text-[var(--ink-soft)]" title="Cancelar"><X size={14} /></button>
            <button className="text-emerald-600" title="Salvar"><Check size={14} /></button>
          </div>
        </form>
      ) : (
        <div className="px-2 py-1.5">
          <p className="truncate text-xs font-semibold text-[var(--ink)]" title={foto.nome}>{foto.nome}</p>
          <p className={`mt-0.5 flex items-center gap-1 text-[11px] ${ehEsteMes(foto.aniversario) ? "font-semibold text-amber-600" : "text-[var(--ink-soft)]"}`}>
            <Cake size={11} /> {foto.aniversario ? fmtAniversario(foto.aniversario) : <button onClick={() => setEditando(true)} className="underline decoration-dotted">pôr aniversário</button>}
          </p>
        </div>
      )}
    </div>
  );
}

/* ── Equipe do RH (só admin) ─────────────────────────────── */
function ListaEmails({ titulo, descricao, placeholder, icone, emails, ocupado, onSalvar }: {
  titulo: string; descricao: string; placeholder: string; icone: React.ReactNode;
  emails: string[]; ocupado: boolean; onSalvar: (emails: string[]) => void;
}) {
  const [novo, setNovo] = useState("");
  return (
    <section className="rounded-2xl border border-[var(--line)] bg-[var(--card-bg)] p-5">
      <h2 className="font-display flex items-center gap-2 text-lg font-bold text-[var(--ink)]">{icone} {titulo}</h2>
      <p className="mt-1 mb-4 text-sm text-[var(--ink-soft)]">{descricao}</p>
      <ul className="mb-4 space-y-2">
        {emails.length === 0 && <li className="text-sm text-[var(--ink-soft)]">Ninguém ainda.</li>}
        {emails.map(e => (
          <li key={e} className="flex items-center justify-between rounded-lg border border-[var(--line)] px-3 py-2 text-sm text-[var(--ink)]">
            {e}
            <button disabled={ocupado} onClick={() => onSalvar(emails.filter(x => x !== e))} className="text-[var(--ink-soft)] hover:text-red-500" title="Remover"><X size={15} /></button>
          </li>
        ))}
      </ul>
      <form className="flex gap-2" onSubmit={ev => {
        ev.preventDefault();
        // Aceita vários de uma vez, separados por vírgula, espaço ou linha
        const novos = novo.split(/[\s,;]+/).map(x => x.trim().toLowerCase()).filter(x => x.includes("@"));
        if (novos.length) { onSalvar([...new Set([...emails, ...novos])]); setNovo(""); }
      }}>
        <input value={novo} onChange={ev => setNovo(ev.target.value)} placeholder={placeholder}
          className="min-w-0 flex-1 rounded-lg border border-[var(--line)] bg-transparent px-3 py-2 text-sm text-[var(--ink)] focus:border-[#2E7DD1] focus:outline-none" />
        <button disabled={ocupado || !novo.includes("@")} className="btn-primary btn-sm disabled:opacity-40">Adicionar</button>
      </form>
    </section>
  );
}
