"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import { signIn } from "next-auth/react";
import { AnimatePresence, motion } from "framer-motion";
import { Cake, Download, Lock, PartyPopper, ScanFace, Search, Users, X } from "lucide-react";
import { diasAte, ehEsteMes, ehHoje, fmtAniversario, mesAtualNome } from "@/lib/aniversario";

interface Foto { id: string; nome: string; aniversario?: string }
interface Setor { id: string; nome: string; fotos: Foto[] }
interface Pessoa extends Foto { setor: string }

const entrar = () => signIn("google", { redirectTo: "/funcionarios" }, { scope: "openid email profile", prompt: "select_account" });

/* ── Quem não tem acesso ─────────────────────────────────── */
export function PortaoFuncionarios({ motivo, email }: { motivo: "login" | "negado"; email?: string }) {
  return (
    <div className="flex flex-col items-center justify-center px-6 py-24 text-center">
      <div className="w-full max-w-sm rounded-3xl border border-[var(--line)] bg-[var(--card-bg)] p-8 shadow-sm">
        <div className="mx-auto mb-4 grid h-14 w-14 place-items-center rounded-2xl gradient-primary shadow"><Lock size={24} className="text-white" /></div>
        <p className="font-display text-xl font-bold text-[var(--ink)]">Fotos dos funcionários</p>
        {motivo === "login" ? (
          <p className="mt-1 mb-6 text-sm text-[var(--ink-soft)]">Área restrita. Entre com a sua conta Google para ver.</p>
        ) : (
          <p className="mt-1 mb-6 text-sm text-[var(--ink-soft)]">
            O e-mail <strong className="text-[var(--ink)]">{email}</strong> não está liberado. Peça acesso ao administrador ou entre com outra conta.
          </p>
        )}
        <button onClick={entrar} className="w-full rounded-2xl gradient-primary py-3 text-sm font-bold text-white shadow transition hover:opacity-90">
          {motivo === "login" ? "Entrar com Google" : "Entrar com outra conta"}
        </button>
      </div>
    </div>
  );
}

/* ── Página ──────────────────────────────────────────────── */
export default function FuncionariosView({ setores, eventoId, nomeUsuario }: { setores: Setor[]; eventoId: string; nomeUsuario: string }) {
  // Animações sempre ligadas: no Windows com "efeitos de animação" desligado o navegador pede
  // "reduzir movimento" e o site ficava aos pulos. O cliente quer o site animado.
  const reduzir = false;
  const pessoas = useMemo<Pessoa[]>(() => setores.flatMap((s) => s.fotos.map((f) => ({ ...f, setor: s.nome }))), [setores]);
  const aniversariantes = useMemo(
    () => pessoas.filter((p) => ehEsteMes(p.aniversario)).sort((a, b) => (a.aniversario ?? "").localeCompare(b.aniversario ?? "")),
    [pessoas],
  );
  const deHoje = aniversariantes.filter((p) => ehHoje(p.aniversario));
  const proximos = useMemo(
    () => pessoas.filter((p) => p.aniversario && !ehEsteMes(p.aniversario) && diasAte(p.aniversario) <= 45)
      .sort((a, b) => diasAte(a.aniversario) - diasAte(b.aniversario)).slice(0, 6),
    [pessoas],
  );

  const [setor, setSetor] = useState<string | null>(null);
  const [busca, setBusca] = useState("");
  const [aberta, setAberta] = useState<Pessoa | null>(null);
  const filtradas = pessoas.filter((p) =>
    (!setor || p.setor === setor) && (!busca || p.nome.toLowerCase().includes(busca.toLowerCase())));

  return (
    <div className="mx-auto max-w-7xl px-4 pb-20 pt-8 lg:px-8">
      {/* Cabeçalho */}
      <motion.header initial={reduzir ? false : { opacity: 0, y: 16 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.6 }}
        className="relative overflow-hidden rounded-[32px] bg-[#0B1F3A] px-6 py-10 text-white sm:px-10 sm:py-14">
        <div aria-hidden className="pointer-events-none absolute -left-20 -top-24 h-72 w-72 rounded-full bg-[#2E7DD1]/40 blur-3xl" />
        <div aria-hidden className="pointer-events-none absolute -bottom-28 right-0 h-80 w-80 rounded-full bg-[#5BA4E5]/25 blur-3xl" />
        <div className="relative">
          <p className="text-xs font-bold uppercase tracking-[0.2em] text-[#8FC2F5]">Contourline</p>
          <h1 className="font-display mt-2 text-3xl font-extrabold sm:text-5xl">Nossa equipe</h1>
          <p className="mt-2 max-w-xl text-white/70">Olá, {nomeUsuario.split(" ")[0]}! Aqui estão as fotos de quem faz a Contourline acontecer.</p>
          <div className="mt-6 flex flex-wrap gap-3 text-sm">
            <span className="inline-flex items-center gap-2 rounded-full bg-white/10 px-4 py-2 backdrop-blur"><Users size={15} /> {pessoas.length} pessoas · {setores.length} setores</span>
            {aniversariantes.length > 0 && (
              <span className="inline-flex items-center gap-2 rounded-full px-4 py-2 font-semibold text-[#7A4B00]" style={{ backgroundColor: "#FDE68A" }}>
                <Cake size={15} /> {aniversariantes.length} aniversariante{aniversariantes.length > 1 ? "s" : ""} em {mesAtualNome()}
              </span>
            )}
            <Link href={`/eventos/${eventoId}`} className="inline-flex items-center gap-2 rounded-full border border-white/25 px-4 py-2 transition hover:bg-white/10">
              <ScanFace size={15} /> Buscar por rosto
            </Link>
          </div>
        </div>
      </motion.header>

      {/* Aniversariantes do mês */}
      {(aniversariantes.length > 0 || proximos.length > 0) && (
        <section className="mt-12">
          <div className="mb-5 flex items-end justify-between gap-3">
            <div>
              <p className="text-xs font-bold uppercase tracking-[0.2em] text-amber-600">Parabéns!</p>
              <h2 className="font-display mt-1 text-2xl font-extrabold text-[var(--ink)] sm:text-3xl">
                {aniversariantes.length > 0 ? `Aniversariantes de ${mesAtualNome()}` : "Próximos aniversários"}
              </h2>
            </div>
          </div>

          {deHoje.length > 0 && (
            <div className="mb-6 grid gap-4 sm:grid-cols-2">
              {deHoje.map((p) => (
                <motion.button key={p.id} onClick={() => setAberta(p)}
                  initial={reduzir ? false : { opacity: 0, scale: 0.96 }} animate={{ opacity: 1, scale: 1 }} transition={{ type: "spring", stiffness: 200, damping: 20 }}
                  className="aniversario-hoje relative flex items-center gap-5 overflow-hidden rounded-3xl p-5 text-left shadow-lg"
                  style={{ background: "linear-gradient(120deg,#FDE68A,#FBCFE8 55%,#BFDBFE)" }}>
                  <Confete />
                  <img src={`/api/thumb?id=${p.id}&sz=400`} alt={p.nome} className="relative h-24 w-24 shrink-0 rounded-2xl object-cover shadow-md ring-4 ring-white sm:h-28 sm:w-28" />
                  <div className="relative min-w-0 text-[#3B2500]">
                    <p className="flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider"><PartyPopper size={14} /> Hoje é o dia!</p>
                    <p className="font-display mt-1 truncate text-2xl font-extrabold">{p.nome}</p>
                    <p className="text-sm opacity-80">{p.setor} · {fmtAniversario(p.aniversario)}</p>
                  </div>
                </motion.button>
              ))}
            </div>
          )}

          <div className="no-scrollbar -mx-4 flex snap-x gap-4 overflow-x-auto px-4 pb-2">
            {(aniversariantes.length > 0 ? aniversariantes.filter((p) => !ehHoje(p.aniversario)) : proximos).map((p, i) => {
              const dias = diasAte(p.aniversario);
              const passou = ehEsteMes(p.aniversario) && dias > 31;
              return (
                <motion.button key={p.id} onClick={() => setAberta(p)}
                  initial={reduzir ? false : { opacity: 0, y: 18 }} whileInView={{ opacity: 1, y: 0 }} viewport={{ once: true }}
                  transition={{ delay: Math.min(i, 8) * 0.06, duration: 0.5 }}
                  whileHover={{ y: -6 }}
                  className="group w-40 shrink-0 snap-start text-left sm:w-44">
                  <div className="relative aspect-[3/4] overflow-hidden rounded-2xl bg-[var(--line)] shadow-sm transition-shadow group-hover:shadow-xl">
                    <img src={`/api/thumb?id=${p.id}&sz=400`} alt={p.nome} loading="lazy" className="h-full w-full object-cover transition-transform duration-700 group-hover:scale-105" />
                    <span className="absolute left-2 top-2 rounded-full px-2.5 py-1 text-[11px] font-bold text-[#7A4B00] shadow" style={{ backgroundColor: "#FDE68A" }}>
                      🎂 {fmtAniversario(p.aniversario, true)}
                    </span>
                  </div>
                  <p className="mt-2 truncate text-sm font-bold text-[var(--ink)]">{p.nome}</p>
                  <p className="truncate text-xs text-[var(--ink-soft)]">
                    {p.setor}{!passou && dias > 0 && dias < 60 ? ` · em ${dias} dia${dias > 1 ? "s" : ""}` : passou ? " · já foi" : ""}
                  </p>
                </motion.button>
              );
            })}
          </div>
        </section>
      )}

      {/* Equipe */}
      <section className="mt-12">
        <div className="mb-5 flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
          <div>
            <p className="text-xs font-bold uppercase tracking-[0.2em] text-[var(--accent)]">Equipe</p>
            <h2 className="font-display mt-1 text-2xl font-extrabold text-[var(--ink)] sm:text-3xl">Todos os setores</h2>
          </div>
          <div className="relative w-full sm:w-72">
            <Search size={15} className="absolute left-3.5 top-1/2 -translate-y-1/2 text-[var(--ink-soft)]" />
            <input value={busca} onChange={(e) => setBusca(e.target.value)} placeholder="Procurar pelo nome"
              className="w-full rounded-full border border-[var(--line)] bg-[var(--card-bg)] py-2.5 pl-10 pr-4 text-sm text-[var(--ink)] focus:border-[var(--accent)] focus:outline-none" />
          </div>
        </div>

        <div className="no-scrollbar -mx-4 mb-6 flex gap-2 overflow-x-auto px-4">
          {[null, ...setores.map((s) => s.nome)].map((s) => {
            const ativo = setor === s;
            return (
              <button key={s ?? "todos"} onClick={() => setSetor(s)}
                className={`relative shrink-0 rounded-full border px-4 py-2 text-sm font-semibold transition-colors ${ativo ? "border-transparent text-[var(--page-bg)]" : "border-[var(--line)] text-[var(--ink)] hover:border-[var(--ink)]"}`}>
                {ativo && <motion.span layoutId="func-setor" className="absolute inset-0 rounded-full bg-[var(--ink)]" transition={{ type: "spring", stiffness: 380, damping: 32 }} />}
                <span className="relative">{s ?? "Todos"}</span>
              </button>
            );
          })}
        </div>

        {filtradas.length === 0 ? (
          <p className="rounded-2xl border border-dashed border-[var(--line)] p-10 text-center text-sm text-[var(--ink-soft)]">
            {pessoas.length === 0 ? "Ainda não há fotos." : "Ninguém encontrado com esse nome."}
          </p>
        ) : (
          <motion.div layout className="grid grid-cols-2 gap-4 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5 xl:grid-cols-6">
            <AnimatePresence mode="popLayout">
              {filtradas.map((p, i) => (
                <motion.button key={p.id} layout onClick={() => setAberta(p)}
                  initial={reduzir ? false : { opacity: 0, y: 16, scale: 0.97 }} animate={{ opacity: 1, y: 0, scale: 1 }} exit={{ opacity: 0, scale: 0.95 }}
                  transition={{ duration: 0.45, delay: Math.min(i, 12) * 0.03, ease: [0.2, 0.8, 0.2, 1] }}
                  whileHover={{ y: -5 }}
                  className="group text-left">
                  <div className={`relative aspect-[3/4] overflow-hidden rounded-2xl bg-[var(--line)] shadow-sm transition-shadow group-hover:shadow-xl ${ehHoje(p.aniversario) ? "ring-4 ring-amber-300" : ""}`}>
                    <img src={`/api/thumb?id=${p.id}&sz=500`} alt={p.nome} loading="lazy" className="h-full w-full object-cover transition-transform duration-700 group-hover:scale-105" />
                    <div className="absolute inset-0 bg-gradient-to-t from-black/50 via-transparent to-transparent opacity-0 transition-opacity duration-300 group-hover:opacity-100" />
                    {ehEsteMes(p.aniversario) && (
                      <span className="absolute right-2 top-2 grid h-8 w-8 place-items-center rounded-full shadow" style={{ backgroundColor: "#FDE68A" }} title="Aniversariante do mês">🎂</span>
                    )}
                  </div>
                  <p className="mt-2 truncate text-sm font-bold text-[var(--ink)]">{p.nome}</p>
                  <p className="flex items-center gap-1 truncate text-xs text-[var(--ink-soft)]">
                    {p.setor}{p.aniversario && <><span aria-hidden>·</span><Cake size={11} />{fmtAniversario(p.aniversario, true)}</>}
                  </p>
                </motion.button>
              ))}
            </AnimatePresence>
          </motion.div>
        )}
      </section>

      {/* Foto aberta */}
      <AnimatePresence>
        {aberta && (
          <motion.div className="fixed inset-0 z-[80] flex items-center justify-center bg-[#06142A]/85 p-4 backdrop-blur-sm"
            initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} onClick={() => setAberta(null)}>
            <motion.div onClick={(e) => e.stopPropagation()}
              initial={reduzir ? false : { opacity: 0, scale: 0.94, y: 20 }} animate={{ opacity: 1, scale: 1, y: 0 }} exit={{ opacity: 0, scale: 0.96, y: 10 }}
              transition={{ type: "spring", stiffness: 260, damping: 26 }}
              className="relative w-full max-w-md overflow-hidden rounded-3xl bg-[#0B1F3A] text-white shadow-2xl">
              <img src={`/api/thumb?id=${aberta.id}&sz=1200`} alt={aberta.nome} className="max-h-[70vh] w-full object-cover" />
              <button onClick={() => setAberta(null)} aria-label="Fechar"
                className="absolute right-3 top-3 grid h-10 w-10 place-items-center rounded-full bg-black/40 backdrop-blur transition hover:bg-black/60"><X size={18} /></button>
              <div className="flex items-center justify-between gap-3 p-5">
                <div className="min-w-0">
                  <p className="font-display truncate text-xl font-extrabold">{aberta.nome}</p>
                  <p className="flex items-center gap-1.5 text-sm text-white/70">
                    {aberta.setor}{aberta.aniversario && <><span>·</span><Cake size={13} /> {fmtAniversario(aberta.aniversario)}</>}
                  </p>
                </div>
                <a href={`/api/download?id=${aberta.id}`} target="_blank" rel="noreferrer"
                  className="inline-flex shrink-0 items-center gap-2 rounded-full px-4 py-2 text-sm font-bold" style={{ backgroundColor: "#fff", color: "#0B1F3A" }}>
                  <Download size={15} /> Baixar
                </a>
              </div>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}

/** Confete leve (só CSS) para o cartão de quem faz aniversário hoje. */
function Confete() {
  const cores = ["#F59E0B", "#EC4899", "#3B82F6", "#10B981", "#8B5CF6"];
  return (
    <div aria-hidden className="pointer-events-none absolute inset-0">
      {Array.from({ length: 18 }, (_, i) => (
        <span key={i} className="confete" style={{
          left: `${(i * 37) % 100}%`, backgroundColor: cores[i % cores.length],
          animationDelay: `${(i % 6) * 0.45}s`, animationDuration: `${3 + (i % 4) * 0.6}s`,
        }} />
      ))}
    </div>
  );
}
