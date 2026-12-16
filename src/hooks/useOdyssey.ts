// =============================================================================
// ODYSSEY TRACKER — DATA FETCHING HOOKS v3
// =============================================================================

"use client";

import useSWR, { type SWRConfiguration } from "swr";
import { useState, useCallback, useRef } from "react";
import { signOut } from "next-auth/react";
import type {
  DashboardData,
  Track,
  LastFmLinkResult,
  ApiResult,
  LibraryPage,
  LibraryTrackDetail,
  LibraryTrackScope,
  LibraryTrackSort,
  ListeningReport,
  ListeningReportPeriod,
  AchievementData,
  ProfileData,
} from "@/types";

let sessionRecoveryPromise: Promise<void> | null = null;

async function recoverExpiredSession(): Promise<void> {
  if (typeof window === "undefined") return;

  // Every protected SWR hook shares this promise. A stale page can have many
  // requests in flight, but an expired identity must be cleared and redirected
  // exactly once.
  if (!sessionRecoveryPromise) {
    sessionRecoveryPromise = signOut({ redirect: false })
      .catch(() => {
        // Even if the network drops while signing out, continue to the login
        // screen. Auth.js will clear the cookie on the next successful request.
      })
      .then(() => {
        window.location.replace("/login?error=SessionExpired");
      });
  }

  return sessionRecoveryPromise;
}

// ---------------------------------------------------------------------------
// Generic fetcher — detecta 401 e desloga automaticamente
// ---------------------------------------------------------------------------

async function fetcher<T>(url: string): Promise<T> {
  const res = await fetch(url);

  // A single 401 recovery prevents parallel SWR requests from repeatedly
  // invoking signOut and bouncing a visitor between /dashboard and /login.
  if (res.status === 401) {
    void recoverExpiredSession();
    throw new Error("Sessão expirada. Redirecionando para login...");
  }

  const json = (await res.json()) as ApiResult<T>;

  if (!json.ok) {
    throw new Error(json.error ?? "API error");
  }

  return json.data;
}

// ---------------------------------------------------------------------------
// useDashboard
// ---------------------------------------------------------------------------

const DASHBOARD_SWR: SWRConfiguration = {
  revalidateOnFocus: false,
  revalidateIfStale: false,
  dedupingInterval: 60_000,
  // Não tentar de novo em erro de auth
  shouldRetryOnError: (err: Error) => !err.message.includes("expirada"),
};

export function useDashboard(enabled = true) {
  return useSWR<DashboardData>(
    // Do not request protected data while useSession is still resolving. This
    // avoids treating the normal anonymous/loading state as an expired session.
    enabled ? "/api/dashboard" : null,
    fetcher<DashboardData>,
    DASHBOARD_SWR,
  );
}

// ---------------------------------------------------------------------------
// useAllTracks — busca TODAS as faixas épicas do usuário (para modal)
// ---------------------------------------------------------------------------

export function useAllEpicTracks(enabled: boolean) {
  return useSWR<Track[]>(enabled ? "/api/tracks" : null, fetcher<Track[]>, {
    revalidateOnFocus: false,
    revalidateIfStale: false,
    dedupingInterval: 120_000,
  });
}

/** Full, server-paginated ListenBrainz library explorer. */
export function useLibraryExplorer(params: {
  query: string;
  scope: LibraryTrackScope;
  sort: LibraryTrackSort;
  page: number;
}) {
  const search = new URLSearchParams({
    q: params.query,
    scope: params.scope,
    sort: params.sort,
    page: String(params.page),
  });
  return useSWR<LibraryPage>(
    `/api/library?${search.toString()}`,
    fetcher<LibraryPage>,
    { revalidateOnFocus: false, keepPreviousData: true, dedupingInterval: 20_000 },
  );
}

/** Full user-scoped details for an aggregated library recording. */
export function useLibraryTrackDetail(search: Pick<URLSearchParams, "toString"> | null) {
  const query = search?.toString() ?? "";
  return useSWR<LibraryTrackDetail>(
    query ? `/api/library/detail?${query}` : null,
    fetcher<LibraryTrackDetail>,
    { revalidateOnFocus: false, dedupingInterval: 30_000 },
  );
}

export function useListeningReport(period: ListeningReportPeriod) {
  return useSWR<ListeningReport>(
    `/api/reports?period=${period}`,
    fetcher<ListeningReport>,
    { revalidateOnFocus: false, keepPreviousData: true, dedupingInterval: 30_000 },
  );
}

/** Computed milestones based only on the current imported library. */
export function useAchievements() {
  return useSWR<AchievementData>(
    "/api/achievements",
    fetcher<AchievementData>,
    { revalidateOnFocus: false, dedupingInterval: 30_000 },
  );
}

export function useProfile() {
  return useSWR<ProfileData>(
    "/api/profile",
    fetcher<ProfileData>,
    { revalidateOnFocus: false, dedupingInterval: 30_000 },
  );
}

// ---------------------------------------------------------------------------
// useNowPlaying — polling a cada 15s
// ---------------------------------------------------------------------------

export function useNowPlaying(enabled = true) {
  return useSWR<Track | null>(
    enabled ? "/api/spotify/now-playing" : null,
    fetcher<Track | null>,
    {
      refreshInterval: 15_000,
      revalidateOnFocus: true,
      dedupingInterval: 10_000,
      refreshWhenHidden: false,
      shouldRetryOnError: false, // Spotify offline não é motivo de retry agressivo
    },
  );
}

// ---------------------------------------------------------------------------
// useSync — consome o stream SSE de /api/sync/stream para progresso em
// tempo real. Cai para o POST tradicional (/api/sync) automaticamente se
// o navegador não suportar EventSource (extremamente raro hoje em dia).
// ---------------------------------------------------------------------------

export interface SyncProgress {
  phase: "idle" | "spotify" | "lastfm_tracks" | "lastfm_artists" | "lastfm_timeline" | "saving" | "done";
  message: string;
  epicFound?: number;
  scanned?: number;
  totalToScan?: number;
}

const IDLE_PROGRESS: SyncProgress = { phase: "idle", message: "" };

export function useSync(onSuccess?: () => void) {
  const [isSyncing, setIsSyncing] = useState(false);
  const [syncError, setSyncError] = useState<string | null>(null);
  const [lastSyncedAt, setLastSyncedAt] = useState<string | null>(null);
  const [progress, setProgress] = useState<SyncProgress>(IDLE_PROGRESS);
  const esRef = useRef<EventSource | null>(null);
  const timeoutRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const cleanup = useCallback(() => {
    esRef.current?.close();
    esRef.current = null;
    if (timeoutRef.current) {
      clearTimeout(timeoutRef.current);
      timeoutRef.current = null;
    }
  }, []);

  // Fallback: POST tradicional sem progresso incremental — usado apenas
  // se EventSource não estiver disponível no ambiente do cliente.
  const triggerSyncFallback = useCallback(async () => {
    try {
      const res = await fetch("/api/sync", { method: "POST" });
      if (res.status === 401) {
        await recoverExpiredSession();
        return;
      }
      const json = (await res.json()) as ApiResult<{ tracksProcessed: number }>;
      if (!json.ok) {
        setSyncError(json.error ?? "Sync falhou");
        return;
      }
      setLastSyncedAt(new Date().toISOString());
      setProgress({ phase: "done", message: `${json.data.tracksProcessed} faixas processadas`, epicFound: json.data.tracksProcessed });
      onSuccess?.();
    } catch (err) {
      setSyncError(err instanceof Error ? err.message : "Sync falhou");
    } finally {
      setIsSyncing(false);
    }
  }, [onSuccess]);

  const triggerSync = useCallback(() => {
    if (isSyncing) return;

    cleanup();
    setIsSyncing(true);
    setSyncError(null);
    setProgress({ phase: "spotify", message: "Iniciando sincronização..." });

    // Navegadores muito antigos / ambientes sem EventSource → fallback
    if (typeof EventSource === "undefined") {
      void triggerSyncFallback();
      return;
    }

    const es = new EventSource("/api/sync/stream");
    esRef.current = es;

    // Timeout de segurança no cliente — espelha o maxDuration do servidor
    // com uma margem extra, caso a conexão SSE fique pendurada sem nunca
    // emitir "error" ou "complete".
    timeoutRef.current = setTimeout(() => {
      cleanup();
      setIsSyncing(false);
      setSyncError("Sync expirou por timeout. Tente novamente.");
    }, 330_000); // 5min30s — 30s de margem sobre o maxDuration de 300s

    es.addEventListener("progress", (ev) => {
      try {
        const data = JSON.parse((ev as MessageEvent).data) as SyncProgress;
        setProgress(data);
      } catch {
        // ignora mensagens malformadas
      }
    });

    es.addEventListener("complete", (ev) => {
      try {
        const data = JSON.parse((ev as MessageEvent).data) as { tracksProcessed: number };
        setProgress({
          phase: "done",
          message: `${data.tracksProcessed} faixas épicas encontradas!`,
          epicFound: data.tracksProcessed,
        });
        setLastSyncedAt(new Date().toISOString());
        onSuccess?.();
      } finally {
        cleanup();
        setIsSyncing(false);
      }
    });

    es.addEventListener("error", (ev) => {
      // EventSource dispara "error" tanto para erros de aplicação (que nós
      // emitimos explicitamente) quanto para falhas de conexão de rede.
      // Tentamos extrair uma mensagem; se não houver, assumimos rede.
      let message = "Erro de conexão durante o sync.";
      try {
        const data = (ev as MessageEvent).data;
        if (data) {
          const parsed = JSON.parse(data) as { message?: string };
          if (parsed.message) message = parsed.message;
        }
      } catch {
        // sem payload — provavelmente desconexão de rede/EventSource nativo
      }
      setSyncError(message);
      cleanup();
      setIsSyncing(false);
    });
  }, [isSyncing, onSuccess, cleanup, triggerSyncFallback]);

  return { triggerSync, isSyncing, syncError, lastSyncedAt, progress };
}

// ---------------------------------------------------------------------------
// useLastFmLink
// ---------------------------------------------------------------------------

export function useLastFmLink() {
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const connect = useCallback(
    async (username: string): Promise<LastFmLinkResult> => {
      setIsSubmitting(true);
      setError(null);
      try {
        const res = await fetch("/api/lastfm/connect", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ username }),
        });
        const json = (await res.json()) as ApiResult<LastFmLinkResult>;
        if (!json.ok) {
          setError(json.error ?? "Falha ao conectar Last.fm");
          return { success: false, error: json.error };
        }
        return json.data;
      } catch (err) {
        const msg = err instanceof Error ? err.message : "Erro desconhecido";
        setError(msg);
        return { success: false, error: msg };
      } finally {
        setIsSubmitting(false);
      }
    },
    [],
  );

  const disconnect = useCallback(async (): Promise<boolean> => {
    setIsSubmitting(true);
    setError(null);
    try {
      const res = await fetch("/api/lastfm/connect", { method: "DELETE" });
      const json = (await res.json()) as ApiResult<LastFmLinkResult>;
      return json.ok;
    } catch {
      setError("Falha ao desconectar");
      return false;
    } finally {
      setIsSubmitting(false);
    }
  }, []);

  return { connect, disconnect, isSubmitting, error };
}
