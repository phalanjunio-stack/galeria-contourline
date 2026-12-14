// /funcionarios — link fixo para as fotos dos funcionários.
// Abre o evento oculto da Área RH; lá a página exige login Google com e-mail
// liberado pelo admin (ver lib/area-rh.ts → podeVerArea).
import { redirect } from "next/navigation";
import Link from "next/link";
import { pastasDaArea } from "@/lib/area-rh";

export const dynamic = "force-dynamic";
export const metadata = { title: "Fotos dos funcionários — Galeria Contourline" };

export default async function FuncionariosPage() {
  const area = await pastasDaArea();
  if (area) redirect(`/eventos/${area.eventoId}`);

  return (
    <div className="flex flex-col items-center justify-center py-24 px-6 gap-3 text-center">
      <p className="font-display text-xl font-bold text-[var(--ink)]">Fotos dos funcionários</p>
      <p className="max-w-sm text-sm text-[var(--ink-soft)]">Esta área ainda não foi criada.</p>
      <Link href="/" className="btn-primary btn-sm mt-2">Voltar ao início</Link>
    </div>
  );
}
