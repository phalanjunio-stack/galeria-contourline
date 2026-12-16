// /funcionarios — fotos dos funcionários com nome, setor e aniversário.
// Só para login Google com e-mail liberado pelo admin (ou equipe do RH / admin).
import type { Metadata } from "next";
import Link from "next/link";
import { podeVerArea, pastasDaArea, tokenServidor, lerIndice, acharArea, lerSetoresCache, ehSetorInterno } from "@/lib/area-rh";
import FuncionariosView, { PortaoFuncionarios } from "./FuncionariosView";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "Fotos dos funcionários" };

export default async function FuncionariosPage() {
  const area = await pastasDaArea();
  if (!area) {
    return (
      <div className="flex flex-col items-center justify-center gap-3 px-6 py-24 text-center">
        <p className="font-display text-xl font-bold text-[var(--ink)]">Fotos dos funcionários</p>
        <p className="max-w-sm text-sm text-[var(--ink-soft)]">Esta área ainda não foi criada.</p>
        <Link href="/" className="btn-primary btn-sm mt-2">Voltar ao início</Link>
      </div>
    );
  }

  const acesso = await podeVerArea();
  if (!acesso.ok) return <PortaoFuncionarios motivo={acesso.motivo} email={acesso.email} />;

  const token = await tokenServidor();
  const evento = acharArea(await lerIndice(token));
  const setores = evento ? (await lerSetoresCache(evento, token)).filter((s) => !ehSetorInterno(s.nome)) : [];
  return <FuncionariosView setores={setores} eventoId={area.eventoId} nomeUsuario={acesso.nome} />;
}
