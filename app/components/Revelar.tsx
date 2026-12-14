"use client";

// Faz o conteúdo surgir suavemente (sobe + desfoca → nítido) quando entra na tela.
// Usa só CSS (.revelar-scroll em globals.css) — leve, e respeita "menos movimento".
import { useEffect, useRef, useState } from "react";

export default function Revelar({ children, atraso = 0, className = "" }: { children: React.ReactNode; atraso?: number; className?: string }) {
  const ref = useRef<HTMLDivElement>(null);
  const [visto, setVisto] = useState(false);
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const obs = new IntersectionObserver(([e]) => {
      if (e.isIntersecting) { setVisto(true); obs.disconnect(); }
    }, { rootMargin: "0px 0px -12% 0px", threshold: 0.05 });
    obs.observe(el);
    return () => obs.disconnect();
  }, []);
  return (
    <div ref={ref} style={{ transitionDelay: `${atraso}ms` }} className={`revelar-scroll ${visto ? "revelado" : ""} ${className}`}>
      {children}
    </div>
  );
}
