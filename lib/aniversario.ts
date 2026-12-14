/** Aniversários dos funcionários: guardados como "MM-DD" (sem ano). Datas no fuso de Brasília. */

export const MESES = ["janeiro", "fevereiro", "março", "abril", "maio", "junho", "julho", "agosto", "setembro", "outubro", "novembro", "dezembro"];

export function partes(a?: string): { mes: number; dia: number } | null {
  const m = /^(\d{2})-(\d{2})$/.exec(a ?? "");
  if (!m) return null;
  return { mes: +m[1], dia: +m[2] };
}

/** "12 de março" */
export function fmtAniversario(a?: string, curto = false): string {
  const p = partes(a);
  if (!p) return "";
  const mes = MESES[p.mes - 1] ?? "";
  return curto ? `${String(p.dia).padStart(2, "0")} ${mes.slice(0, 3)}` : `${p.dia} de ${mes}`;
}

function hojeBrasilia(): { mes: number; dia: number; ano: number } {
  const [ano, mes, dia] = new Intl.DateTimeFormat("en-CA", { timeZone: "America/Sao_Paulo", year: "numeric", month: "2-digit", day: "2-digit" })
    .format(new Date()).split("-").map(Number);
  return { ano, mes, dia };
}

export function ehHoje(a?: string) {
  const p = partes(a); const h = hojeBrasilia();
  return !!p && p.mes === h.mes && p.dia === h.dia;
}

export function ehEsteMes(a?: string) {
  const p = partes(a);
  return !!p && p.mes === hojeBrasilia().mes;
}

/** Dias até o próximo aniversário (0 = hoje). */
export function diasAte(a?: string): number {
  const p = partes(a);
  if (!p) return Infinity;
  const h = hojeBrasilia();
  const hoje = Date.UTC(h.ano, h.mes - 1, h.dia);
  let prox = Date.UTC(h.ano, p.mes - 1, p.dia);
  if (prox < hoje) prox = Date.UTC(h.ano + 1, p.mes - 1, p.dia);
  return Math.round((prox - hoje) / 86_400_000);
}

export function mesAtualNome() {
  return MESES[hojeBrasilia().mes - 1];
}
