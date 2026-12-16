"use client";

// =============================================================================
// ODYSSEY TRACKER — LOGIN PAGE
//
// FIXES:
//   1. Lê o query param ?error= que o NextAuth injeta em caso de falha OAuth
//      e exibe uma mensagem amigável ao usuário.
//   2. callbackUrl aponta para a origem correta (127.0.0.1).
//   3. Não captura erros do signIn() — o NextAuth v5 faz redirect internamente,
//      então a Promise raramente resolve/rejeita; o loading fica ativo até o
//      redirect acontecer (comportamento correto).
// =============================================================================

import { FormEvent, useState, useEffect } from "react";
import { signIn } from "next-auth/react";
import { useSearchParams } from "next/navigation";
import { motion, AnimatePresence } from "framer-motion";
import {
  Zap,
  Clock,
  Trophy,
  ChevronRight,
  AlertCircle,
  Mail,
  ShieldCheck,
  Sparkles,
  Waves,
  ExternalLink,
} from "lucide-react";
import { useLanguage } from "@/contexts/LanguageContext";
import { Suspense } from "react";
import { OdysseyMark } from "@/components/brand/OdysseyMark";

const FEATURES = [
  { icon: Clock, key: "epicTime" as const },
  { icon: Trophy, key: "topArtists" as const },
  { icon: Zap, key: "completionRate" as const },
] as const;

const featureText = {
  pt: {
    epicTime: "Rastreie horas investidas em faixas épicas (8+ min)",
    topArtists: "Descubra seus artistas de metal progressivo favoritos",
    completionRate: "Veja sua taxa de conclusão de odisseias musicais",
  },
  en: {
    epicTime: "Track hours invested in epic tracks (8+ min)",
    topArtists: "Discover your favourite progressive metal artists",
    completionRate: "See your musical odyssey completion rate",
  },
};

// Mapa de erros OAuth → mensagens legíveis
const ERROR_MESSAGES: Record<string, string> = {
  OAuthCallback:
    "Não foi possível concluir a autenticação ListenBrainz. Confira o acesso autorizado e tente novamente.",
  OAuthSignin: "Não foi possível iniciar o fluxo OAuth. Tente novamente.",
  OAuthAccountNotLinked:
    "Esta conta já está associada a outro método de login.",
  Callback: "Erro durante o callback de autenticação.",
  AccessDenied:
    "A autorização foi concluída, mas não foi possível preparar sua conta agora. Tente novamente.",
  Configuration:
    "Erro de configuração do servidor. Verifique as variáveis de ambiente.",
  EmailRateLimit:
    "Por segurança, aguarde alguns minutos antes de solicitar outro link de acesso.",
  EmailSignin:
    "O servidor de e-mail não aceitou a entrega agora. Tente novamente em instantes ou entre com ListenBrainz.",
  SessionExpired:
    "Sua sessão foi encerrada com segurança. Entre novamente para continuar.",
  Default: "Ocorreu um erro durante o login. Tente novamente.",
};

// Inner component that uses useSearchParams
function LoginContent() {
  const { dict, locale } = useLanguage();
  const searchParams = useSearchParams();
  const [isLoading, setIsLoading] = useState(false);
  const [email, setEmail] = useState("");
  const [isEmailLoading, setIsEmailLoading] = useState(false);
  const [emailSent, setEmailSent] = useState(false);
  const [emailError, setEmailError] = useState<string | null>(null);
  const [magicLinkEnabled, setMagicLinkEnabled] = useState(false);
  const [listenBrainzOAuthEnabled, setListenBrainzOAuthEnabled] = useState(false);
  const lang = locale === "pt-BR" ? "pt" : "en";

  // FIX: ler o erro OAuth que o NextAuth injeta via ?error=
  const errorCode = searchParams.get("error");
  const errorMessage = errorCode
    ? (ERROR_MESSAGES[errorCode] ?? ERROR_MESSAGES.Default)
    : null;

  // Se voltou do OAuth com erro, resetar estado de loading.
  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect
    if (errorCode) setIsLoading(false);
  }, [errorCode]);

  useEffect(() => {
    void fetch("/api/auth/magic-link-status")
      .then((response) => response.json() as Promise<{ data?: { enabled?: boolean; listenBrainzOAuthEnabled?: boolean } }>)
      .then((json) => {
        setMagicLinkEnabled(Boolean(json.data?.enabled));
        setListenBrainzOAuthEnabled(Boolean(json.data?.listenBrainzOAuthEnabled));
      })
      .catch(() => {
        setMagicLinkEnabled(false);
        setListenBrainzOAuthEnabled(false);
      });
  }, []);

  async function handleListenBrainzLogin() {
    setIsLoading(true);
    // The OAuth callback already associates the verified ListenBrainz identity
    // with the account. Send the person straight to the import preview rather
    // than making them type that same public username again.
    await signIn("listenbrainz", { callbackUrl: "/welcome?next=%2Fsources" });
    setIsLoading(false);
  }

  async function handleEmailLogin(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setIsEmailLoading(true);
    setEmailError(null);
    try {
      const result = await signIn("nodemailer", {
        email,
        callbackUrl: "/sources",
        redirect: false,
      });
      if (result?.error) {
        throw new Error(result.error === "EmailSignin"
          ? "Não foi possível conectar ao servidor de e-mail. Verifique o SMTP configurado e tente novamente."
          : "Não foi possível enviar o link. Tente novamente.");
      }
      setEmailSent(true);
    } catch (cause) {
      setEmailError(cause instanceof Error ? cause.message : "Não foi possível enviar o link.");
    } finally {
      setIsEmailLoading(false);
    }
  }

  return (
    <div className="relative min-h-dvh overflow-x-hidden bg-[var(--bg-base)] px-4 py-4 sm:px-6 sm:py-6 lg:px-8 lg:py-8">
      {/* Atmosphere blobs */}
      <div className="fixed inset-0 pointer-events-none" aria-hidden>
        <div
          className="aura-blob aura-blob--purple"
          style={{
            width: 700,
            height: 700,
            top: "-15%",
            left: "-10%",
            opacity: 0.12,
          }}
        />
        <div
          className="aura-blob aura-blob--gold"
          style={{
            width: 500,
            height: 500,
            bottom: "-10%",
            right: "-8%",
            opacity: 0.08,
          }}
        />
        <div
          className="aura-blob aura-blob--neon"
          style={{
            width: 400,
            height: 400,
            top: "40%",
            right: "20%",
            opacity: 0.06,
          }}
        />
      </div>

      {/* Top gradient line */}
      <motion.div
        initial={{ scaleX: 0, opacity: 0 }}
        animate={{ scaleX: 1, opacity: 1 }}
        transition={{ delay: 0.2, duration: 1, ease: [0.16, 1, 0.3, 1] }}
        className="fixed top-0 left-0 right-0 h-px bg-gradient-to-r from-transparent via-[var(--accent-primary)] to-transparent"
      />

      <main className="relative z-10 mx-auto grid w-full max-w-7xl overflow-hidden rounded-[2rem] border border-[var(--border-subtle)] bg-[var(--bg-glass)] shadow-[var(--shadow-card)] lg:min-h-[min(780px,calc(100dvh-4rem))] lg:grid-cols-[minmax(0,1.1fr)_minmax(28rem,0.9fr)]">
        <section className="relative hidden overflow-hidden border-r border-[var(--border-subtle)] p-10 lg:flex lg:flex-col xl:p-14">
          <div className="absolute inset-0 bg-gradient-to-br from-violet-950/45 via-transparent to-sky-950/25" aria-hidden />
          <div className="relative">
            <div className="flex items-center gap-3">
              <OdysseyMark size={44} shape="round" className="shrink-0 rounded-full shadow-[var(--shadow-glow-purple)]" />
              <div>
                <p className="font-display text-sm font-bold uppercase tracking-[0.22em] text-[var(--text-primary)]">{dict.nav.brand}</p>
                <p className="mt-0.5 text-xs tracking-wide text-[var(--text-tertiary)]">{dict.nav.tagline}</p>
              </div>
            </div>
            <div className="mt-20 max-w-xl">
              <p className="inline-flex items-center gap-2 rounded-full border border-violet-400/20 bg-violet-500/10 px-3 py-1.5 text-xs font-semibold text-violet-200"><Sparkles size={14} /> Sua música, em contexto</p>
              <h1 className="mt-6 font-display text-4xl font-bold leading-[1.12] text-[var(--text-primary)] xl:text-5xl">Cada escuta revela uma parte da sua <span className="text-gradient-gold">odisseia.</span></h1>
              <p className="mt-5 max-w-lg text-base leading-relaxed text-[var(--text-secondary)]">Importe sua história musical e transforme milhares de escutas em padrões, artistas e momentos que realmente marcaram sua jornada.</p>
            </div>
          </div>
          <ul className="relative mt-auto grid gap-3 pt-12" aria-label="O que o Odyssey.fm oferece">
            {FEATURES.map(({ icon: Icon, key }) => <li key={key} className="flex items-center gap-3 rounded-xl border border-white/5 bg-black/10 px-4 py-3 text-sm text-[var(--text-secondary)]"><span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-violet-500/10 text-[var(--text-accent)]"><Icon size={15} /></span>{featureText[lang][key]}</li>)}
          </ul>
          <p className="relative mt-6 flex items-center gap-2 text-xs text-[var(--text-tertiary)]"><ShieldCheck size={14} className="text-emerald-400" /> Você controla as fontes conectadas e pode retomar a importação quando quiser.</p>
        </section>

      {/* Access panel */}
      <motion.div
        initial={{ opacity: 0, y: 40, scale: 0.96 }}
        animate={{ opacity: 1, y: 0, scale: 1 }}
        transition={{ duration: 0.7, ease: [0.16, 1, 0.3, 1] }}
        className="flex w-full flex-col p-6 sm:p-9 lg:justify-center lg:bg-[var(--bg-surface)] lg:p-10 xl:px-14"
      >
        {/* Logo */}
        <motion.div
          initial={{ scale: 0, rotate: -20 }}
          animate={{ scale: 1, rotate: 0 }}
          transition={{
            delay: 0.15,
            duration: 0.5,
            type: "spring",
            stiffness: 200,
          }}
          className="mb-8 flex items-center gap-3 lg:hidden"
        >
          <OdysseyMark size={48} shape="round" className="shrink-0 rounded-full shadow-[var(--shadow-glow-purple)]" />
          <div>
            <p className="font-display font-bold text-base tracking-widest uppercase text-[var(--text-primary)]">
              {dict.nav.brand}
            </p>
            <p className="text-xs text-[var(--text-tertiary)] tracking-wider">
              {dict.nav.tagline}
            </p>
          </div>
        </motion.div>

        {/* Title */}
        <motion.div
          initial={{ opacity: 0, x: -16 }}
          animate={{ opacity: 1, x: 0 }}
          transition={{ delay: 0.25, duration: 0.5 }}
          className="mb-6"
        >
          <p className="mb-3 hidden text-xs font-semibold uppercase tracking-[0.18em] text-[var(--text-accent)] lg:block">Comece por aqui</p>
          <h1 className="font-display text-2xl sm:text-3xl font-bold text-[var(--text-primary)] leading-tight mb-2">
            Entre com uma identidade verificada
          </h1>
          <p className="text-sm text-[var(--text-secondary)] leading-relaxed">
            Entre pela sua conta ListenBrainz para criar a sua biblioteca automaticamente. O e-mail continua como alternativa segura.
          </p>
        </motion.div>

        {/* Feature list */}
        <motion.ul
          initial="hidden"
          animate="visible"
          variants={{
            hidden: {},
            visible: {
              transition: { staggerChildren: 0.08, delayChildren: 0.35 },
            },
          }}
          className="mb-7 space-y-3 lg:hidden"
        >
          {FEATURES.map(({ icon: Icon, key }) => (
            <motion.li
              key={key}
              variants={{
                hidden: { opacity: 0, x: -12 },
                visible: { opacity: 1, x: 0, transition: { duration: 0.4 } },
              }}
              className="flex items-center gap-3 text-sm text-[var(--text-secondary)]"
            >
              <div className="w-7 h-7 rounded-lg flex items-center justify-center shrink-0 bg-gradient-to-br from-violet-800/30 to-violet-900/10 border border-[var(--border-subtle)]">
                <Icon size={13} className="text-[var(--text-accent)]" />
              </div>
              {featureText[lang][key]}
            </motion.li>
          ))}
        </motion.ul>

        {/* Erros do OAuth e do magic link sempre recebem uma explicação útil. */}
        <AnimatePresence>
          {errorMessage && (
            <motion.div
              initial={{ opacity: 0, height: 0, marginBottom: 0 }}
              animate={{ opacity: 1, height: "auto", marginBottom: 16 }}
              exit={{ opacity: 0, height: 0, marginBottom: 0 }}
              className="order-1 mb-4 flex items-start gap-2.5 rounded-xl border border-red-500/25 bg-red-500/10 p-3 text-xs leading-relaxed text-red-400"
            >
              <AlertCircle size={14} className="shrink-0 mt-0.5" />
              <span>{errorMessage}</span>
            </motion.div>
          )}
        </AnimatePresence>

        {listenBrainzOAuthEnabled && (
          <motion.div
            initial={{ opacity: 0, y: 12 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ delay: 0.42, duration: 0.4 }}
            className="order-2 rounded-xl border border-violet-400/30 bg-gradient-to-br from-violet-500/15 via-[var(--bg-elevated)] to-cyan-500/10 p-4 shadow-[0_12px_32px_rgba(0,0,0,.12)]"
          >
            <div className="flex items-start gap-3">
              <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-violet-500/20 text-violet-200"><Waves size={18} /></span>
              <div>
                <p className="text-sm font-semibold text-[var(--text-primary)]">Entrar com ListenBrainz</p>
                <p className="mt-1 text-xs leading-relaxed text-[var(--text-secondary)]">A forma recomendada: confirma sua identidade e conecta o seu username público ao Odyssey.fm.</p>
              </div>
            </div>
            <motion.button
              type="button"
              onClick={handleListenBrainzLogin}
              disabled={isLoading}
              whileHover={{ scale: 1.01, y: -1 }}
              whileTap={{ scale: 0.98 }}
              className="mt-4 flex h-11 w-full cursor-pointer items-center justify-center gap-2 rounded-xl bg-[var(--accent-primary)] px-4 text-sm font-semibold text-white shadow-[var(--shadow-glow-purple)] transition hover:brightness-110 disabled:cursor-not-allowed disabled:opacity-60 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--accent-primary)]"
            >
              {isLoading ? <><span className="h-4 w-4 animate-spin rounded-full border-2 border-white/30 border-t-white" />Conectando sua identidade…</> : <><Waves size={16} />Continuar com ListenBrainz <ChevronRight size={16} className="ml-auto opacity-75" /></>}
            </motion.button>
            <a href="https://musicbrainz.org/register" target="_blank" rel="noreferrer" className="mt-3 inline-flex cursor-pointer items-center gap-1 text-xs font-medium text-violet-200 transition hover:text-white">
              Ainda não possui uma conta? Crie gratuitamente <ExternalLink size={12} />
            </a>
          </motion.div>
        )}

        {magicLinkEnabled && (
          <motion.form
            onSubmit={handleEmailLogin}
            initial={{ opacity: 0, y: 12 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ delay: 0.45, duration: 0.4 }}
            className="order-4 mt-1 rounded-xl border border-violet-400/25 bg-[var(--bg-elevated)] p-4 shadow-[0_12px_32px_rgba(0,0,0,.12)]"
          >
            <div className="flex items-center gap-2 text-sm font-semibold text-[var(--text-primary)]">
              <Mail size={16} className="text-[var(--text-accent)]" />
              Salvar sua jornada com e-mail
            </div>
            <p className="mt-1 text-xs leading-relaxed text-[var(--text-secondary)]">
              Receba um link único, válido por 10 minutos, e acesse exclusivamente a sua biblioteca em qualquer dispositivo.
            </p>
            {emailSent ? (
              <p role="status" className="mt-3 text-sm text-emerald-300">
                Link enviado. Abra seu e-mail para continuar.
              </p>
            ) : (
              <div className="mt-3 flex gap-2">
                <label className="sr-only" htmlFor="magic-link-email">Seu e-mail</label>
                <input
                  id="magic-link-email"
                  type="email"
                  value={email}
                  onChange={(event) => setEmail(event.target.value)}
                  placeholder="voce@exemplo.com"
                  required
                  className="min-w-0 flex-1 rounded-lg border border-[var(--border-default)] bg-[var(--bg-base)] px-3 text-sm outline-none focus:border-[var(--border-accent)]"
                />
                <button
                  disabled={isEmailLoading}
                  className="inline-flex h-10 shrink-0 cursor-pointer items-center gap-1.5 rounded-lg bg-[var(--accent-primary)] px-3 text-xs font-semibold text-white disabled:cursor-not-allowed disabled:opacity-60"
                >
                  {isEmailLoading ? <motion.span animate={{ rotate: 360 }} transition={{ duration: 1, repeat: Infinity, ease: "linear" }}><Mail size={14} /></motion.span> : <Mail size={14} />}
                  Enviar link
                </button>
              </div>
            )}
            {emailError && <p role="alert" className="mt-2 text-xs text-red-400">{emailError}</p>}
          </motion.form>
        )}

        {!magicLinkEnabled && !listenBrainzOAuthEnabled && <div className="order-2 mt-1 rounded-xl border border-amber-400/20 bg-amber-400/5 p-4 text-sm text-[var(--text-secondary)]"><ShieldCheck size={16} className="mr-2 inline text-amber-300" />Os métodos de acesso ainda estão sendo configurados. Tente novamente em alguns instantes.</div>}

        {listenBrainzOAuthEnabled && magicLinkEnabled && <div className="order-3 my-6 flex items-center gap-3 text-[0.65rem] uppercase tracking-widest text-[var(--text-tertiary)]">
          <span className="h-px flex-1 bg-[var(--border-subtle)]" />
          ou
          <span className="h-px flex-1 bg-[var(--border-subtle)]" />
        </div>}

        <motion.p
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          transition={{ delay: 0.7 }}
          className="order-7 mt-5 text-center text-xs text-[var(--text-tertiary)]"
        >
          {dict.auth.loginFooter}
        </motion.p>
      </motion.div>
      </main>

      <motion.p
        initial={{ opacity: 0 }}
        animate={{ opacity: 1 }}
        transition={{ delay: 0.9 }}
        className="relative z-10 mx-auto mt-4 text-center text-xs font-stat text-[var(--text-tertiary)]"
      >
        &ldquo;The music is not in the notes, but in the silence between
        them.&rdquo;
      </motion.p>
    </div>
  );
}

// Wrap with Suspense because useSearchParams requires it in Next.js App Router
export default function LoginPage() {
  return (
    <Suspense
      fallback={
        <div className="min-h-dvh bg-[var(--bg-base)] flex items-center justify-center">
          <div className="w-8 h-8 border-2 border-[var(--accent-primary)] border-t-transparent rounded-full animate-spin" />
        </div>
      }
    >
      <LoginContent />
    </Suspense>
  );
}
