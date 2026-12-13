"use client";

// =============================================================================
// ODYSSEY TRACKER — ONBOARDING PAGE
//
// Fluxo:
//   Spotify login (obrigatório) → /onboarding (esta página) → /dashboard
//
// Esta tela aparece EXATAMENTE UMA VEZ após o primeiro login com Spotify.
// Oferece vincular o Last.fm (recomendado, mas não obrigatório) explicando
// por que isso enriquece a busca de faixas épicas. O usuário pode:
//   • Vincular o Last.fm agora (valida o username via API antes de aceitar)
//   • Pular e ir direto para o dashboard (Last.fm pode ser vinculado depois,
//     a qualquer momento, pelo menu do header)
//
// Depois de qualquer uma das duas ações, o backend marca
// `onboardingCompletedAt` e o middleware nunca mais redireciona para aqui.
// =============================================================================

import { useState, useRef, useEffect } from "react";
import { useRouter } from "next/navigation";
import { useSession } from "next-auth/react";
import { motion, AnimatePresence } from "framer-motion";
import {
  Radio,
  CheckCircle2,
  XCircle,
  Loader2,
  ArrowRight,
  SkipForward,
  Sparkles,
  Clock,
  Database,
} from "lucide-react";
import { useLanguage } from "@/contexts/LanguageContext";
import { useLastFmLink } from "@/hooks/useOdyssey";
import { OdysseyMark } from "@/components/brand/OdysseyMark";

// ---------------------------------------------------------------------------
// Pontos de valor — por que vincular o Last.fm é recomendado
// ---------------------------------------------------------------------------

const VALUE_POINTS = [
  {
    icon: Database,
    pt: "Inclui faixas de qualquer época — não só as 150 mais recentes do Spotify",
    en: "Includes tracks from any era — not just Spotify's recent top 150",
  },
  {
    icon: Clock,
    pt: "Play counts reais de anos de histórico (mesmo com 100k+ scrobbles)",
    en: "Real play counts from years of history (even with 100k+ scrobbles)",
  },
  {
    icon: Sparkles,
    pt: "Linha do tempo de atividade muito mais precisa",
    en: "Much more accurate activity timeline",
  },
];

export default function OnboardingPage() {
  const { data: session, status, update } = useSession();
  const router = useRouter();
  const { dict, locale } = useLanguage();
  const lang = locale === "pt-BR" ? "pt" : "en";

  const { connect, isSubmitting, error } = useLastFmLink();
  const [username, setUsername] = useState("");
  const [step, setStep] = useState<"offer" | "connecting" | "connected">("offer");
  const [isSkipping, setIsSkipping] = useState(false);
  const inputRef = useRef<HTMLInputElement>(null);

  // Redireciona se não autenticado, ou se onboarding já foi concluído antes
  useEffect(() => {
    if (status === "unauthenticated") {
      router.replace("/login");
      return;
    }
    if (status === "authenticated" && session?.user?.onboardingCompleted) {
      router.replace("/dashboard");
    }
  }, [status, session, router]);

  useEffect(() => {
    setTimeout(() => inputRef.current?.focus(), 400);
  }, []);

  // ---------------------------------------------------------------------------
  // Ações
  // ---------------------------------------------------------------------------

  async function handleConnect() {
    if (!username.trim()) return;
    setStep("connecting");

    const result = await connect(username.trim());

    if (result.success) {
      setStep("connected");
      // Atualiza a sessão localmente para refletir lastFmConnected = true
      // e onboardingCompleted = true (já marcado pelo backend no /connect)
      await update();
      setTimeout(() => router.replace("/dashboard"), 1200);
    } else {
      setStep("offer"); // volta pro form para o usuário corrigir
    }
  }

  async function handleSkip() {
    setIsSkipping(true);
    try {
      await fetch("/api/onboarding/complete", { method: "POST" });
      await update();
    } finally {
      router.replace("/dashboard");
    }
  }

  if (status === "loading" || status === "unauthenticated") {
    return (
      <div className="min-h-dvh bg-[var(--bg-base)] flex items-center justify-center">
        <motion.div animate={{ rotate: 360 }} transition={{ duration: 1.2, repeat: Infinity, ease: "linear" }}>
          <OdysseyMark size={32} />
        </motion.div>
      </div>
    );
  }

  return (
    <div className="min-h-dvh bg-[var(--bg-base)] flex flex-col items-center justify-center relative overflow-hidden px-4 py-10">

      {/* Atmosfera de fundo */}
      <div className="fixed inset-0 pointer-events-none" aria-hidden>
        <div className="aura-blob aura-blob--purple" style={{ width: 700, height: 700, top: "-15%", left: "-10%", opacity: 0.12 }} />
        <div className="aura-blob aura-blob--gold" style={{ width: 500, height: 500, bottom: "-10%", right: "-8%", opacity: 0.08 }} />
        <div className="aura-blob aura-blob--neon" style={{ width: 400, height: 400, top: "40%", right: "20%", opacity: 0.06 }} />
      </div>

      <motion.div
        initial={{ scaleX: 0, opacity: 0 }}
        animate={{ scaleX: 1, opacity: 1 }}
        transition={{ delay: 0.1, duration: 0.8, ease: [0.16, 1, 0.3, 1] }}
        className="fixed top-0 left-0 right-0 h-px bg-gradient-to-r from-transparent via-[var(--accent-primary)] to-transparent"
      />

      {/* Indicador de progresso (2 passos: Spotify concluído → Last.fm) */}
      <motion.div
        initial={{ opacity: 0, y: -8 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ delay: 0.1 }}
        className="flex items-center gap-2 mb-6 relative z-10"
      >
        <div className="flex items-center gap-1.5 text-xs text-emerald-400">
          <CheckCircle2 size={14} />
          <span className="font-medium">Spotify</span>
        </div>
        <div className="w-8 h-px bg-[var(--border-default)]" />
        <div className="flex items-center gap-1.5 text-xs text-[var(--text-accent)]">
          <span className="w-3.5 h-3.5 rounded-full bg-[var(--accent-primary)] flex items-center justify-center">
            <span className="w-1.5 h-1.5 rounded-full bg-white" />
          </span>
          <span className="font-medium">Last.fm</span>
        </div>
      </motion.div>

      {/* Card principal */}
      <motion.div
        initial={{ opacity: 0, y: 40, scale: 0.96 }}
        animate={{ opacity: 1, y: 0, scale: 1 }}
        transition={{ duration: 0.6, ease: [0.16, 1, 0.3, 1] }}
        className="glass-card w-full max-w-lg p-8 sm:p-10 relative z-10"
      >
        <AnimatePresence mode="wait">

          {/* STEP: OFFER */}
          {step === "offer" && (
            <motion.div
              key="offer"
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0, transition: { duration: 0.15 } }}
            >
              <div className="flex items-center gap-3 mb-6">
                <motion.div
                  initial={{ scale: 0, rotate: -20 }}
                  animate={{ scale: 1, rotate: 0 }}
                  transition={{ delay: 0.1, duration: 0.5, type: "spring", stiffness: 200 }}
                  className="w-12 h-12 rounded-2xl flex items-center justify-center shrink-0"
                  style={{ background: "linear-gradient(135deg, #d51007, #ff8a7a)" }}
                >
                  <Radio size={22} className="text-white" />
                </motion.div>
                <div>
                  <h1 className="font-display text-xl sm:text-2xl font-bold text-[var(--text-primary)] leading-tight">
                    {lang === "pt" ? "Conecte seu Last.fm" : "Connect your Last.fm"}
                  </h1>
                  <p className="text-xs text-[var(--text-tertiary)] mt-0.5">
                    {lang === "pt" ? "Recomendado, mas opcional" : "Recommended, but optional"}
                  </p>
                </div>
              </div>

              <p className="text-sm text-[var(--text-secondary)] leading-relaxed mb-6">
                {lang === "pt"
                  ? "O Spotify só revela seus 150 tracks mais ouvidos recentemente. Para encontrar TODAS as suas faixas épicas — incluindo anos de histórico — vincule sua conta do Last.fm."
                  : "Spotify only reveals your 150 most recently played tracks. To find ALL your epic tracks — including years of history — link your Last.fm account."}
              </p>

              <ul className="space-y-3 mb-7">
                {VALUE_POINTS.map((point, i) => {
                  const Icon = point.icon;
                  return (
                    <motion.li
                      key={i}
                      initial={{ opacity: 0, x: -12 }}
                      animate={{ opacity: 1, x: 0 }}
                      transition={{ delay: 0.2 + i * 0.08, duration: 0.4 }}
                      className="flex items-start gap-3 text-sm text-[var(--text-secondary)]"
                    >
                      <div className="w-7 h-7 rounded-lg flex items-center justify-center shrink-0 mt-0.5 bg-gradient-to-br from-violet-800/30 to-violet-900/10 border border-[var(--border-subtle)]">
                        <Icon size={13} className="text-[var(--text-accent)]" />
                      </div>
                      <span className="leading-relaxed">{point[lang]}</span>
                    </motion.li>
                  );
                })}
              </ul>

              <div className="mb-2">
                <label className="text-xs font-medium text-[var(--text-secondary)] mb-1.5 block">
                  {dict.auth.lastFmUsernameLabel}
                </label>
                <div className="flex gap-2">
                  <input
                    ref={inputRef}
                    type="text"
                    value={username}
                    onChange={(e) => setUsername(e.target.value)}
                    onKeyDown={(e) => e.key === "Enter" && handleConnect()}
                    placeholder={dict.auth.lastFmUsernamePlaceholder}
                    disabled={isSubmitting}
                    autoComplete="off"
                    autoCapitalize="off"
                    autoCorrect="off"
                    className="
                      flex-1 h-11 px-4 rounded-xl text-sm
                      bg-[var(--bg-elevated)] border border-[var(--border-default)]
                      text-[var(--text-primary)] placeholder:text-[var(--text-tertiary)]
                      focus:outline-none focus:border-[var(--border-accent)]
                      focus:ring-2 focus:ring-[var(--accent-primary)]/30
                      transition-colors duration-150
                      disabled:opacity-50
                    "
                  />
                </div>
              </div>

              <AnimatePresence>
                {error && (
                  <motion.div
                    initial={{ opacity: 0, height: 0 }}
                    animate={{ opacity: 1, height: "auto" }}
                    exit={{ opacity: 0, height: 0 }}
                    className="flex items-center gap-2 text-xs text-red-400 mb-4 overflow-hidden"
                  >
                    <XCircle size={13} className="shrink-0" />
                    {error}
                  </motion.div>
                )}
              </AnimatePresence>

              <div className="flex flex-col sm:flex-row gap-3 mt-6">
                <motion.button
                  onClick={handleConnect}
                  disabled={isSubmitting || !username.trim()}
                  whileHover={{ scale: 1.01 }}
                  whileTap={{ scale: 0.98 }}
                  className="
                    flex-1 flex items-center justify-center gap-2 h-12 rounded-xl
                    font-semibold text-sm
                    bg-[var(--accent-primary)] text-white
                    hover:opacity-90 transition-opacity
                    disabled:opacity-40 disabled:cursor-not-allowed
                    focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--accent-primary)]
                  "
                >
                  <Radio size={16} />
                  {lang === "pt" ? "Vincular Last.fm" : "Link Last.fm"}
                </motion.button>

                <motion.button
                  onClick={handleSkip}
                  disabled={isSkipping || isSubmitting}
                  whileHover={{ scale: 1.01 }}
                  whileTap={{ scale: 0.98 }}
                  className="
                    flex items-center justify-center gap-2 h-12 px-5 rounded-xl
                    font-medium text-sm
                    border border-[var(--border-default)]
                    text-[var(--text-secondary)]
                    hover:text-[var(--text-primary)] hover:border-[var(--border-accent)]
                    transition-colors
                    disabled:opacity-40 disabled:cursor-not-allowed
                    focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--accent-primary)]
                  "
                >
                  {isSkipping ? (
                    <Loader2 size={15} className="animate-spin" />
                  ) : (
                    <SkipForward size={15} />
                  )}
                  {lang === "pt" ? "Pular por agora" : "Skip for now"}
                </motion.button>
              </div>

              <p className="text-center text-xs text-[var(--text-tertiary)] mt-5">
                {lang === "pt"
                  ? "Você pode vincular o Last.fm depois, quando quiser, pelo menu do perfil."
                  : "You can link Last.fm later, anytime, from the profile menu."}
              </p>
            </motion.div>
          )}

          {/* STEP: CONNECTING */}
          {step === "connecting" && (
            <motion.div
              key="connecting"
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              className="flex flex-col items-center justify-center py-10 text-center"
            >
              <motion.div
                animate={{ rotate: 360 }}
                transition={{ duration: 1.2, repeat: Infinity, ease: "linear" }}
                className="w-14 h-14 rounded-2xl flex items-center justify-center mb-5"
                style={{ background: "linear-gradient(135deg, #d51007, #ff8a7a)" }}
              >
                <Radio size={24} className="text-white" />
              </motion.div>
              <p className="text-sm font-medium text-[var(--text-primary)]">
                {lang === "pt" ? "Verificando seu perfil..." : "Verifying your profile..."}
              </p>
              <p className="text-xs text-[var(--text-tertiary)] mt-1">
                {lang === "pt"
                  ? `Confirmando que "${username}" existe no Last.fm`
                  : `Confirming "${username}" exists on Last.fm`}
              </p>
            </motion.div>
          )}

          {/* STEP: CONNECTED */}
          {step === "connected" && (
            <motion.div
              key="connected"
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              className="flex flex-col items-center justify-center py-10 text-center"
            >
              <motion.div
                initial={{ scale: 0 }}
                animate={{ scale: 1 }}
                transition={{ type: "spring", stiffness: 260, damping: 18 }}
                className="w-14 h-14 rounded-2xl flex items-center justify-center mb-5 bg-emerald-500/15 border border-emerald-500/30"
              >
                <CheckCircle2 size={26} className="text-emerald-400" />
              </motion.div>
              <p className="text-sm font-medium text-[var(--text-primary)]">
                {lang === "pt" ? "Last.fm conectado!" : "Last.fm connected!"}
              </p>
              <p className="text-xs text-[var(--text-tertiary)] mt-1 flex items-center gap-1.5">
                {lang === "pt" ? "Levando você ao dashboard" : "Taking you to the dashboard"}
                <ArrowRight size={12} />
              </p>
            </motion.div>
          )}
        </AnimatePresence>
      </motion.div>
    </div>
  );
}
