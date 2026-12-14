"use client";

// =============================================================================
// ODYSSEY TRACKER — HEADER v2
// Session-aware: shows user avatar, Last.fm connect widget, and sign-out.
// =============================================================================

import { useState, useRef, useEffect } from "react";
import { usePathname } from "next/navigation";
import { motion, AnimatePresence } from "framer-motion";
import {
  Moon,
  Sun,
  RefreshCw,
  Languages,
  LogOut,
  ChevronDown,
  User,
  AlertCircle,
  ExternalLink,
  Compass,
  LayoutDashboard,
  LibraryBig,
  ChartNoAxesCombined,
  Trophy,
  Radio,
  Share2,
} from "lucide-react";
import Image from "next/image";
import Link from "next/link";
import { signOut, useSession } from "next-auth/react";

import { useTheme } from "@/contexts/ThemeContext";
import { useLanguage } from "@/contexts/LanguageContext";
import { OdysseyMark } from "@/components/brand/OdysseyMark";
import { ListenBrainzConnectModal } from "@/components/dashboard/ListenBrainzConnectModal";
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
        border border-[var(--border-default)] bg-[var(--bg-elevated)]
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
        border border-[var(--border-default)] bg-[var(--bg-elevated)]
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
// Odyssey navigation — keeps the expanding product surface in one place.
// ---------------------------------------------------------------------------

const odysseyDestinations = [
  { href: "/dashboard", label: "Painel", detail: "Sua visão geral", icon: LayoutDashboard },
  { href: "/library", label: "Biblioteca", detail: "Faixas importadas", icon: LibraryBig },
  { href: "/reports", label: "Relatórios", detail: "Hábitos musicais", icon: ChartNoAxesCombined },
  { href: "/recap", label: "Recap", detail: "Seu cartão compartilhável", icon: Share2 },
  { href: "/achievements", label: "Conquistas", detail: "Marcos da jornada", icon: Trophy },
  { href: "/profile", label: "Perfil", detail: "Conta e identidade", icon: User },
  { href: "/sources", label: "Importação", detail: "ListenBrainz", icon: Radio },
];

function OdysseyNavigation() {
  const pathname = usePathname();
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const onOutside = (event: MouseEvent) => { if (ref.current && !ref.current.contains(event.target as Node)) setOpen(false); };
    const onEscape = (event: KeyboardEvent) => { if (event.key === "Escape") setOpen(false); };
    document.addEventListener("mousedown", onOutside); document.addEventListener("keydown", onEscape);
    return () => { document.removeEventListener("mousedown", onOutside); document.removeEventListener("keydown", onEscape); };
  }, []);
  const active = odysseyDestinations.find((item) => pathname === item.href);
  return <div ref={ref} className="relative">
    <motion.button type="button" onClick={() => setOpen((value) => !value)} whileHover={{ scale: 1.03 }} whileTap={{ scale: 0.96 }} aria-expanded={open} aria-haspopup="menu" className="inline-flex h-9 cursor-pointer items-center gap-2 rounded-xl border border-[var(--border-default)] bg-[var(--bg-elevated)] px-3 text-xs font-semibold text-[var(--text-secondary)] transition hover:border-[var(--border-accent)] hover:text-[var(--text-primary)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--accent-primary)]"><Compass size={15} className="text-[var(--text-accent)]" /><span className="hidden md:block">{active?.label ?? "Explorar"}</span><ChevronDown size={12} className={`transition-transform ${open ? "rotate-180" : ""}`} /></motion.button>
    <AnimatePresence>{open && <motion.nav initial={{ opacity: 0, y: -8, scale: .97 }} animate={{ opacity: 1, y: 0, scale: 1 }} exit={{ opacity: 0, y: -8, scale: .97 }} transition={{ duration: .16 }} aria-label="Navegação Odyssey" className="absolute right-0 top-11 z-50 w-[min(23rem,calc(100vw-2rem))] overflow-hidden rounded-2xl border border-[var(--border-default)] bg-[var(--bg-surface)] p-2 shadow-[var(--shadow-card)]"><p className="px-3 pb-2 pt-1 text-[.65rem] font-semibold uppercase tracking-[.14em] text-[var(--text-tertiary)]">Seu Odyssey</p><div className="grid gap-1 sm:grid-cols-2">{odysseyDestinations.map((item) => { const Icon = item.icon; const selected = pathname === item.href; return <Link key={item.href} href={item.href} onClick={() => setOpen(false)} className={`group flex cursor-pointer items-center gap-3 rounded-xl p-3 transition ${selected ? "bg-violet-500/14 text-violet-100" : "text-[var(--text-secondary)] hover:bg-[var(--bg-elevated)] hover:text-[var(--text-primary)]"}`}><span className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-lg ${selected ? "bg-violet-500/20" : "bg-[var(--bg-elevated)] group-hover:text-[var(--text-accent)]"}`}><Icon size={16} /></span><span className="min-w-0"><span className="block text-xs font-semibold">{item.label}</span><span className="mt-0.5 block truncate text-[.68rem] text-[var(--text-tertiary)]">{item.detail}</span></span></Link>; })}</div></motion.nav>}</AnimatePresence>
  </div>;
}

// ---------------------------------------------------------------------------
// User avatar + dropdown menu
// ---------------------------------------------------------------------------

function UserMenu() {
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
          border border-[var(--border-default)] bg-[var(--bg-elevated)]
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
            className="absolute right-0 top-11 z-50 w-80 max-w-[calc(100vw-2rem)] rounded-[var(--radius-lg)] border border-[var(--border-default)] bg-[var(--bg-surface)] py-3 shadow-[var(--shadow-card)]"
          >
            {/* User info */}
            <div className="px-4 pb-3">
              <p className="text-sm font-semibold text-[var(--text-primary)]">
                {session.user.name}
              </p>
              <p className="text-xs text-[var(--text-tertiary)] truncate">
                {session.user.email ?? "Sua conta Odyssey"}
              </p>
            </div>

            {/* Account connections */}
            <div className="border-y border-[var(--border-subtle)] px-4 py-3">
              <div className="mb-3 flex items-center justify-between gap-3">
                <div>
                  <p className="text-xs font-semibold uppercase tracking-[0.12em] text-[var(--text-secondary)]">Conexões</p>
                  <p className="mt-0.5 text-xs text-[var(--text-tertiary)]">Fontes usadas nas suas métricas</p>
                </div>
                <Link href="/sources" onClick={() => setOpen(false)} className="inline-flex shrink-0 items-center gap-1 text-xs font-semibold text-[var(--text-accent)] hover:text-violet-300">
                  Gerenciar <ExternalLink size={12} />
                </Link>
              </div>

              <div className="rounded-xl border border-[var(--border-default)] bg-[var(--bg-elevated)] p-3">
                <div className="flex items-start gap-2.5">
                  <span className="mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-violet-500/10 text-[var(--text-accent)]"><RefreshCw size={15} /></span>
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center justify-between gap-2">
                      <p className="text-xs font-semibold text-[var(--text-primary)]">ListenBrainz</p>
                      <span className="rounded-full bg-emerald-500/10 px-2 py-0.5 text-[0.62rem] font-semibold text-emerald-400">Gratuito</span>
                    </div>
                    <p className="mt-1 text-xs leading-relaxed text-[var(--text-secondary)]">
                      Importe seu histórico público sem token ou assinatura.
                    </p>
                    <div className="mt-3"><ListenBrainzConnectModal /></div>
                  </div>
                </div>
              </div>
            </div>

            {/* Sign out */}
            <button
              onClick={() => signOut({ callbackUrl: "/login" })}
              className="
                w-full flex cursor-pointer items-center gap-2.5 px-4 pt-3 text-xs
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
}

export function Header({
  syncState,
  onSync,
  syncLabel,
}: HeaderProps) {
  const { dict } = useLanguage();

  return (
    <motion.header
      initial={{ opacity: 0, y: -20 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.5, ease: [0.16, 1, 0.3, 1] }}
      className="sticky top-0 z-50 w-full border-b border-[var(--border-subtle)] bg-[var(--bg-surface)]"
    >
      <div className="max-w-7xl mx-auto px-4 sm:px-6 h-16 flex items-center justify-between gap-4">
        {/* Brand */}
        <Link href="/dashboard" aria-label="Ir para o painel Odyssey.fm" title="Ir para o painel" className="group -ml-2 flex min-w-0 items-center gap-3 rounded-xl px-2 py-1.5 transition hover:bg-white/[0.045] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--accent-primary)]">
          <div className="relative shrink-0 transition-transform duration-200 group-hover:scale-105 group-active:scale-95">
            <OdysseyMark size={36} shape="round" className="rounded-full shadow-[var(--shadow-glow-purple)]" />
            <span className="absolute inset-0 rounded-full ring-1 ring-[var(--accent-primary)] opacity-60 transition-opacity group-hover:opacity-100 pulse-ring" />
          </div>
          <div className="min-w-0">
            <p className="font-display font-bold text-sm tracking-[0.14em] text-[var(--text-primary)] leading-none">
              {dict.nav.brand}
            </p>
            <p className="text-[0.62rem] text-[var(--text-tertiary)] tracking-wider mt-0.5 leading-none hidden sm:block">
              {dict.nav.tagline}
            </p>
          </div>
        </Link>

        {/* Controls */}
        <div className="flex items-center gap-2">
          <OdysseyNavigation />
          {/* Sync button */}
          <motion.button
            onClick={onSync}
            disabled={syncState.isSyncing}
            whileHover={{ scale: 1.04 }}
            whileTap={{ scale: 0.92 }}
            title={syncState.isSyncing ? dict.hero.syncing : syncLabel ?? dict.hero.syncNow}
            className="
              hidden sm:flex items-center gap-2 px-3 h-9 rounded-xl text-xs font-medium
              border border-[var(--border-default)] bg-[var(--bg-elevated)]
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
          <UserMenu />
        </div>
      </div>
    </motion.header>
  );
}

export default Header;
