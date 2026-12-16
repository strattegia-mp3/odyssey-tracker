"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { useSession } from "next-auth/react";
import { motion } from "framer-motion";
import { ArrowRight, CheckCircle2, CircleDashed, Loader2, ShieldCheck, Sparkles, Waves } from "lucide-react";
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
    <main className="relative flex min-h-dvh items-center justify-center overflow-hidden bg-[var(--bg-base)] px-4 py-5 sm:px-6 sm:py-8 lg:px-8">
      <div className="fixed inset-0 pointer-events-none" aria-hidden>
        <div className="aura-blob aura-blob--purple" style={{ width: 720, height: 720, top: "-28%", left: "-14%" }} />
        <div className="aura-blob aura-blob--neon" style={{ width: 520, height: 520, bottom: "-24%", right: "-10%" }} />
      </div>

      <motion.section
        initial={{ opacity: 0, y: 22, scale: 0.985 }}
        animate={{ opacity: 1, y: 0, scale: 1 }}
        transition={{ duration: 0.45 }}
        className="glass-card relative z-10 w-full max-w-5xl overflow-hidden"
      >
        <div className="grid lg:grid-cols-[minmax(0,1.15fr)_minmax(20rem,0.85fr)]">
          <div className="p-6 sm:p-9 lg:p-12">
            <div className="flex items-center justify-between gap-4">
              <div className="flex min-w-0 items-center gap-3">
                <OdysseyMark size={46} shape="round" className="shrink-0 rounded-full shadow-[var(--shadow-glow-purple)]" />
                <div className="min-w-0"><p className="truncate text-sm font-semibold tracking-[0.14em] text-[var(--text-secondary)]">Odyssey.fm</p><p className="mt-0.5 text-xs text-[var(--text-tertiary)]">Sua fonte musical, do seu jeito</p></div>
              </div>
              <span className="hidden shrink-0 items-center gap-1.5 rounded-full border border-[var(--border-default)] bg-[var(--bg-elevated)] px-3 py-1.5 text-xs font-medium text-[var(--text-secondary)] sm:inline-flex"><CircleDashed size={13} /> Etapa 1 de 2</span>
            </div>

            <div className="mt-10 max-w-xl">
              <p className="flex items-center gap-2 text-xs font-semibold uppercase tracking-[0.16em] text-[var(--text-accent)]"><Sparkles size={14} /> Histórico musical</p>
              <h1 className="mt-4 max-w-lg font-display text-4xl font-bold leading-[1.02] tracking-tight sm:text-5xl">Comece com uma fonte <span className="text-gradient-gold">livre e pública.</span></h1>
              <p className="mt-5 max-w-2xl text-base leading-relaxed text-[var(--text-secondary)]">Conecte o ListenBrainz para transformar seu histórico em métricas, hábitos e descobertas — sem senha, token ou API paga.</p>
            </div>

            <ul className="mt-8 grid gap-3 text-sm text-[var(--text-secondary)] sm:grid-cols-3 lg:grid-cols-1 xl:grid-cols-3">
              {["Perfil público, sem senha ou token.", "Importação em lotes, retomável quando quiser.", "Dados prontos para as métricas do dashboard."].map((item) => <li key={item} className="flex gap-2 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-elevated)]/45 p-3"><CheckCircle2 size={16} className="mt-0.5 shrink-0 text-emerald-400" /><span className="leading-relaxed">{item}</span></li>)}
            </ul>
          </div>

          <aside className="border-t border-[var(--border-default)] bg-[var(--bg-elevated)]/70 p-6 sm:p-9 lg:border-t-0 lg:border-l lg:p-10">
            <div className="flex h-full flex-col">
              <span className="flex h-12 w-12 items-center justify-center rounded-2xl bg-violet-500/10 text-[var(--text-accent)]"><Waves size={22} /></span>
              <p className="mt-7 text-xs font-semibold uppercase tracking-[0.15em] text-[var(--text-accent)]">Fonte recomendada</p>
              <h2 className="mt-2 font-display text-2xl font-bold">ListenBrainz</h2>
              <p className="mt-3 max-w-sm text-sm leading-relaxed text-[var(--text-secondary)]">Você confere uma prévia do seu perfil antes de salvar ou importar qualquer escuta.</p>

              <div className="mt-8 space-y-3 lg:mt-auto">
                <button type="button" onClick={() => void finish("sources")} disabled={continuing !== null} className="inline-flex min-h-12 w-full cursor-pointer items-center justify-center gap-2 rounded-xl bg-[var(--accent-primary)] px-5 py-3 text-sm font-semibold text-white shadow-[var(--shadow-glow-purple)] transition hover:-translate-y-0.5 hover:brightness-110 disabled:cursor-not-allowed disabled:opacity-50">{continuing === "sources" ? <Loader2 size={17} className="animate-spin" /> : <Waves size={17} />}<span>{continuing === "sources" ? "Preparando conexão..." : "Conectar fonte gratuita"}</span><ArrowRight size={17} /></button>
                <button type="button" onClick={() => void finish("dashboard")} disabled={continuing !== null} className="inline-flex min-h-11 w-full cursor-pointer items-center justify-center rounded-xl px-4 text-sm font-medium text-[var(--text-secondary)] transition hover:bg-[var(--bg-hover)] hover:text-[var(--text-primary)] disabled:cursor-not-allowed disabled:opacity-50">{continuing === "dashboard" ? <Loader2 size={16} className="animate-spin" /> : "Explorar sem importar agora"}</button>
              </div>

              <p className="mt-5 flex gap-2 border-t border-[var(--border-subtle)] pt-5 text-xs leading-relaxed text-[var(--text-tertiary)]"><ShieldCheck size={14} className="mt-0.5 shrink-0 text-emerald-400" />Você poderá adicionar, pausar ou alterar fontes quando quiser.</p>
            </div>
          </aside>
        </div>
      </motion.section>
    </main>
  );
}
