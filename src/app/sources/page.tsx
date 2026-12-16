"use client";

import Link from "next/link";
import { FormEvent, useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  ArrowLeft,
  ArrowRight,
  CheckCircle2,
  ChevronRight,
  Clock3,
  Loader2,
  Database,
  Sparkles,
  ShieldCheck,
  Waves,
} from "lucide-react";

type Preview = {
  username: string;
  totalListens: number;
  lastListenAt: string | null;
  topArtists: Array<{ name: string; listens: number }>;
};

type Source = {
  id: string;
  username: string;
  historyImportComplete: boolean;
  historyImportedCount: number;
  historyScannedCount: number;
  totalListensEstimate: number | null;
  autoImportEnabled: boolean;
  autoImportPausedAt: string | null;
  lastAutomaticImportAt: string | null;
  lastError: string | null;
  metadataPendingCount: number;
};

type HistoryResult = {
  imported: number;
  scanned: number;
  hasMore: boolean;
  completed?: boolean;
  totalImported?: number;
  totalScanned?: number;
  estimatedTotal?: number | null;
  enrichment?: { resolved: number; linked: number; remaining: number; failed: number; rateLimited: boolean; retryAfterMs: number | null } | null;
};

type BatchProgress = {
  sourceId: string;
  targetSize: number;
  scannedInBatch: number;
  importedInBatch: number;
  totalScanned: number;
  totalImported: number;
  estimatedTotal: number | null;
  completed: boolean;
  enrichedInBatch: number;
  metadataRemaining: number | null;
  metadataRateLimited: boolean;
  metadataRetryAfterMs: number | null;
  statusLabel: string;
};

const LISTENS_PER_BATCH = 5_000;
const LISTENS_PER_PAGE = 1_000;
const PAUSE_BETWEEN_BATCHES_MS = 350;

const formatNumber = (value: number) => value.toLocaleString("pt-BR");

export default function SourcesPage() {
  const [username, setUsername] = useState("");
  const [preview, setPreview] = useState<Preview | null>(null);
  const [sources, setSources] = useState<Source[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const [connecting, setConnecting] = useState(false);
  const [linkedPreviewSourceId, setLinkedPreviewSourceId] = useState<string | null>(null);
  const [showManualProfile, setShowManualProfile] = useState(false);
  const [importingSourceId, setImportingSourceId] = useState<string | null>(null);
  const [batchProgress, setBatchProgress] = useState<BatchProgress | null>(null);
  const [pauseRequested, setPauseRequested] = useState(false);
  const stopImportRef = useRef(false);
  const autoResumeStartedRef = useRef(new Set<string>());
  const linkedPreviewRequestedRef = useRef(new Set<string>());

  const loadSources = useCallback(async () => {
    const response = await fetch("/api/sources/listenbrainz");
    if (!response.ok) return;

    const json = (await response.json()) as { ok: boolean; data?: Source[] };
    if (json.ok && json.data) setSources(json.data);
  }, []);

  useEffect(() => {
    const timer = window.setTimeout(() => void loadSources(), 0);
    return () => window.clearTimeout(timer);
  }, [loadSources]);

  // A ListenBrainz OAuth identity is already verified and stored at sign-in.
  // For a brand-new source, fetch the public preview automatically so the
  // person can immediately understand what will be imported and approve it.
  useEffect(() => {
    if (showManualProfile || preview || loading) return;

    const freshLinkedSource = sources.find((source) =>
      source.historyScannedCount === 0
      && source.historyImportedCount === 0
      && source.totalListensEstimate === null,
    );
    if (!freshLinkedSource || linkedPreviewRequestedRef.current.has(freshLinkedSource.id)) return;

    linkedPreviewRequestedRef.current.add(freshLinkedSource.id);
    setLinkedPreviewSourceId(freshLinkedSource.id);
    setUsername(freshLinkedSource.username);
    setLoading(true);
    setError(null);

    void fetch(`/api/listenbrainz/preview?username=${encodeURIComponent(freshLinkedSource.username)}`)
      .then(async (response) => {
        const json = (await response.json()) as { ok: boolean; data?: Preview; error?: string };
        if (!response.ok || !json.ok || !json.data) {
          throw new Error(json.error ?? "Não foi possível preparar a prévia da sua conta.");
        }
        setPreview(json.data);
      })
      .catch((cause: unknown) => {
        setLinkedPreviewSourceId(null);
        setError(cause instanceof Error ? cause.message : "Não foi possível preparar a prévia da sua conta.");
      })
      .finally(() => setLoading(false));
  }, [loading, preview, showManualProfile, sources]);

  const activeProgress = useMemo(
    () => batchProgress && importingSourceId === batchProgress.sourceId ? batchProgress : null,
    [batchProgress, importingSourceId],
  );

  async function previewProfile(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setLoading(true);
    setError(null);
    setPreview(null);
    setLinkedPreviewSourceId(null);

    try {
      const response = await fetch(
        "/api/listenbrainz/preview?username=" + encodeURIComponent(username.trim()),
      );
      const json = (await response.json()) as {
        ok: boolean;
        data?: Preview;
        error?: string;
      };
      if (!json.ok || !json.data) {
        throw new Error(json.error ?? "Não foi possível encontrar esse perfil.");
      }
      setPreview(json.data);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Não foi possível encontrar esse perfil.");
    } finally {
      setLoading(false);
    }
  }

  const importBatch = useCallback(async (
    sourceId: string,
    initialScanned: number,
    initialImported: number,
    estimatedTotal: number | null,
  ): Promise<BatchProgress> => {
    let scannedInBatch = 0;
    let importedInBatch = 0;
    let totalScanned = initialScanned;
    let totalImported = initialImported;
    let completed = false;
    let enrichedInBatch = 0;
    let metadataRemaining: number | null = null;
    let metadataRateLimited = false;
    let metadataRetryAfterMs: number | null = null;
    let statusLabel = "Preparando o próximo bloco…";

    const publishProgress = () => {
      const progress = {
        sourceId,
        targetSize: LISTENS_PER_BATCH,
        scannedInBatch,
        importedInBatch,
        totalScanned,
        totalImported,
        estimatedTotal,
        completed,
        enrichedInBatch,
        metadataRemaining,
        metadataRateLimited,
        metadataRetryAfterMs,
        statusLabel,
      };
      setBatchProgress(progress);
      return progress;
    };

    publishProgress();
    for (let page = 0; page < LISTENS_PER_BATCH / LISTENS_PER_PAGE; page += 1) {
      if (stopImportRef.current) return publishProgress();

      statusLabel = `Importando página ${page + 1} de 5…`;
      metadataRateLimited = false;
      metadataRetryAfterMs = null;
      publishProgress();

      const response = await fetch("/api/sources/listenbrainz/import", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ sourceId, mode: "history" }),
      });
      const json = (await response.json()) as {
        ok: boolean;
        data?: HistoryResult;
        error?: string;
      };
      if (!json.ok || !json.data) {
        throw new Error(json.error ?? "Não foi possível importar o histórico.");
      }

      scannedInBatch += json.data.scanned;
      importedInBatch += json.data.imported;
      totalScanned = json.data.totalScanned ?? initialScanned + scannedInBatch;
      totalImported = json.data.totalImported ?? initialImported + importedInBatch;
      estimatedTotal = json.data.estimatedTotal ?? estimatedTotal;
      completed = Boolean(json.data.completed) || !json.data.hasMore;
      enrichedInBatch += json.data.enrichment?.resolved ?? 0;
      metadataRemaining = json.data.enrichment?.remaining ?? metadataRemaining;
      metadataRateLimited = Boolean(json.data.enrichment?.rateLimited);
      metadataRetryAfterMs = json.data.enrichment?.retryAfterMs ?? null;
      statusLabel = metadataRateLimited
        ? "MusicBrainz pediu uma pequena pausa; suas escutas continuam protegidas."
        : `Página ${page + 1} salva e catálogo atualizado.`;
      const progress = publishProgress();

      const cooldownMs = metadataRetryAfterMs;
      if (metadataRateLimited && cooldownMs && !stopImportRef.current) {
        await new Promise((resolve) => window.setTimeout(resolve, Math.max(cooldownMs, 3_000)));
      }

      if (completed || stopImportRef.current) return progress;
    }

    return publishProgress();
  }, []);

  const startAutomaticImport = useCallback(async (
    sourceId: string,
    initialScanned: number,
    initialImported: number,
    estimatedTotal: number | null,
  ) => {
    autoResumeStartedRef.current.add(sourceId);
    setImportingSourceId(sourceId);
    setPauseRequested(false);
    stopImportRef.current = false;
    setError(null);

    let scanned = initialScanned;
    let imported = initialImported;
    let total = estimatedTotal;
    let completed = false;

    try {
      while (!stopImportRef.current && !completed) {
        const progress = await importBatch(sourceId, scanned, imported, total);
        scanned = progress.totalScanned;
        imported = progress.totalImported;
        total = progress.estimatedTotal;
        completed = progress.completed;

        if (!completed && !stopImportRef.current) {
          await new Promise((resolve) => window.setTimeout(resolve, PAUSE_BETWEEN_BATCHES_MS));
        }
      }
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Não foi possível importar o histórico.");
    } finally {
      setImportingSourceId(null);
      setPauseRequested(false);
      await loadSources();
    }
  }, [importBatch, loadSources]);

  async function requestImportPause(sourceId: string) {
    stopImportRef.current = true;
    setPauseRequested(true);
    try {
      await fetch("/api/sources/listenbrainz/import", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ sourceId, action: "pause" }),
      });
    } finally {
      await loadSources();
    }
  }

  async function resumeAutopilot(source: Source) {
    setError(null);
    const response = await fetch("/api/sources/listenbrainz/import", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ sourceId: source.id, action: "resume" }),
    });
    if (!response.ok) throw new Error("Não foi possível retomar a importação automática.");
    await startAutomaticImport(
      source.id,
      source.historyScannedCount,
      source.historyImportedCount,
      source.totalListensEstimate,
    );
  }

  useEffect(() => {
    if (importingSourceId) return;
    const resumable = sources.find((source) =>
      (!source.historyImportComplete || source.metadataPendingCount > 0)
      && source.autoImportEnabled
      // A newly linked OAuth source needs explicit confirmation after the
      // preview. Resuming an already-started/import-confirmed source stays
      // entirely automatic.
      && (source.totalListensEstimate !== null || source.historyScannedCount > 0 || source.historyImportedCount > 0)
      && !autoResumeStartedRef.current.has(source.id),
    );
    if (!resumable) return;

    autoResumeStartedRef.current.add(resumable.id);
    const timer = window.setTimeout(() => {
      void startAutomaticImport(
        resumable.id,
        resumable.historyScannedCount,
        resumable.historyImportedCount,
        resumable.totalListensEstimate,
      );
    }, 450);
    return () => window.clearTimeout(timer);
  }, [importingSourceId, sources, startAutomaticImport]);

  async function connectSource() {
    if (!preview) return;

    setConnecting(true);
    setError(null);
    try {
      const response = await fetch("/api/sources/listenbrainz", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ username: preview.username }),
      });
      const json = (await response.json()) as {
        ok: boolean;
        data?: { id: string };
        error?: string;
      };
      if (!json.ok || !json.data) {
        throw new Error(json.error ?? "Não foi possível salvar a fonte.");
      }

      const existingSource = sources.find((source) => source.id === json.data?.id);
      await startAutomaticImport(
        json.data.id,
        existingSource?.historyScannedCount ?? 0,
        existingSource?.historyImportedCount ?? 0,
        preview.totalListens,
      );
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Não foi possível salvar a fonte.");
    } finally {
      setConnecting(false);
    }
  }

  return (
    <main className="min-h-dvh bg-[var(--bg-base)] px-5 py-8 sm:px-8">
      <div className="mx-auto max-w-5xl">
        <Link
          href="/dashboard"
          className="inline-flex cursor-pointer items-center gap-2 text-sm text-[var(--text-secondary)] transition-colors hover:text-[var(--text-primary)]"
        >
          <ArrowLeft size={16} /> Voltar ao dashboard
        </Link>

        <header className="mt-14 max-w-3xl">
          <p className="text-sm font-medium text-[var(--text-accent)]">Sua biblioteca</p>
          <h1 className="mt-3 text-4xl font-bold sm:text-5xl">Sua história, no seu ritmo.</h1>
          <p className="mt-4 text-lg leading-relaxed text-[var(--text-secondary)]">
            Importe o histórico público do ListenBrainz em blocos seguros. Cada mil escutas é salva
            imediatamente, então você pode fechar a página e retomar quando quiser.
          </p>
        </header>

        <section className="mt-10" aria-label="Conectar ListenBrainz">
          <article className="glass-card border-[var(--border-accent)] p-6 sm:p-8">
            <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-start">
              <div className="flex gap-4">
                <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-violet-500/10 text-[var(--text-accent)]">
                  <Waves size={20} />
                </span>
                <div>
                  <h2 className="font-body text-xl font-semibold">ListenBrainz</h2>
                  <p className="mt-1 text-sm text-[var(--text-secondary)]">
                    {linkedPreviewSourceId
                      ? "Conta verificada no acesso. Sua prévia está pronta para revisão."
                      : "A fonte pública da sua biblioteca: sem senha e sem custo para você."}
                  </p>
                </div>
              </div>
              <span className="w-fit rounded-full border border-emerald-500/30 bg-emerald-500/10 px-2.5 py-1 text-[0.65rem] font-medium uppercase tracking-wider text-emerald-400">
                Gratuito
              </span>
            </div>

            {!linkedPreviewSourceId || showManualProfile ? (
              <form onSubmit={previewProfile} className="mt-7 flex flex-col gap-3 sm:flex-row">
                <label className="sr-only" htmlFor="listenbrainz-username">
                  Seu username no ListenBrainz
                </label>
                <input
                  id="listenbrainz-username"
                  value={username}
                  onChange={(event) => setUsername(event.target.value)}
                  placeholder="seu-username"
                  required
                  className="h-11 flex-1 rounded-xl border border-[var(--border-default)] bg-[var(--bg-elevated)] px-4 text-sm outline-none transition focus:border-[var(--border-accent)]"
                />
                <button
                  type="submit"
                  disabled={loading}
                  className="inline-flex h-11 cursor-pointer items-center justify-center gap-2 rounded-xl bg-[var(--accent-primary)] px-5 text-sm font-semibold text-white transition hover:brightness-110 disabled:cursor-not-allowed disabled:opacity-60"
                >
                  {loading ? <Loader2 className="animate-spin" size={16} /> : <>Ver prévia <ArrowRight size={16} /></>}
                </button>
              </form>
            ) : (
              <div className="mt-7 flex items-center gap-3 rounded-xl border border-violet-400/20 bg-violet-500/5 px-4 py-3 text-sm text-violet-100">
                <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-violet-500/15 text-violet-200">
                  {loading ? <Loader2 className="animate-spin" size={16} /> : <ShieldCheck size={16} />}
                </span>
                <p>{loading ? "Preparando a prévia do seu histórico…" : "Identidade confirmada via ListenBrainz OAuth."}</p>
              </div>
            )}

            {error && <p role="alert" className="mt-4 text-sm text-red-400">{error}</p>}

            {preview && (
              <div className="mt-6 rounded-2xl border border-emerald-500/20 bg-emerald-500/5 p-5">
                <p className="flex items-center gap-2 text-sm font-semibold text-emerald-300">
                  <CheckCircle2 size={16} /> {linkedPreviewSourceId ? "Sua conta ListenBrainz está pronta" : `Perfil encontrado: ${preview.username}`}
                </p>
                {linkedPreviewSourceId && (
                  <p className="mt-2 text-sm text-[var(--text-secondary)]">
                    @<strong className="font-semibold text-[var(--text-primary)]">{preview.username}</strong> foi reconhecido automaticamente. Confira o resumo antes de iniciar.
                  </p>
                )}
                <div className="mt-5 grid gap-4 sm:grid-cols-3">
                  <p className="text-sm text-[var(--text-secondary)]">
                    <strong className="block text-2xl text-[var(--text-primary)]">{formatNumber(preview.totalListens)}</strong>
                    escutas catalogadas
                  </p>
                  <p className="text-sm text-[var(--text-secondary)]">
                    <strong className="block text-2xl text-[var(--text-primary)]">{preview.topArtists.length}</strong>
                    artistas na prévia
                  </p>
                  <p className="text-sm text-[var(--text-secondary)]">
                    <strong className="block text-sm text-[var(--text-primary)]">
                      {preview.lastListenAt
                        ? new Intl.DateTimeFormat("pt-BR", { dateStyle: "medium" }).format(new Date(preview.lastListenAt))
                        : "—"}
                    </strong>
                    último dado disponível
                  </p>
                </div>
                {preview.topArtists.length > 0 && (
                  <p className="mt-4 text-sm text-[var(--text-secondary)]">
                    Mais ouvidos: {preview.topArtists.map((artist) => artist.name).join(", ")}.
                  </p>
                )}
                <button
                  onClick={() => void connectSource()}
                  disabled={connecting || importingSourceId !== null}
                  className="mt-6 inline-flex h-11 cursor-pointer items-center gap-2 rounded-xl border border-emerald-500/30 px-4 text-sm font-semibold text-emerald-300 transition hover:bg-emerald-500/10 disabled:cursor-not-allowed disabled:opacity-60"
                >
                  {connecting || importingSourceId ? <Loader2 className="animate-spin" size={15} /> : <CheckCircle2 size={15} />}
                  {linkedPreviewSourceId ? "Iniciar importação da minha biblioteca" : "Conectar e iniciar importação automática"}
                </button>
                {linkedPreviewSourceId && (
                  <button
                    type="button"
                    onClick={() => {
                      setShowManualProfile(true);
                      setLinkedPreviewSourceId(null);
                      setPreview(null);
                      setError(null);
                    }}
                    disabled={connecting || importingSourceId !== null}
                    className="ml-4 inline-flex h-11 cursor-pointer items-center text-sm font-semibold text-[var(--text-secondary)] transition hover:text-[var(--text-primary)] disabled:cursor-not-allowed disabled:opacity-60"
                  >
                    Usar outro perfil
                  </button>
                )}
              </div>
            )}
          </article>
        </section>

        {sources.length > 0 && (
          <section className="mt-10" aria-label="Históricos do ListenBrainz">
            <div className="flex flex-col justify-between gap-2 sm:flex-row sm:items-end">
              <div>
                <h2 className="font-display text-2xl font-bold">Seu histórico</h2>
                <p className="mt-1 text-sm text-[var(--text-secondary)]">
                  O piloto automático processa blocos de 5.000 escutas. O ponto exato fica salvo e é retomado ao voltar ao Odyssey.
                </p>
              </div>
              <span className="inline-flex items-center gap-1.5 text-xs text-[var(--text-tertiary)]">
                <ShieldCheck size={14} /> Retomável automaticamente
              </span>
            </div>

            <div className="mt-4 space-y-4">
              {sources.map((source) => {
                const importing = importingSourceId === source.id;
                const progress = batchProgress?.sourceId === source.id ? batchProgress : null;
                const total = progress?.estimatedTotal ?? source.totalListensEstimate;
                const scanned = progress?.totalScanned ?? source.historyScannedCount;
                const imported = progress?.totalImported ?? source.historyImportedCount;
                const complete = progress?.completed ?? (source.historyImportComplete && source.metadataPendingCount === 0);
                const percent = total && total > 0 ? Math.min(100, Math.round((scanned / total) * 100)) : null;
                const remaining = total && total > scanned ? total - scanned : 0;
                const remainingBatches = remaining > 0 ? Math.ceil(remaining / LISTENS_PER_BATCH) : 0;
                const batchPercent = progress ? Math.min(100, Math.round((progress.scannedInBatch / LISTENS_PER_BATCH) * 100)) : 0;
                const cataloguingOnly = Boolean(importing && progress && progress.scannedInBatch === 0 && progress.metadataRemaining !== null);
                const autopilotPaused = !source.autoImportEnabled && !complete;

                return (
                  <article key={source.id} className="glass-card overflow-hidden">
                    <div className="p-5 sm:p-6">
                      <div className="flex flex-col justify-between gap-5 lg:flex-row lg:items-start">
                        <div className="min-w-0 flex-1">
                          <div className="flex flex-wrap items-center gap-2">
                            <p className="font-body text-lg font-semibold text-[var(--text-primary)]">@{source.username}</p>
                            <span className={`rounded-full px-2 py-1 text-[0.65rem] font-medium uppercase tracking-wider ${complete ? "bg-emerald-500/10 text-emerald-300" : autopilotPaused ? "bg-amber-500/10 text-amber-200" : "bg-violet-500/10 text-violet-300"}`}>
                              {complete ? "Histórico completo" : autopilotPaused ? "Pausado" : "Piloto automático"}
                            </span>
                            {importing && <span className="flex items-center gap-1.5 text-[0.68rem] font-medium text-cyan-200"><span className="relative flex h-2 w-2"><span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-cyan-300/60" /><span className="relative inline-flex h-2 w-2 rounded-full bg-cyan-300" /></span>Ao vivo</span>}
                          </div>
                          <div className="mt-5 grid gap-4 sm:grid-cols-3">
                            <p className="text-sm text-[var(--text-secondary)]">
                              <strong className="block text-xl text-[var(--text-primary)]">{formatNumber(scanned)}{total ? ` / ${formatNumber(total)}` : ""}</strong>
                              escutas verificadas
                            </p>
                            <p className="text-sm text-[var(--text-secondary)]">
                              <strong className="block text-xl text-[var(--text-primary)]">{formatNumber(imported)}</strong>
                              escutas novas salvas
                            </p>
                            <p className="text-sm text-[var(--text-secondary)]">
                              <strong className="block text-xl text-[var(--text-primary)]">{complete ? "Pronto" : total ? formatNumber(remaining) : "—"}</strong>
                              {complete ? "histórico finalizado" : "escutas restantes"}
                            </p>
                          </div>
                          {percent !== null && (
                            <div className="mt-5 flex items-center gap-3">
                              <div className="progress-bar relative h-2 flex-1 overflow-hidden"><div className="progress-bar__fill transition-[width] duration-700 ease-out" style={{ width: `${percent}%` }} />{importing && <div className="absolute inset-y-0 w-24 animate-[pulse_1.2s_ease-in-out_infinite] bg-gradient-to-r from-transparent via-white/35 to-transparent" style={{ left: `${Math.max(0, percent - 8)}%` }} />}</div>
                              <span className="font-stat text-xs text-[var(--text-secondary)]">{percent}%</span>
                            </div>
                          )}
                        </div>

                        {!complete && (
                          <div className="w-full rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-elevated)] p-4 lg:max-w-sm">
                            <div className="flex items-center justify-between gap-3">
                              <div>
                                <p className="text-sm font-semibold">Importação automática</p>
                                <p className="mt-0.5 text-xs text-[var(--text-secondary)]">Blocos fixos de {formatNumber(LISTENS_PER_BATCH)} escutas</p>
                              </div>
                              {importing && <span className="flex items-center gap-1.5 rounded-full bg-violet-500/15 px-2 py-1 text-[0.65rem] font-semibold uppercase tracking-wider text-violet-200"><span className="h-1.5 w-1.5 animate-pulse rounded-full bg-violet-300" />Ativa</span>}
                            </div>

                            {importing && activeProgress ? (
                              <div className="mt-5" aria-live="polite">
                                <div className="mb-4 grid grid-cols-3 gap-2 text-center text-[0.62rem] font-medium uppercase tracking-wide">
                                  <div className="rounded-lg border border-violet-400/20 bg-violet-500/10 px-2 py-2 text-violet-200"><Waves className="mx-auto mb-1" size={14} />Escutas</div>
                                  <div className={`rounded-lg border px-2 py-2 ${activeProgress.enrichedInBatch > 0 || cataloguingOnly ? "border-cyan-300/30 bg-cyan-400/10 text-cyan-100" : "border-[var(--border-subtle)] text-[var(--text-tertiary)]"}`}><Database className={`mx-auto mb-1 ${cataloguingOnly ? "animate-pulse" : ""}`} size={14} />Catálogo</div>
                                  <div className={`rounded-lg border px-2 py-2 ${activeProgress.metadataRemaining === 0 ? "border-emerald-400/30 bg-emerald-500/10 text-emerald-200" : "border-[var(--border-subtle)] text-[var(--text-tertiary)]"}`}><Sparkles className="mx-auto mb-1" size={14} />Métricas</div>
                                </div>
                                <div className="flex items-center justify-between text-xs text-[var(--text-secondary)]">
                                  <span>{pauseRequested ? "Finalizando a etapa atual…" : activeProgress.metadataRateLimited ? "Aguardando o catálogo público…" : cataloguingOnly ? "Catalogando metadados encontrados…" : activeProgress.statusLabel}</span>
                                  <span>{cataloguingOnly ? `${activeProgress.enrichedInBatch} faixas` : `${formatNumber(activeProgress.scannedInBatch)} / ${formatNumber(LISTENS_PER_BATCH)}`}</span>
                                </div>
                                <div className="mt-2 h-2 overflow-hidden rounded-full bg-[var(--bg-base)]">
                                  <div className={`h-full rounded-full bg-gradient-to-r from-violet-500 via-fuchsia-400 to-cyan-300 transition-all duration-700 ${activeProgress.metadataRateLimited ? "animate-pulse" : ""}`} style={{ width: `${batchPercent || (cataloguingOnly ? 100 : 0)}%` }} />
                                </div>
                                <p className="mt-3 text-xs leading-relaxed text-[var(--text-secondary)]">
                                  {pauseRequested
                                    ? "A pausa será aplicada assim que esta página de mil escutas e seus metadados terminarem."
                                    : activeProgress.metadataRateLimited
                                      ? `O MusicBrainz limita consultas públicas para manter o serviço gratuito. O Odyssey aguarda cerca de ${Math.ceil((activeProgress.metadataRetryAfterMs ?? 3_000) / 1_000)} segundos e continua sozinho.`
                                    : `O Odyssey importa as escutas e confirma metadados em seguida. ${activeProgress.enrichedInBatch} faixas verificadas neste bloco${activeProgress.metadataRemaining !== null ? ` · ${formatNumber(activeProgress.metadataRemaining)} aguardam` : ""}.`}
                                </p>
                                <button type="button" onClick={() => void requestImportPause(source.id)} disabled={pauseRequested} className="mt-4 inline-flex h-10 w-full cursor-pointer items-center justify-center gap-2 rounded-xl border border-[var(--border-default)] px-4 text-sm font-semibold text-[var(--text-primary)] transition hover:bg-white/5 disabled:cursor-not-allowed disabled:opacity-60">
                                  {pauseRequested ? <Loader2 className="animate-spin" size={15} /> : null}
                                  {pauseRequested ? "Pausando com segurança…" : "Pausar após esta etapa"}
                                </button>
                              </div>
                            ) : (
                              <>
                                <p className="mt-5 text-sm leading-relaxed text-[var(--text-secondary)]">
                                  {autopilotPaused
                                    ? "O piloto foi pausado com segurança. Nenhuma escuta será repetida ao retomar."
                                    : remainingBatches > 0
                                      ? `Faltam cerca de ${remainingBatches} blocos. Ao voltar a esta página, o Odyssey retoma do ponto salvo.`
                                      : "O fim do histórico será identificado automaticamente."}
                                </p>
                                <button
                                  type="button"
                                  onClick={() => void resumeAutopilot(source)}
                                  disabled={importingSourceId !== null}
                                  className="mt-4 inline-flex h-11 w-full cursor-pointer items-center justify-center gap-2 rounded-xl bg-[var(--accent-primary)] px-4 text-sm font-semibold text-white transition hover:brightness-110 disabled:cursor-not-allowed disabled:opacity-60"
                                >
                                  <ChevronRight size={16} /> {autopilotPaused ? "Retomar piloto automático" : "Continuar importação agora"}
                                </button>
                                <p className="mt-3 flex items-start gap-1.5 text-xs leading-relaxed text-[var(--text-tertiary)]">
                                  <Clock3 className="mt-0.5 shrink-0" size={13} />
                                  Você pode sair. O progresso fica salvo e o piloto retoma automaticamente quando você voltar ao Odyssey.
                                </p>
                                {source.lastError && <p className="mt-3 rounded-lg border border-amber-500/20 bg-amber-500/5 px-3 py-2 text-xs leading-relaxed text-amber-100">Última pausa: {source.lastError}</p>}
                              </>
                            )}
                          </div>
                        )}
                      </div>
                    </div>
                    {progress && !importing && (
                      <div className="border-t border-[var(--border-subtle)] bg-emerald-500/5 px-5 py-3 text-sm text-emerald-300 sm:px-6">
                        {complete
                          ? "Histórico concluído. Suas métricas já podem usar todas as escutas encontradas."
                          : `${formatNumber(progress.scannedInBatch)} escutas verificadas no último bloco. A retomada automática está pronta quando você decidir continuar.`}
                      </div>
                    )}
                  </article>
                );
              })}
            </div>
          </section>
        )}

        {batchProgress && !importingSourceId && (
          <div className="mt-5 flex flex-wrap items-center gap-3" role="status">
            <p className="text-sm text-emerald-300">
              {batchProgress.completed
                ? "Importação concluída com segurança."
                : "O ponto de importação foi salvo. Você pode continuar em outro momento."}
            </p>
            <Link href="/dashboard" className="inline-flex h-9 cursor-pointer items-center gap-1.5 rounded-lg border border-emerald-500/30 px-3 text-xs font-semibold text-emerald-300 transition-colors hover:bg-emerald-500/10">
              Ver meus dados <ArrowRight size={14} />
            </Link>
          </div>
        )}

        <aside className="mt-8 flex gap-3 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-glass)] p-4 text-sm leading-relaxed text-[var(--text-secondary)]">
          <ShieldCheck className="mt-0.5 shrink-0 text-emerald-400" size={18} />
          Para manter o Odyssey rápido e gratuito, cada requisição trata no máximo 1.000 escutas. O progresso é salvo entre elas — inclusive em bibliotecas com centenas de milhares de registros.
        </aside>
      </div>
    </main>
  );
}
