import Link from "next/link";
import { ShieldAlert } from "lucide-react";
import type { Metadata } from "next";

export const metadata: Metadata = {
  title: "Acesso negado — Galeria Contourline",
};

/** Destino do middleware quando um usuário logado sem isAdmin tenta abrir /admin. */
export default function AcessoNegadoPage() {
  return (
    <div className="flex min-h-screen flex-col items-center justify-center gap-6 px-4 text-center">
      <div className="flex h-20 w-20 items-center justify-center rounded-2xl bg-gradient-to-br from-[#1A4A80] to-[#2E7DD1] shadow-lg">
        <ShieldAlert size={36} className="text-white" />
      </div>
      <div>
        <h1 className="mb-2 text-2xl font-bold text-[#0D2B4E]">Acesso restrito</h1>
        <p className="mx-auto max-w-sm text-sm text-gray-400">
          Esta área é só para administradores. Se você acha que deveria ter acesso,
          fale com a equipe da Contourline.
        </p>
      </div>
      <div className="flex flex-wrap items-center justify-center gap-3">
        <Link
          href="/"
          className="rounded-xl bg-gradient-to-r from-[#1A4A80] to-[#2E7DD1] px-6 py-3 text-sm font-semibold text-white shadow transition hover:opacity-90"
        >
          Voltar para o início
        </Link>
        <Link
          href="/minhas-fotos"
          className="rounded-xl border border-gray-200 px-6 py-3 text-sm font-semibold text-[#1A4A80] transition hover:bg-[#EFF5FF]"
        >
          Minhas fotos
        </Link>
      </div>
    </div>
  );
}
