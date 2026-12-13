"use client";

// =============================================================================
// ODYSSEY TRACKER — LANGUAGE CONTEXT
// Pure front-end locale management. No URL changes, no server round-trips.
// Persisted to localStorage so the user's choice survives page refreshes.
// =============================================================================

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from "react";

import type { LanguageContextValue, SupportedLocale } from "@/types";
import { dictionaries } from "@/lib/dictionaries";

// ---------------------------------------------------------------------------
// Constants
// ---------------------------------------------------------------------------

const LOCALE_STORAGE_KEY = "odyssey-locale";
const DEFAULT_LOCALE: SupportedLocale = "pt-BR";

const LOCALE_SEQUENCE: SupportedLocale[] = ["pt-BR", "en-US"];

// ---------------------------------------------------------------------------
// Context
// ---------------------------------------------------------------------------

const LanguageContext = createContext<LanguageContextValue | null>(null);

// ---------------------------------------------------------------------------
// Provider
// ---------------------------------------------------------------------------

interface LanguageProviderProps {
  children: ReactNode;
}

export function LanguageProvider({ children }: LanguageProviderProps) {
  // Initialise from localStorage on the client; fall back to default.
  const [locale, setLocale] = useState<SupportedLocale>(() => {
    if (typeof window === "undefined") return DEFAULT_LOCALE;
    const stored = localStorage.getItem(LOCALE_STORAGE_KEY) as SupportedLocale | null;
    return stored && stored in dictionaries ? stored : DEFAULT_LOCALE;
  });

  // Keep localStorage in sync whenever the locale changes.
  useEffect(() => {
    localStorage.setItem(LOCALE_STORAGE_KEY, locale);
    // Update the HTML lang attribute for accessibility and SEO signals.
    document.documentElement.lang = locale;
  }, [locale]);

  /** Cycle through available locales (future-proof for >2 languages). */
  const toggleLocale = useCallback(() => {
    setLocale((current) => {
      const idx = LOCALE_SEQUENCE.indexOf(current);
      return LOCALE_SEQUENCE[(idx + 1) % LOCALE_SEQUENCE.length];
    });
  }, []);

  // Memoised so consumers only re-render when locale actually changes.
  const value = useMemo<LanguageContextValue>(
    () => ({
      locale,
      dict: dictionaries[locale],
      toggleLocale,
    }),
    [locale, toggleLocale]
  );

  return (
    <LanguageContext.Provider value={value}>
      {children}
    </LanguageContext.Provider>
  );
}

// ---------------------------------------------------------------------------
// Hook
// ---------------------------------------------------------------------------

/**
 * Hook to access the language context.
 * Must be used inside <LanguageProvider>.
 */
export function useLanguage(): LanguageContextValue {
  const ctx = useContext(LanguageContext);
  if (!ctx) {
    throw new Error("useLanguage must be used within a <LanguageProvider>");
  }
  return ctx;
}
