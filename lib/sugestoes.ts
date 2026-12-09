/**
 * lib/sugestoes — a "zona de dúvida" do reconhecimento.
 *
 * Fotos entre o limiar de entrega (0.48) e ZONA_DUVIDA_MAX (0.58) não são
 * entregues como "suas": viram uma pergunta — "você é esta pessoa?". Quem
 * confirma manda a foto pra /api/meu/fotos (vira foto confirmada de verdade);
 * quem recusa nunca mais vê aquela foto sugerida.
 *
 * Por que isso existe: medido nos eventos reais, pessoas que APARECEM nas fotos
 * ficam logo acima do corte (LUANA a 0.477, Paulo a 0.520) e recebiam zero.
 * Baixar o corte direto entregaria foto de estranho; perguntar não.
 *
 * As recusas ficam só no browser — são preferência de quem olhou, não um fato
 * do evento, e não valem o custo de uma rota de escrita.
 */

import type { SugestaoUsuario } from "@/app/api/matches/route";

const RECUSADAS_KEY = "sugestoes_recusadas_v1";

export interface SugestaoFotoEvento {
  fotoId: string;
  distancia: number;
  eventoId: string;
  eventoNome: string;
}

/* ── Recusadas (localStorage) ─────────────────────────────── */

function lerRecusadas(): Set<string> {
  try {
    const raw = localStorage.getItem(RECUSADAS_KEY);
    const arr = raw ? JSON.parse(raw) : [];
    return new Set(Array.isArray(arr) ? arr : []);
  } catch {
    return new Set();
  }
}

function salvarRecusadas(ids: Set<string>) {
  try {
    localStorage.setItem(RECUSADAS_KEY, JSON.stringify([...ids]));
  } catch { /* quota/privacidade — a sugestão só reaparece, nada quebra */ }
}

export function recusarSugestao(fotoId: string) {
  const atual = lerRecusadas();
  atual.add(fotoId);
  salvarRecusadas(atual);
}

/** Usado ao trocar de usuário no mesmo dispositivo. */
export function limparRecusadas() {
  try { localStorage.removeItem(RECUSADAS_KEY); } catch { /* ignora */ }
}

/* ── Busca ────────────────────────────────────────────────── */

interface EventoMin {
  id: string;
  nome: string;
  folder_id?: string;
  total_fotos: number;
}

function mesmoEmail(a: string, b: string) {
  return a.toLowerCase().trim() === b.toLowerCase().trim();
}

/**
 * Sugestões para um usuário, de todos os eventos indexados.
 * Lê o que o indexador já gravou — não roda reconhecimento no browser.
 *
 * `jaMinhas` são as fotos que o usuário já tem (confirmadas ou entregues
 * direto): nunca devem aparecer como pergunta.
 */
export async function buscarSugestoes(
  email: string,
  jaMinhas: Set<string> = new Set(),
): Promise<SugestaoFotoEvento[]> {
  if (!email) return [];

  const recusadas = lerRecusadas();

  let eventos: EventoMin[];
  try {
    const res = await fetch("/api/eventos", { signal: AbortSignal.timeout(8000) });
    const json = await res.json();
    eventos = Array.isArray(json) ? json : [];
  } catch {
    return [];
  }

  const ativos = eventos.filter((e) => e.folder_id && e.total_fotos > 0);

  const porEvento = await Promise.all(
    ativos.map(async (ev): Promise<SugestaoFotoEvento[]> => {
      try {
        const res = await fetch(`/api/matches/sugestoes?eventoId=${encodeURIComponent(ev.id)}`, {
          signal: AbortSignal.timeout(8000),
        });
        if (!res.ok) return [];
        const lista: SugestaoUsuario[] = await res.json();
        if (!Array.isArray(lista)) return [];

        const minha = lista.find((s) => mesmoEmail(s.email, email));
        if (!minha) return [];

        return minha.fotos
          .filter((f) => !recusadas.has(f.fotoId) && !jaMinhas.has(f.fotoId))
          .map((f) => ({ ...f, eventoId: ev.id, eventoNome: ev.nome }));
      } catch {
        return [];
      }
    })
  );

  // Mais provável primeiro, independente do evento
  return porEvento.flat().sort((a, b) => a.distancia - b.distancia);
}

/**
 * Confirma uma sugestão: a foto passa a ser do usuário de verdade.
 * `merge: true` soma às já confirmadas em vez de substituir.
 */
export async function confirmarSugestao(
  email: string,
  sugestao: SugestaoFotoEvento,
): Promise<boolean> {
  try {
    const res = await fetch("/api/meu/fotos", {
      method: "PUT",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        email,
        eventoId: sugestao.eventoId,
        eventoNome: sugestao.eventoNome,
        fotoIds: [sugestao.fotoId],
        processadoEm: new Date().toISOString(),
        merge: true,
      }),
    });
    return res.ok;
  } catch {
    return false;
  }
}
