"use client";

import { FormEvent, Suspense, useEffect, useRef, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { useSession } from "next-auth/react";
import { motion } from "framer-motion";
import { ArrowRight, Loader2, Sparkles, UserRound } from "lucide-react";
import { OdysseyMark } from "@/components/brand/OdysseyMark";

const SAFE_DESTINATIONS = new Set(["/dashboard", "/sources", "/library", "/reports", "/recap", "/achievements", "/profile"]);

function WelcomeContent() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const { data: session, status, update } = useSession();
  const [name, setName] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [isLeaving, setIsLeaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const navigationStarted = useRef(false);
  const destination = SAFE_DESTINATIONS.has(searchParams.get("next") ?? "")
    ? searchParams.get("next")!
    : "/dashboard";

  useEffect(() => {
    if (navigationStarted.current) return;
    if (status === "unauthenticated") router.replace("/login");
    if (status === "authenticated" && session?.user?.profileNameCompleted) router.replace(destination);
  }, [destination, router, session?.user?.profileNameCompleted, status]);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setSubmitting(true);
    setError(null);
    try {
      const response = await fetch("/api/profile", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ name }),
      });
      const text = await response.text();
      let json: { ok: boolean; error?: string } | null = null;

      try {
        json = JSON.parse(text) as { ok: boolean; error?: string };
      } catch {
        throw new Error(
          "Não foi possível salvar seu nome porque o servidor retornou uma resposta inválida. " +
          "Atualize o banco de dados com a migration e tente novamente.",
        );
      }

      if (!response.ok || !json.ok) {
        throw new Error(json.error ?? "Não foi possível salvar seu nome.");
      }
      // Mark the transition before refreshing the session. Without this guard,
      // the session update can re-run the redirect effect and briefly render
      // this form again before the protected destination takes over.
      navigationStarted.current = true;
      setIsLeaving(true);
      // No Auth.js, update() sem payload faz apenas um GET da sessão e não
      // reemite o JWT. Enviamos um payload para disparar o callback jwt com
      // trigger "update"; é ele que sincroniza profileNameCompleted no cookie
      // que o proxy usa antes de liberar o dashboard.
      const refreshedSession = await update({ profileNameCompleted: true });
      if (!refreshedSession?.user?.profileNameCompleted) {
        throw new Error("Seu nome foi salvo, mas não foi possível atualizar a sessão. Tente novamente.");
      }

      // A navigation replacement keeps the welcome route out of history and
      // presents a stable confirmation state while the destination loads.
      window.location.replace(destination);
    } catch (cause) {
      navigationStarted.current = false;
      setIsLeaving(false);
      setError(cause instanceof Error ? cause.message : "Não foi possível salvar seu nome.");
      setSubmitting(false);
    }
  }

  if (status === "loading" || status === "unauthenticated") {
    return <div className="flex min-h-dvh items-center justify-center bg-[var(--bg-base)]"><Loader2 className="animate-spin text-[var(--text-accent)]" /></div>;
  }

  return <main className="relative flex min-h-dvh items-center justify-center overflow-hidden bg-[var(--bg-base)] px-4 py-5 sm:px-6 sm:py-8">
    <div className="fixed inset-0 pointer-events-none" aria-hidden><div className="aura-blob aura-blob--purple" style={{ width: 620, height: 620, top: "-20%", left: "-10%" }} /><div className="aura-blob aura-blob--gold" style={{ width: 420, height: 420, bottom: "-14%", right: "-8%" }} /></div>
    <motion.form onSubmit={submit} initial={{ opacity: 0, y: 22, scale: 0.98 }} animate={{ opacity: 1, y: 0, scale: 1 }} transition={{ duration: 0.45 }} className="glass-card relative z-10 w-full max-w-md p-6 sm:p-9">
      <div className="flex items-center gap-3"><OdysseyMark size={44} shape="round" className="rounded-full shadow-[var(--shadow-glow-purple)]" /><span className="text-sm font-semibold tracking-[0.14em] text-[var(--text-secondary)]">Odyssey.fm</span></div>
      <span className="mt-9 flex h-11 w-11 items-center justify-center rounded-xl bg-violet-500/10 text-[var(--text-accent)]"><UserRound size={20} /></span>
      <p className="mt-5 flex items-center gap-2 text-xs font-semibold uppercase tracking-[0.14em] text-[var(--text-accent)]"><Sparkles size={14} /> Sua identidade</p>
      <h1 className="mt-3 font-display text-3xl font-bold">Como você quer ser chamado?</h1>
      <p className="mt-3 text-sm leading-relaxed text-[var(--text-secondary)]">Este nome aparece na sua saudação e no menu do perfil. Você poderá usar sua fonte musical sem expor nenhum dado adicional.</p>
      {isLeaving ? <div className="mt-8 rounded-2xl border border-emerald-400/20 bg-emerald-400/5 p-5 text-center"><span className="mx-auto flex h-11 w-11 items-center justify-center rounded-full bg-emerald-400/10 text-emerald-400"><Sparkles size={19} /></span><p className="mt-3 font-semibold text-[var(--text-primary)]">Identidade confirmada</p><p className="mt-1 text-sm text-[var(--text-secondary)]">Preparando sua jornada, {name.trim()}…</p><Loader2 size={18} className="mx-auto mt-4 animate-spin text-[var(--text-accent)]" /></div> : <><label className="mt-7 block text-sm font-medium text-[var(--text-primary)]" htmlFor="profile-name">Seu nome no Odyssey</label>
      <input id="profile-name" autoFocus value={name} onChange={(event) => setName(event.target.value)} placeholder="Insira aqui seu nome" maxLength={40} required className="mt-2 h-12 w-full rounded-xl border border-[var(--border-default)] bg-[var(--bg-elevated)] px-4 text-sm outline-none transition focus:border-[var(--border-accent)] focus:ring-2 focus:ring-violet-500/20" />
      {error && <p role="alert" className="mt-3 text-sm text-red-400">{error}</p>}
      <button disabled={submitting || name.trim().length < 2} className="mt-6 flex h-12 w-full cursor-pointer items-center justify-center gap-2 rounded-xl bg-[var(--accent-primary)] px-4 text-sm font-semibold text-white shadow-[var(--shadow-glow-purple)] transition hover:-translate-y-0.5 hover:brightness-110 disabled:cursor-not-allowed disabled:opacity-50">{submitting ? <><Loader2 size={16} className="animate-spin" /> Salvando...</> : <>Continuar <ArrowRight size={16} /></>}</button></>}
    </motion.form>
  </main>;
}

export default function WelcomePage() {
  return <Suspense fallback={<div className="flex min-h-dvh items-center justify-center bg-[var(--bg-base)]"><Loader2 className="animate-spin text-[var(--text-accent)]" /></div>}><WelcomeContent /></Suspense>;
}
