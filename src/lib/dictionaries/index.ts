// =============================================================================
// ODYSSEY TRACKER — DICTIONARIES INDEX
// =============================================================================

import type { LanguageDictionary, SupportedLocale } from "@/types";
import { ptBR } from "./pt-BR";
import { enUS } from "./en-US";

export const dictionaries: Record<SupportedLocale, LanguageDictionary> = {
  "pt-BR": ptBR,
  "en-US": enUS,
};

export { ptBR, enUS };
