"use client";
import Image from "next/image";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useState } from "react";
import {
  LayoutDashboard, Calendar, Image as ImgIcon,
  HardDrive, Users, Settings, LogOut, ScanFace, Activity, Server, MessageCircle,
  Menu, X, Cpu, Target,
  Database, Bot, History, Upload,
} from "lucide-react";

const navItems = [
  { href: "/admin",                  label: "Dashboard",         icon: LayoutDashboard },
  { href: "/admin/cobertura",        label: "Cobertura",         icon: Target },
  { href: "/admin/eventos",          label: "Eventos",           icon: Calendar },
  { href: "/admin/enviar",           label: "Enviar fotos",      icon: Upload },
  { href: "/admin/fotos",            label: "Fotos",             icon: ImgIcon },
  { href: "/admin/tunel",            label: "Túnel do tempo",    icon: History },
  { href: "/admin/comentarios",      label: "Comentários",       icon: MessageCircle },
  { href: "/admin/drive",            label: "Google Drive",      icon: HardDrive },
  { href: "/admin/reconhecimento-servidor", label: "Motor IA (servidor)", icon: Cpu },
  { href: "/admin/reconhecimento",   label: "Indexar + notificar", icon: ScanFace },
  { href: "/admin/usuarios",         label: "Usuários",          icon: Users },
  { href: "/admin/banco",            label: "Banco SQL",         icon: Database },
  { href: "/admin/conector",         label: "Conector IA",       icon: Bot },
  { href: "/admin/atividade",        label: "Atividade",         icon: Activity },
  { href: "/admin/sistema",          label: "Sistema",           icon: Server },
  { href: "/admin/config",           label: "Configurações",     icon: Settings },
];

async function handleLogout() {
  // Apaga o cookie de sessão e redireciona para login
  await fetch("/api/auth/signout", { method: "POST" });
  window.location.href = "/login";
}

/** Conteúdo compartilhado entre a sidebar fixa (desktop) e a gaveta (mobile). */
function SidebarConteudo({ onNavegar }: { onNavegar?: () => void }) {
  const pathname = usePathname();

  return (
    <>
      <div className="px-6 py-6 border-b border-white/10">
        <Image src="/logos/logo.png" alt="Contourline" width={150} height={40}
          className="brightness-0 invert" priority />
        <span className="mt-2 inline-block px-2 py-0.5 rounded-full bg-white/20 text-white text-[10px] font-bold uppercase tracking-wider">
          Administrador
        </span>
      </div>

      <nav className="flex-1 overflow-y-auto py-4 px-3 flex flex-col gap-1">
        {navItems.map(({ href, label, icon: Icon }) => {
          // Compara por segmento: senão /admin/reconhecimento acende junto com
          // /admin/reconhecimento-servidor.
          const active = pathname === href || (href !== "/admin" && pathname.startsWith(href + "/"));
          return (
            <Link key={href} href={href} onClick={onNavegar}
              aria-current={active ? "page" : undefined}
              className={`flex items-center gap-3 px-3 py-2.5 rounded-xl text-sm font-medium transition-all
                ${active
                  ? "bg-white/15 text-white border-l-4 border-[#5BA4E5] pl-2"
                  : "text-white/70 hover:bg-white/10 hover:text-white"
                }`}
            >
              <Icon size={17} className="shrink-0" />
              {label}
            </Link>
          );
        })}
      </nav>

      <div className="px-4 py-5 border-t border-white/10">
        <button
          onClick={handleLogout}
          className="flex items-center gap-2 text-white/60 hover:text-white hover:bg-white/10 text-sm transition w-full px-3 py-2.5 rounded-xl"
        >
          <LogOut size={16} /> Sair da conta
        </button>
      </div>
    </>
  );
}

export default function AdminSidebar() {
  const pathname = usePathname();
  const [aberto, setAberto] = useState(false);

  // Fecha a gaveta ao trocar de página
  useEffect(() => { setAberto(false); }, [pathname]);

  // Esc fecha; trava o scroll do fundo enquanto aberta
  useEffect(() => {
    if (!aberto) return;
    function onKey(e: KeyboardEvent) { if (e.key === "Escape") setAberto(false); }
    window.addEventListener("keydown", onKey);
    const overflowAnterior = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      window.removeEventListener("keydown", onKey);
      document.body.style.overflow = overflowAnterior;
    };
  }, [aberto]);

  return (
    <>
      {/* ── Desktop: sidebar fixa ── */}
      <aside className="hidden lg:flex flex-col w-60 min-h-screen gradient-sidebar fixed left-0 top-0 z-30">
        <SidebarConteudo />
      </aside>

      {/* ── Mobile: barra superior ── */}
      <header className="lg:hidden fixed top-0 inset-x-0 z-40 flex h-14 items-center gap-3 px-4 gradient-sidebar">
        <button
          onClick={() => setAberto(true)}
          aria-label="Abrir menu"
          aria-expanded={aberto}
          className="-ml-1 flex h-10 w-10 items-center justify-center rounded-xl text-white/80 transition hover:bg-white/10 hover:text-white"
        >
          <Menu size={20} />
        </button>
        <Image src="/logos/logo.png" alt="Contourline" width={110} height={30}
          className="brightness-0 invert" priority />
        <span className="rounded-full bg-white/20 px-2 py-0.5 text-[10px] font-bold uppercase tracking-wider text-white">
          Admin
        </span>
      </header>

      {/* ── Mobile: gaveta ── */}
      <div
        onClick={() => setAberto(false)}
        aria-hidden
        className={`lg:hidden fixed inset-0 z-40 bg-black/50 transition-opacity duration-200
          ${aberto ? "opacity-100" : "pointer-events-none opacity-0"}`}
      />
      <aside
        role="dialog"
        aria-modal="true"
        aria-label="Menu do administrador"
        className={`lg:hidden fixed left-0 top-0 z-50 flex h-full w-64 flex-col gradient-sidebar shadow-2xl
          transition-transform duration-200 ease-out
          ${aberto ? "translate-x-0" : "-translate-x-full"}`}
      >
        <button
          onClick={() => setAberto(false)}
          aria-label="Fechar menu"
          className="absolute right-3 top-5 flex h-9 w-9 items-center justify-center rounded-xl text-white/70 transition hover:bg-white/10 hover:text-white"
        >
          <X size={18} />
        </button>
        <SidebarConteudo onNavegar={() => setAberto(false)} />
      </aside>
    </>
  );
}
