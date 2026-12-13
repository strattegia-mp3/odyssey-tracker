"use client";

// =============================================================================
// ODYSSEY TRACKER — LAST.FM CONNECT WIDGET
// Shows in the dashboard header or profile section.
// Allows users to link/unlink their Last.fm username.
// =============================================================================

import { useState, useRef } from "react";
import { motion, AnimatePresence } from "framer-motion";
import { Radio, CheckCircle2, XCircle, Loader2, X } from "lucide-react";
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
            className="
              absolute right-0 top-10 z-50 w-72 rounded-[var(--radius-lg)] border border-[var(--border-default)] bg-[var(--bg-surface)] p-4 shadow-[var(--shadow-card)]
            "
            id="lastfm-connect-panel"
          >
            <p className="text-xs font-semibold text-[var(--text-primary)] mb-1">
              {dict.auth.lastFmConnect}
            </p>
            <p className="text-xs text-[var(--text-secondary)] mb-3 leading-relaxed">
              {dict.auth.lastFmOptional}
            </p>

            {/* Input */}
            <div className="flex gap-2">
              <input
                ref={inputRef}
                type="text"
                value={username}
                onChange={(e) => setUsername(e.target.value)}
                onKeyDown={(e) => e.key === "Enter" && handleConnect()}
                placeholder={dict.auth.lastFmUsernamePlaceholder}
                disabled={isSubmitting || localSuccess}
                className="
                  flex-1 h-9 px-3 rounded-xl text-xs
                  bg-[var(--bg-elevated)] border border-[var(--border-default)]
                  text-[var(--text-primary)] placeholder:text-[var(--text-tertiary)]
                  focus:outline-none focus:border-[var(--border-accent)]
                  focus:ring-1 focus:ring-[var(--accent-primary)]
                  transition-colors duration-150
                  disabled:opacity-50
                "
              />
              <motion.button
                onClick={handleConnect}
                disabled={isSubmitting || !username.trim() || localSuccess}
                whileHover={{ scale: 1.05 }}
                whileTap={{ scale: 0.95 }}
                className="
                  h-9 px-3 rounded-xl text-xs font-semibold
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
                {dict.auth.lastFmSave}
              </motion.button>
            </div>

            {/* Error */}
            <AnimatePresence>
              {error && (
                <motion.div
                  initial={{ opacity: 0, height: 0 }}
                  animate={{ opacity: 1, height: "auto" }}
                  exit={{ opacity: 0, height: 0 }}
                  className="mt-2 flex items-center gap-1.5 text-xs text-red-400"
                >
                  <XCircle size={11} />
                  {error}
                </motion.div>
              )}
            </AnimatePresence>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}
