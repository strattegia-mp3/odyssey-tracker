"use client";

// =============================================================================
// ODYSSEY TRACKER — LAST.FM CONNECT WIDGET
// Shows in the dashboard header or profile section.
// Allows users to link/unlink their Last.fm username.
// =============================================================================

import { useState, useRef } from "react";
import { motion, AnimatePresence } from "framer-motion";
import { Radio, CheckCircle2, XCircle, Loader2, X, ExternalLink, ShieldCheck } from "lucide-react";
import { useLanguage } from "@/contexts/LanguageContext";
import { useLastFmLink } from "@/hooks/useOdyssey";

interface LastFmConnectProps {
  isConnected: boolean;
  currentUsername?: string | null;
  onSuccess?: (username: string) => void;
  onDisconnect?: () => void;
}

export function LastFmConnect({
  isConnected,
  currentUsername,
  onSuccess,
  onDisconnect,
}: LastFmConnectProps) {
  const { dict } = useLanguage();
  const { connect, disconnect, isSubmitting, error } = useLastFmLink();
  const [isOpen, setIsOpen] = useState(false);
  const [username, setUsername] = useState("");
  const [localSuccess, setLocalSuccess] = useState(false);
  const inputRef = useRef<HTMLInputElement>(null);

  async function handleConnect() {
    if (!username.trim()) return;
    const result = await connect(username.trim());
    if (result.success) {
      setLocalSuccess(true);
      onSuccess?.(result.username ?? username);
      setTimeout(() => {
        setIsOpen(false);
        setLocalSuccess(false);
        setUsername("");
      }, 1500);
    }
  }

  async function handleDisconnect() {
    const ok = await disconnect();
    if (ok) {
      onDisconnect?.();
    }
  }

  // Already connected state
  if (isConnected) {
    return (
      <div className="flex items-center gap-2">
        <div className="flex items-center gap-1.5 px-3 h-8 rounded-xl border border-emerald-500/30 bg-emerald-500/10 text-emerald-400 text-xs font-medium">
          <CheckCircle2 size={12} />
          <span className="font-stat">{currentUsername}</span>
        </div>
        <motion.button
          onClick={handleDisconnect}
          disabled={isSubmitting}
          whileHover={{ scale: 1.05 }}
          whileTap={{ scale: 0.95 }}
          title={dict.auth.lastFmDisconnect}
          className="w-8 h-8 cursor-pointer rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] flex items-center justify-center text-[var(--text-tertiary)] hover:text-red-400 hover:border-red-500/30 transition-colors"
        >
          {isSubmitting
            ? <Loader2 size={13} className="animate-spin" />
            : <X size={13} />
          }
        </motion.button>
      </div>
    );
  }

  return (
    <div className="relative">
      {/* Toggle button */}
      <motion.button
        type="button"
        onClick={() => {
          setIsOpen((o) => !o);
          setTimeout(() => inputRef.current?.focus(), 100);
        }}
        aria-expanded={isOpen}
        aria-controls="lastfm-connect-panel"
        whileHover={{ scale: 1.04 }}
        whileTap={{ scale: 0.94 }}
        className="
          flex items-center gap-2 px-3 h-8 rounded-xl text-xs font-medium
          border border-[var(--border-default)] bg-[var(--bg-surface)]
          text-[var(--text-secondary)] hover:text-[var(--text-accent)] hover:border-[var(--border-accent)]
          transition-colors duration-200
          focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--accent-primary)]
        "
      >
        <Radio size={13} />
        {dict.auth.lastFmConnect}
      </motion.button>

      {/* Dropdown form */}
      <AnimatePresence>
        {isOpen && (
          <motion.div
            initial={{ opacity: 0, y: -8, scale: 0.96 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: -8, scale: 0.96 }}
            transition={{ duration: 0.2, ease: [0.16, 1, 0.3, 1] }}
            role="dialog"
            aria-modal="false"
            aria-labelledby="lastfm-connect-title"
            className="absolute right-0 top-[calc(100%+0.75rem)] z-[60] w-[22rem] max-w-[calc(100vw-2rem)] overflow-hidden rounded-[var(--radius-lg)] border border-[var(--border-default)] bg-[var(--bg-surface)] shadow-[var(--shadow-card)]"
            id="lastfm-connect-panel"
          >
            <div className="border-b border-[var(--border-subtle)] bg-[var(--bg-elevated)] px-5 py-4">
              <div className="flex items-start justify-between gap-4">
                <div className="flex min-w-0 items-center gap-3">
                  <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-violet-500/10 text-[var(--text-accent)]"><Radio size={18} /></span>
                  <div>
                    <p id="lastfm-connect-title" className="text-sm font-semibold text-[var(--text-primary)]">Vincular Last.fm</p>
                    <p className="mt-0.5 text-xs text-[var(--text-tertiary)]">Histórico musical complementar</p>
                  </div>
                </div>
                <button type="button" onClick={() => setIsOpen(false)} aria-label="Fechar conexão do Last.fm" className="flex h-8 w-8 cursor-pointer items-center justify-center rounded-lg text-[var(--text-tertiary)] transition-colors hover:bg-white/5 hover:text-[var(--text-primary)]"><X size={16} /></button>
              </div>
            </div>

            <form onSubmit={(event) => { event.preventDefault(); void handleConnect(); }} className="p-5">
              <p className="text-sm leading-relaxed text-[var(--text-secondary)]">Use um perfil público do Last.fm para complementar suas métricas. A conexão é opcional e você pode removê-la quando quiser.</p>
              <label htmlFor="lastfm-username" className="mt-4 block text-xs font-semibold text-[var(--text-primary)]">{dict.auth.lastFmUsernameLabel}</label>
              <input
                ref={inputRef}
                id="lastfm-username"
                type="text"
                value={username}
                onChange={(e) => setUsername(e.target.value)}
                placeholder={dict.auth.lastFmUsernamePlaceholder}
                disabled={isSubmitting || localSuccess}
                className="
                  mt-2 h-11 w-full px-3.5 rounded-xl text-sm
                  bg-[var(--bg-elevated)] border border-[var(--border-default)]
                  text-[var(--text-primary)] placeholder:text-[var(--text-tertiary)]
                  focus:outline-none focus:border-[var(--border-accent)]
                  focus:ring-1 focus:ring-[var(--accent-primary)]
                  transition-colors duration-150
                  disabled:opacity-50
                "
              />
              <div className="mt-2 flex items-start gap-2 text-xs leading-relaxed text-[var(--text-tertiary)]"><ShieldCheck size={14} className="mt-0.5 shrink-0 text-emerald-400" />Nenhuma senha é solicitada. Usamos apenas o username público.</div>
              <motion.button
                type="submit"
                disabled={isSubmitting || !username.trim() || localSuccess}
                whileHover={{ scale: 1.05 }}
                whileTap={{ scale: 0.95 }}
                className="
                  mt-4 h-11 w-full cursor-pointer justify-center px-3 rounded-xl text-sm font-semibold
                  bg-[var(--accent-primary)] text-white
                  hover:opacity-90 disabled:opacity-40 disabled:cursor-not-allowed
                  transition-opacity duration-150
                  focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--accent-primary)]
                  flex items-center gap-1.5
                "
              >
                {isSubmitting ? (
                  <Loader2 size={12} className="animate-spin" />
                ) : localSuccess ? (
                  <CheckCircle2 size={12} />
                ) : null}
                {isSubmitting ? "Verificando perfil..." : localSuccess ? "Perfil conectado" : "Vincular perfil"}
              </motion.button>

              <AnimatePresence>
                {error && (
                  <motion.div
                    initial={{ opacity: 0, height: 0 }}
                    animate={{ opacity: 1, height: "auto" }}
                    exit={{ opacity: 0, height: 0 }}
                    role="alert"
                    className="mt-3 flex gap-2 rounded-xl border border-red-500/25 bg-red-500/10 p-3 text-xs leading-relaxed text-red-300"
                  >
                    <XCircle size={14} className="mt-0.5 shrink-0" />
                    <span>{error}</span>
                  </motion.div>
                )}
              </AnimatePresence>

              <a href="https://www.last.fm" target="_blank" rel="noreferrer" className="mt-4 inline-flex cursor-pointer items-center gap-1.5 text-xs font-medium text-[var(--text-accent)] transition-colors hover:text-violet-300">Abrir Last.fm <ExternalLink size={12} /></a>
            </form>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}
