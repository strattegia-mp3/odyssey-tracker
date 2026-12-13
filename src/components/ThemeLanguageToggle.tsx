"use client";

// =============================================================================
// ODYSSEY TRACKER — HEADER v2
// Session-aware: shows user avatar, Last.fm connect widget, and sign-out.
// =============================================================================

import { useState, useRef, useEffect } from "react";
import { motion, AnimatePresence } from "framer-motion";
import {
  Moon,
  Sun,
  Music2,
  RefreshCw,
  Languages,
  LogOut,
  ChevronDown,
  User,
  AlertCircle,
} from "lucide-react";
import Image from "next/image";
import { signOut, useSession } from "next-auth/react";

import { useTheme } from "@/contexts/ThemeContext";
import { useLanguage } from "@/contexts/LanguageContext";
import { LastFmConnect } from "@/components/dashboard/LastFmConnect";
import type { SyncState } from "@/types";

// ---------------------------------------------------------------------------
// Icon toggle button
// ---------------------------------------------------------------------------

function IconToggle({
  onClick,
  ariaLabel,
  className = "",
  children,
}: {
  onClick: () => void;
  ariaLabel: string;
  className?: string;
  children: React.ReactNode;
}) {
  return (
    <motion.button
      onClick={onClick}
      aria-label={ariaLabel}
      whileHover={{ scale: 1.08 }}
      whileTap={{ scale: 0.92 }}
      className={`
        relative flex items-center justify-center w-9 h-9 rounded-xl
        border border-[var(--border-default)] bg-[var(--bg-glass)] backdrop-blur-md
        text-[var(--text-secondary)] hover:text-[var(--text-accent)]
        hover:border-[var(--border-accent)] hover:shadow-[var(--shadow-glow-purple)]
        transition-colors duration-200
        focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--accent-primary)]
        ${className}
      `}
    >
      {children}
    </motion.button>
  );
}

// ---------------------------------------------------------------------------
// Theme toggle
// ---------------------------------------------------------------------------

function ThemeToggle() {
  const { theme, toggleTheme } = useTheme();
  const { dict } = useLanguage();
  return (
    <IconToggle onClick={toggleTheme} ariaLabel={dict.nav.toggleTheme}>
      <AnimatePresence mode="wait" initial={false}>
        {theme === "dark" ? (
          <motion.span
            key="moon"
            initial={{ opacity: 0, rotate: -30, scale: 0.7 }}
            animate={{ opacity: 1, rotate: 0, scale: 1 }}
            exit={{ opacity: 0, rotate: 30, scale: 0.7 }}
            transition={{ duration: 0.18 }}
          >
            <Moon size={15} />
          </motion.span>
        ) : (
          <motion.span
            key="sun"
            initial={{ opacity: 0, rotate: 30, scale: 0.7 }}
            animate={{ opacity: 1, rotate: 0, scale: 1 }}
            exit={{ opacity: 0, rotate: -30, scale: 0.7 }}
            transition={{ duration: 0.18 }}
          >
            <Sun size={15} />
          </motion.span>
        )}
      </AnimatePresence>
    </IconToggle>
  );
}

// ---------------------------------------------------------------------------
// Language toggle
// ---------------------------------------------------------------------------

function LanguageToggle() {
  const { locale, dict, toggleLocale } = useLanguage();
  return (
    <motion.button
      onClick={toggleLocale}
      aria-label={dict.nav.toggleLanguage}
      whileHover={{ scale: 1.04 }}
      whileTap={{ scale: 0.94 }}
      className="
        flex items-center gap-1.5 px-3 h-9 rounded-xl text-xs font-medium tracking-wide
        border border-[var(--border-default)] bg-[var(--bg-glass)] backdrop-blur-md
        text-[var(--text-secondary)] hover:text-[var(--text-accent)] hover:border-[var(--border-accent)]
        transition-colors duration-200
        focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--accent-primary)]
      "
    >
      <Languages size={13} className="shrink-0" />
      <AnimatePresence mode="wait" initial={false}>
        <motion.span
          key={locale}
          initial={{ opacity: 0, y: -5 }}
          animate={{ opacity: 1, y: 0 }}
          exit={{ opacity: 0, y: 5 }}
          transition={{ duration: 0.15 }}
          className="font-stat leading-none"
        >
          {locale === "pt-BR" ? "PT" : "EN"}
        </motion.span>
      </AnimatePresence>
    </motion.button>
  );
}

// ---------------------------------------------------------------------------
// User avatar + dropdown menu
// ---------------------------------------------------------------------------

interface UserMenuProps {
  lastFmConnected: boolean;
  lastFmUsername: string | null | undefined;
}

function UserMenu({ lastFmConnected, lastFmUsername }: UserMenuProps) {
  const { data: session } = useSession();
  const { dict } = useLanguage();
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDivElement>(null);

  // Close on click outside
  useEffect(() => {
    function handler(e: MouseEvent) {
      if (ref.current && !ref.current.contains(e.target as Node))
        setOpen(false);
    }
    document.addEventListener("mousedown", handler);
    return () => document.removeEventListener("mousedown", handler);
  }, []);

  if (!session?.user) return null;

  const avatarUrl = session.user.image;
  const displayName = session.user.name?.split(" ")[0] ?? "User";

  return (
    <div ref={ref} className="relative">
      <motion.button
        onClick={() => setOpen((o) => !o)}
        whileHover={{ scale: 1.02 }}
        whileTap={{ scale: 0.97 }}
        className="
          flex items-center gap-2 pl-1 pr-3 h-9 rounded-xl
          border border-[var(--border-default)] bg-[var(--bg-glass)] backdrop-blur-md
          text-[var(--text-secondary)] hover:border-[var(--border-accent)]
          transition-colors duration-200
          focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--accent-primary)]
        "
      >
        {/* Avatar */}
        <div className="w-7 h-7 rounded-lg overflow-hidden bg-[var(--bg-elevated)] border border-[var(--border-subtle)] shrink-0">
          {avatarUrl ? (
            <Image
              src={avatarUrl}
              alt={displayName}
              width={28}
              height={28}
              className="object-cover w-full h-full"
            />
          ) : (
            <div className="w-full h-full flex items-center justify-center">
              <User size={14} className="text-[var(--text-tertiary)]" />
            </div>
          )}
        </div>
        <span className="text-xs font-medium text-[var(--text-primary)] hidden sm:block">
          {displayName}
        </span>
        <motion.span
          animate={{ rotate: open ? 180 : 0 }}
          transition={{ duration: 0.2 }}
        >
          <ChevronDown size={12} className="text-[var(--text-tertiary)]" />
        </motion.span>
      </motion.button>

      {/* Dropdown */}
      <AnimatePresence>
        {open && (
          <motion.div
            initial={{ opacity: 0, y: -8, scale: 0.96 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: -8, scale: 0.96 }}
            transition={{ duration: 0.18, ease: [0.16, 1, 0.3, 1] }}
            className="
              absolute right-0 top-11 z-50 w-64
              glass-card py-2 shadow-[var(--shadow-glow-purple)]
            "
          >
            {/* User info */}
            <div className="px-4 py-2 border-b border-[var(--border-subtle)] mb-1">
              <p className="text-xs font-semibold text-[var(--text-primary)]">
                {session.user.name}
              </p>
              <p className="text-xs text-[var(--text-tertiary)] truncate">
                {session.user.email}
              </p>
            </div>

            {/* Last.fm section */}
            <div className="px-4 py-2 border-b border-[var(--border-subtle)] mb-1">
              <LastFmConnect
                isConnected={lastFmConnected}
                currentUsername={lastFmUsername}
                onSuccess={() => setOpen(false)}
              />
            </div>

            {/* Sign out */}
            <button
              onClick={() => signOut({ callbackUrl: "/login" })}
              className="
                w-full flex items-center gap-2.5 px-4 py-2 text-xs
                text-[var(--text-secondary)] hover:text-red-400
                hover:bg-red-500/5 transition-colors duration-150
                focus-visible:outline-none
              "
            >
              <LogOut size={13} />
              {dict.nav.signOut}
            </button>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}

// ---------------------------------------------------------------------------
// Main Header
// ---------------------------------------------------------------------------

interface HeaderProps {
  syncState: SyncState;
  onSync: () => void;
  syncLabel?: string;
  lastFmConnected?: boolean;
  lastFmUsername?: string | null;
}

export function Header({
  syncState,
  onSync,
  syncLabel,
  lastFmConnected = false,
  lastFmUsername,
}: HeaderProps) {
  const { dict } = useLanguage();

  return (
    <motion.header
      initial={{ opacity: 0, y: -20 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.5, ease: [0.16, 1, 0.3, 1] }}
      className="sticky top-0 z-50 w-full border-b border-[var(--border-subtle)] bg-[var(--bg-glass)] backdrop-blur-xl"
    >
      <div className="max-w-7xl mx-auto px-4 sm:px-6 h-16 flex items-center justify-between gap-4">
        {/* Brand */}
        <div className="flex items-center gap-3 min-w-0">
          <div
            className="
            relative flex items-center justify-center w-9 h-9 rounded-xl shrink-0
            bg-gradient-to-br from-[var(--accent-primary)] to-[var(--accent-secondary)]
            shadow-[var(--shadow-glow-purple)]
          "
          >
            <Music2 size={17} className="text-white" />
            <span className="absolute inset-0 rounded-xl ring-1 ring-[var(--accent-primary)] opacity-60 pulse-ring" />
          </div>
          <div className="min-w-0">
            <p className="font-display font-bold text-sm tracking-widest uppercase text-[var(--text-primary)] leading-none">
              {dict.nav.brand}
            </p>
            <p className="text-[0.62rem] text-[var(--text-tertiary)] tracking-wider mt-0.5 leading-none hidden sm:block">
              {dict.nav.tagline}
            </p>
          </div>
        </div>

        {/* Controls */}
        <div className="flex items-center gap-2">
          {/* Sync button */}
          <motion.button
            onClick={onSync}
            disabled={syncState.isSyncing}
            whileHover={{ scale: 1.04 }}
            whileTap={{ scale: 0.92 }}
            title={syncState.isSyncing ? dict.hero.syncing : syncLabel ?? dict.hero.syncNow}
            className="
              hidden sm:flex items-center gap-2 px-3 h-9 rounded-xl text-xs font-medium
              border border-[var(--border-default)] bg-[var(--bg-glass)] backdrop-blur-md
              text-[var(--text-secondary)] hover:text-[var(--text-accent)] hover:border-[var(--border-accent)]
              disabled:opacity-40 disabled:cursor-not-allowed transition-colors duration-200
              focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--accent-primary)]
            "
          >
            {syncState.error ? (
              <AlertCircle size={13} className="text-red-400" />
            ) : (
              <motion.span
                animate={{ rotate: syncState.isSyncing ? 360 : 0 }}
                transition={{
                  duration: 1,
                  repeat: syncState.isSyncing ? Infinity : 0,
                  ease: "linear",
                }}
              >
                <RefreshCw size={13} />
              </motion.span>
            )}
            <span>
              {syncState.isSyncing ? dict.hero.syncing : syncLabel ?? dict.hero.syncNow}
            </span>
          </motion.button>

          <div className="w-px h-5 bg-[var(--border-subtle)] mx-1 hidden sm:block" />

          <LanguageToggle />
          <ThemeToggle />

          {/* User menu */}
          <UserMenu
            lastFmConnected={lastFmConnected}
            lastFmUsername={lastFmUsername}
          />
        </div>
      </div>
    </motion.header>
  );
}

export default Header;
