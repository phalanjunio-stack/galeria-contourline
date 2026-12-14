// Layout comum das páginas legais (/privacidade e /termos).
import Link from "next/link";

/**
 * Dados do responsável pelo tratamento — PREENCHER antes de publicar.
 * Com o e-mail vazio, as páginas mostram "pelos canais oficiais da Contourline".
 */
export const CONTROLADOR = {
  nome: "Contourline",
  emailContato: "phalanjunio@gmail.com",
  atualizadoEm: "14 de dezembro de 2026",
};

export function contatoTexto() {
  return CONTROLADOR.emailContato
    ? <a href={`mailto:${CONTROLADOR.emailContato}`} className="font-semibold text-[#2E7DD1] underline">{CONTROLADOR.emailContato}</a>
    : <>meio dos canais oficiais de atendimento da {CONTROLADOR.nome}</>;
}

export function DocumentoLegal({ titulo, intro, children }: { titulo: string; intro: React.ReactNode; children: React.ReactNode }) {
  return (
    <article className="mx-auto max-w-3xl px-5 py-10 lg:py-14 text-[var(--ink)]">
      <p className="text-xs font-bold uppercase tracking-wide text-[#2E7DD1]">Galeria Contourline</p>
      <h1 className="font-display mt-1 text-3xl font-extrabold">{titulo}</h1>
      <p className="mt-1 text-sm text-[var(--ink-soft)]">Última atualização: {CONTROLADOR.atualizadoEm}</p>
      <div className="mt-6 text-[15px] leading-7 text-[var(--ink-soft)]">{intro}</div>
      <div className="mt-8 space-y-8">{children}</div>
      <nav className="mt-12 flex flex-wrap gap-4 border-t border-[var(--line)] pt-6 text-sm">
        <Link href="/privacidade" className="font-semibold text-[#2E7DD1] hover:underline">Política de Privacidade</Link>
        <Link href="/termos" className="font-semibold text-[#2E7DD1] hover:underline">Termos de Uso</Link>
        <Link href="/" className="text-[var(--ink-soft)] hover:underline">Voltar ao início</Link>
      </nav>
    </article>
  );
}

export function Secao({ n, titulo, children }: { n: number; titulo: string; children: React.ReactNode }) {
  return (
    <section>
      <h2 className="font-display text-xl font-bold text-[var(--ink)]">{n}. {titulo}</h2>
      <div className="mt-3 space-y-3 text-[15px] leading-7 text-[var(--ink-soft)] [&_li]:ml-5 [&_li]:list-disc [&_strong]:text-[var(--ink)]">
        {children}
      </div>
    </section>
  );
}
