"use client";
import { useCallback, useEffect, useState } from "react";
import { motion, AnimatePresence } from "framer-motion";
import { Check, X, HelpCircle, Loader2 } from "lucide-react";
import {
  buscarSugestoes, confirmarSugestao, recusarSugestao,
  type SugestaoFotoEvento,
} from "@/lib/sugestoes";
import { invalidarMinhasFotos } from "@/lib/minhasFotos";
import { playSound } from "@/lib/sounds";

interface Props {
  email: string;
  /** Fotos que o usuário já tem — nunca viram pergunta. */
  jaMinhas?: Set<string>;
}

/** Quantas perguntas mostrar de uma vez. O resto entra conforme responde. */
const VISIVEIS = 6;

/**
 * "Você é esta pessoa?" — fotos da zona de dúvida (0.48–0.58).
 *
 * Confirmar manda a foto pra /api/meu/fotos e some da lista.
 * Recusar guarda no browser e nunca mais pergunta.
 */
export default function SugestoesPanel({ email, jaMinhas }: Props) {
  const [sugestoes, setSugestoes] = useState<SugestaoFotoEvento[]>([]);
  const [carregando, setCarregando] = useState(true);
  const [respondendo, setRespondendo] = useState<string | null>(null);
  const [confirmadas, setConfirmadas] = useState(0);

  useEffect(() => {
    let vivo = true;
    setCarregando(true);
    buscarSugestoes(email, jaMinhas)
      .then((lista) => { if (vivo) setSugestoes(lista); })
      .finally(() => { if (vivo) setCarregando(false); });
    return () => { vivo = false; };
  }, [email, jaMinhas]);

  const remover = useCallback((fotoId: string) => {
    setSugestoes((atual) => atual.filter((s) => s.fotoId !== fotoId));
    setRespondendo(null);
  }, []);

  async function sim(s: SugestaoFotoEvento) {
    setRespondendo(s.fotoId);
    const ok = await confirmarSugestao(email, s);
    if (ok) {
      playSound("ding");
      setConfirmadas((n) => n + 1);
      invalidarMinhasFotos(email); // "Minhas fotos" re-busca e já mostra a nova
      remover(s.fotoId);
    } else {
      setRespondendo(null);
    }
  }

  function nao(s: SugestaoFotoEvento) {
    playSound("tap");
    recusarSugestao(s.fotoId);
    remover(s.fotoId);
  }

  if (carregando) {
    return (
      <div className="flex items-center justify-center gap-2 py-8 text-[#2E7DD1]">
        <Loader2 size={16} className="animate-spin" />
        <span className="text-sm">Procurando fotos parecidas...</span>
      </div>
    );
  }

  // Nada a perguntar: só mostra o resultado se o usuário confirmou algo agora
  if (sugestoes.length === 0) {
    if (confirmadas === 0) return null;
    return (
      <div className="rounded-2xl border border-emerald-100 bg-emerald-50 px-5 py-4">
        <p className="flex items-center gap-2 text-sm font-semibold text-emerald-700">
          <Check size={16} />
          {confirmadas} foto{confirmadas > 1 ? "s" : ""} adicionada{confirmadas > 1 ? "s" : ""} às suas.
        </p>
      </div>
    );
  }

  const mostrando = sugestoes.slice(0, VISIVEIS);

  return (
    <section className="rounded-2xl border border-[#2E7DD1]/20 bg-white p-5 shadow-sm">
      <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <HelpCircle size={18} className="text-[#2E7DD1]" />
          <h2 className="font-bold text-[#0D2B4E]">Esta pessoa é você?</h2>
        </div>
        <span className="text-xs text-gray-400">
          {sugestoes.length} para revisar
        </span>
      </div>

      <p className="mb-4 text-sm text-gray-500">
        A IA ficou em dúvida nestas fotos. Confirme as suas — elas entram em
        &quot;Minhas fotos&quot; e ajudam a te reconhecer melhor da próxima vez.
      </p>

      <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
        <AnimatePresence mode="popLayout">
          {mostrando.map((s) => (
            <motion.div
              key={s.fotoId}
              layout
              initial={{ opacity: 0, scale: 0.94 }}
              animate={{ opacity: 1, scale: 1 }}
              exit={{ opacity: 0, scale: 0.9 }}
              transition={{ duration: 0.18 }}
              className="overflow-hidden rounded-xl border border-gray-100 bg-gray-50"
            >
              <div className="relative aspect-square">
                <img
                  src={`/api/thumb?id=${s.fotoId}&sz=400`}
                  alt=""
                  className="h-full w-full object-cover"
                />
                {respondendo === s.fotoId && (
                  <div className="absolute inset-0 flex items-center justify-center bg-[#0D2B4E]/60">
                    <Loader2 size={22} className="animate-spin text-white" />
                  </div>
                )}
                <span className="absolute left-2 top-2 rounded-full bg-black/55 px-2 py-0.5 text-[10px] font-semibold text-white backdrop-blur-sm">
                  {s.eventoNome}
                </span>
              </div>

              <div className="flex">
                <button
                  onClick={() => nao(s)}
                  disabled={respondendo === s.fotoId}
                  className="flex flex-1 items-center justify-center gap-1.5 border-r border-gray-100 py-2.5
                    text-xs font-semibold text-gray-500 transition hover:bg-gray-100 hover:text-gray-700
                    disabled:pointer-events-none disabled:opacity-50"
                >
                  <X size={14} /> Não sou eu
                </button>
                <button
                  onClick={() => sim(s)}
                  disabled={respondendo === s.fotoId}
                  className="flex flex-1 items-center justify-center gap-1.5 py-2.5 text-xs font-bold
                    text-[#2E7DD1] transition hover:bg-[#EFF5FF] disabled:pointer-events-none disabled:opacity-50"
                >
                  <Check size={14} /> Sou eu
                </button>
              </div>
            </motion.div>
          ))}
        </AnimatePresence>
      </div>

      {confirmadas > 0 && (
        <p className="mt-4 flex items-center gap-1.5 text-xs font-semibold text-emerald-600">
          <Check size={13} /> {confirmadas} adicionada{confirmadas > 1 ? "s" : ""} às suas fotos
        </p>
      )}
    </section>
  );
}
