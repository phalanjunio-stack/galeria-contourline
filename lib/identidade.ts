/**
 * Identificação simples do visitante: e-mail OU celular (sem código de confirmação).
 *
 * O sistema todo usa "email" como chave do usuário (perfis, _mf_{email}.json etc.).
 * Pra não mexer nisso, o celular vira um identificador com cara de e-mail:
 *   (31) 99999-8888  →  5531999998888@celular
 * Esse "e-mail" nunca recebe mensagem (ver lib/notificacao.ts).
 */

export const SUFIXO_CELULAR = "@celular";

/** Só dígitos, com DDI 55 quando vier só DDD + número. Null se não parece celular. */
export function normalizarCelular(valor: string): string | null {
  let d = valor.replace(/\D/g, "");
  if (d.startsWith("0")) d = d.replace(/^0+/, "");
  if (d.length === 10 || d.length === 11) d = "55" + d;
  if (d.length < 12 || d.length > 13) return null;
  return d;
}

export function isCelularId(id?: string | null): boolean {
  return !!id && id.endsWith(SUFIXO_CELULAR);
}

/** Converte o que a pessoa digitou (e-mail ou celular) no identificador interno. */
export function identificadorDe(valor: string): string | null {
  const v = valor.trim().toLowerCase();
  if (!v) return null;
  if (v.includes("@")) return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(v) ? v : null;
  const cel = normalizarCelular(v);
  return cel ? cel + SUFIXO_CELULAR : null;
}

/** Texto amigável pra mostrar na tela: e-mail como está, celular formatado. */
export function exibirIdentificador(id?: string | null): string {
  if (!id) return "";
  if (!isCelularId(id)) return id;
  const d = id.slice(0, -SUFIXO_CELULAR.length);
  const local = d.startsWith("55") ? d.slice(2) : d;
  if (local.length === 11) return `(${local.slice(0, 2)}) ${local.slice(2, 7)}-${local.slice(7)}`;
  if (local.length === 10) return `(${local.slice(0, 2)}) ${local.slice(2, 6)}-${local.slice(6)}`;
  return `+${d}`;
}
