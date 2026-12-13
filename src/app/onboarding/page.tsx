"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { useSession } from "next-auth/react";
import { motion } from "framer-motion";
import { ArrowRight, CheckCircle2, Loader2, ShieldCheck, Waves } from "lucide-react";
import { OdysseyMark } from "@/components/brand/OdysseyMark";

export default function OnboardingPage() {
  const router = useRouter();
  const { data: session, status, update } = useSession();
  const [continuing, setContinuing] = useState<"sources" | "dashboard" | null>(null);

  useEffect(() => {
    if (status === "unauthenticated") router.replace("/login");
    if (status === "authenticated" && session?.user?.onboardingCompleted) router.replace("/welcome");
  }, [router, session?.user?.onboardingCompleted, status]);

  async function finish(next: "sources" | "dashboard") {
    setContinuing(next);
    try {
      const response = await fetch("/api/onboarding/complete", { method: "POST" });
      if (!response.ok) throw new Error("Não foi possível concluir esta etapa.");
      await update({ onboardingCompleted: true });
      window.location.assign(next === "sources" ? "/welcome?next=/sources" : "/welcome");
    } catch {
      setContinuing(null);
    }
  }

  if (status === "loading" || status === "unauthenticated") {
    return <div className="flex min-h-dvh items-center justify-center bg-[var(--bg-base)]"><Loader2 className="animate-spin text-[var(--text-accent)]" /></div>;
  }

  return (
    <main className="relative flex min-h-dvh items-center justify-center overflow-hidden bg-[var(--bg-base)] px-5 py-10">
      <div className="fixed inset-0 pointer-events-none" aria-hidden><div className="aura-blob aura-blob--purple" style={{ width: 650, height: 650, top: "-20%", left: "-10%" }} /><div className="aura-blob aura-blob--neon" style={{ width: 420, height: 420, bottom: "-12%", right: "-6%" }} /></div>
      <motion.section initial={{ opacity: 0, y: 22, scale: 0.98 }} animate={{ opacity: 1, y: 0, scale: 1 }} transition={{ duration: 0.45 }} className="glass-card relative z-10 w-full max-w-2xl p-7 sm:p-10">
        <div className="flex items-center gap-3"><OdysseyMark size={44} shape="round" className="rounded-full shadow-[var(--shadow-glow-purple)]" /><div><p className="text-sm font-semibold uppercase tracking-[0.16em] text-[var(--text-secondary)]">Odyssey Tracker</p><p className="mt-0.5 text-xs text-[var(--text-tertiary)]">Sua fonte musical, do seu jeito</p></div></div>
        <div className="mt-10 grid gap-8 md:grid-cols-[1fr_0.9fr] md:items-center">
          <div><p className="text-xs font-semibold uppercase tracking-[0.14em] text-[var(--text-accent)]">Histórico musical</p><h1 className="mt-3 text-3xl font-bold sm:text-4xl">Comece com uma fonte <span className="text-gradient-gold">livre e pública.</span></h1><p className="mt-4 text-sm leading-relaxed text-[var(--text-secondary)]">O Odyssey agora usa ListenBrainz para importar seu histórico, sem depender de uma API paga do Last.fm.</p><ul className="mt-6 space-y-3 text-sm text-[var(--text-secondary)]"><li className="flex gap-2"><CheckCircle2 size={16} className="mt-0.5 shrink-0 text-emerald-400" />Perfil público, sem senha ou token.</li><li className="flex gap-2"><CheckCircle2 size={16} className="mt-0.5 shrink-0 text-emerald-400" />Importação em lotes, retomável quando quiser.</li><li className="flex gap-2"><CheckCircle2 size={16} className="mt-0.5 shrink-0 text-emerald-400" />Dados prontos para as métricas do dashboard.</li></ul></div>
          <aside className="rounded-[var(--radius-lg)] border border-[var(--border-default)] bg-[var(--bg-elevated)] p-5"><span className="flex h-11 w-11 items-center justify-center rounded-xl bg-violet-500/10 text-[var(--text-accent)]"><Waves size={20} /></span><h2 className="mt-4 text-lg font-semibold">ListenBrainz</h2><p className="mt-2 text-sm leading-relaxed text-[var(--text-secondary)]">Você verá uma prévia antes de conectar qualquer dado.</p><button type="button" onClick={() => void finish("sources")} disabled={continuing !== null} className="mt-6 inline-flex h-11 w-full cursor-pointer items-center justify-center gap-2 rounded-xl bg-[var(--accent-primary)] px-4 text-sm font-semibold text-white transition hover:brightness-110 disabled:cursor-not-allowed disabled:opacity-50">{continuing === "sources" ? <Loader2 size={16} className="animate-spin" /> : <Waves size={16} />}Conectar fonte gratuita <ArrowRight size={16} /></button><button type="button" onClick={() => void finish("dashboard")} disabled={continuing !== null} className="mt-3 inline-flex h-10 w-full cursor-pointer items-center justify-center text-sm font-medium text-[var(--text-secondary)] transition hover:text-[var(--text-primary)] disabled:cursor-not-allowed disabled:opacity-50">Explorar sem importar agora</button><p className="mt-4 flex gap-2 text-xs leading-relaxed text-[var(--text-tertiary)]"><ShieldCheck size={14} className="mt-0.5 shrink-0 text-emerald-400" />Você pode adicionar ou alterar fontes depois.</p></aside>
        </div>
      </motion.section>
    </main>
  );
}
