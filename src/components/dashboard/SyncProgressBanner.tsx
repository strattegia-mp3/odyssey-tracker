"use client";

// =============================================================================
// ODYSSEY TRACKER — SYNC PROGRESS BANNER
//
// Exibido no topo do dashboard enquanto a sincronização está em andamento.
// Consome o estado de `progress` retornado por useSync() (que por sua vez
// vem do stream SSE de /api/sync/stream), mostrando em tempo real:
//
//   • Fase atual ("Conectando ao Last.fm...", "Salvando artistas...")
//   • Contador "X/Y faixas escaneadas" durante a busca de épicas
//   • Contador de faixas épicas já encontradas, crescendo ao vivo
//
// Isso substitui um spinner genérico por feedback factual — essencial
// quando o sync de uma conta com 100k+ scrobbles pode levar mais de um
// minuto: o usuário precisa ver que algo está de fato acontecendo.
// =============================================================================

import { motion, AnimatePresence } from "framer-motion";
import { RefreshCw, AlertTriangle, CheckCircle2, Music2, Radio, Database } from "lucide-react";
import type { SyncProgress } from "@/hooks/useOdyssey";

interface SyncProgressBannerProps {
  isSyncing: boolean;
  error: string | null;
  progress: SyncProgress;
  onRetry: () => void;
}

const PHASE_ICON: Record<SyncProgress["phase"], React.ComponentType<{ size?: number; className?: string }>> = {
  idle: RefreshCw,
  spotify: Music2,
  lastfm_tracks: Radio,
  lastfm_artists: Radio,
  lastfm_timeline: Database,
  saving: Database,
  done: CheckCircle2,
};

export function SyncProgressBanner({ isSyncing, error, progress, onRetry }: SyncProgressBannerProps) {
  if (!isSyncing && !error) return null;

  const Icon = PHASE_ICON[progress.phase] ?? RefreshCw;

  // Calcula percentual de scan quando disponível (fase lastfm_tracks/timeline)
  const scanPercent =
    progress.totalToScan && progress.totalToScan > 0
      ? Math.min(100, Math.round(((progress.scanned ?? 0) / progress.totalToScan) * 100))
      : null;

  return (
    <AnimatePresence>
      <motion.div
        initial={{ opacity: 0, height: 0 }}
        animate={{ opacity: 1, height: "auto" }}
        exit={{ opacity: 0, height: 0 }}
        className={`glass-card px-4 py-3 flex items-center gap-3 text-sm border overflow-hidden
          ${error ? "border-red-500/30 bg-red-500/5" : "border-[var(--border-accent)] bg-violet-500/5"}`}
      >
        {isSyncing ? (
          <>
            <motion.span
              animate={{ rotate: 360 }}
              transition={{ duration: 1.4, repeat: Infinity, ease: "linear" }}
              className="shrink-0 text-[var(--text-accent)]"
            >
              <Icon size={16} />
            </motion.span>

            <div className="min-w-0 flex-1">
              <p className="font-medium text-[var(--text-primary)] text-xs">
                {progress.message || "Sincronizando seus dados..."}
              </p>

              {/* Contador de faixas épicas encontradas — cresce ao vivo */}
              {typeof progress.epicFound === "number" && progress.phase === "lastfm_tracks" && (
                <p className="text-[0.68rem] text-[var(--text-accent)] font-stat mt-0.5">
                  {progress.epicFound} {progress.epicFound === 1 ? "faixa épica encontrada" : "faixas épicas encontradas"}
                </p>
              )}

              {/* Barra de progresso de scan, quando temos total conhecido */}
              {scanPercent !== null && (
                <div className="mt-1.5 flex items-center gap-2">
                  <div className="progress-bar flex-1">
                    <div className="progress-bar__fill" style={{ width: `${scanPercent}%` }} />
                  </div>
                  <span className="text-[0.62rem] text-[var(--text-tertiary)] font-stat shrink-0">
                    {progress.scanned}/{progress.totalToScan}
                  </span>
                </div>
              )}

              {!scanPercent && (
                <p className="text-[0.65rem] text-[var(--text-secondary)] mt-0.5">
                  Isso pode levar até 1–2 minutos para contas com muito histórico
                </p>
              )}
            </div>
          </>
        ) : error ? (
          <>
            <AlertTriangle size={15} className="text-red-400 shrink-0" />
            <div className="flex-1 min-w-0">
              <p className="font-medium text-red-400 text-xs">Erro na sincronização</p>
              <p className="text-[0.65rem] text-[var(--text-secondary)] truncate">{error}</p>
            </div>
            <button onClick={onRetry} className="text-xs font-medium text-[var(--text-accent)] hover:underline shrink-0">
              Tentar novamente
            </button>
          </>
        ) : null}
      </motion.div>
    </AnimatePresence>
  );
}
