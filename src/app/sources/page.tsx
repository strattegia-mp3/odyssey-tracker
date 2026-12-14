"use client";

import Link from "next/link";
import { FormEvent, useCallback, useEffect, useMemo, useState } from "react";
import {
  ArrowLeft,
  ArrowRight,
  CheckCircle2,
  ChevronRight,
  Clock3,
  Loader2,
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
};

type HistoryResult = {
  imported: number;
  scanned: number;
  hasMore: boolean;
  completed?: boolean;
  totalImported?: number;
  totalScanned?: number;
  estimatedTotal?: number | null;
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
};

const BATCH_OPTIONS = [
  { value: 1_000, label: "1.000" },
  { value: 5_000, label: "5.000", recommended: true },
  { value: 10_000, label: "10.000" },
];

const formatNumber = (value: number) => value.toLocaleString("pt-BR");

export default function SourcesPage() {
  const [username, setUsername] = useState("");
  const [preview, setPreview] = useState<Preview | null>(null);
  const [sources, setSources] = useState<Source[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const [connecting, setConnecting] = useState(false);
  const [batchSize, setBatchSize] = useState(5_000);
  const [importingSourceId, setImportingSourceId] = useState<string | null>(null);
  const [batchProgress, setBatchProgress] = useState<BatchProgress | null>(null);

  const loadSources = useCallback(async () => {
    const response = await fetch("/api/sources/listenbrainz");
    if (!response.ok) return;

    const json = (await response.json()) as { ok: boolean; data?: Source[] };
    if (json.ok && json.data) setSources(json.data);
  }, []);

  useEffect(() => {
    void loadSources();
  }, [loadSources]);

  const activeProgress = useMemo(
    () => batchProgress && importingSourceId === batchProgress.sourceId ? batchProgress : null,
    [batchProgress, importingSourceId],
  );

  async function previewProfile(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setLoading(true);
    setError(null);
    setPreview(null);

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

  async function importHistory(
    sourceId: string,
    requestedSize: number,
    initialScanned: number,
    initialImported: number,
    estimatedTotal: number | null,
  ) {
    setImportingSourceId(sourceId);
    setError(null);

    let scannedInBatch = 0;
    let importedInBatch = 0;
    let totalScanned = initialScanned;
    let totalImported = initialImported;
    let completed = false;

    setBatchProgress({
      sourceId,
      targetSize: requestedSize,
      scannedInBatch,
      importedInBatch,
      totalScanned,
      totalImported,
      estimatedTotal,
      completed,
    });

    try {
      const pages = Math.ceil(requestedSize / 1_000);
      for (let page = 0; page < pages; page += 1) {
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

        setBatchProgress({
          sourceId,
          targetSize: requestedSize,
          scannedInBatch,
          importedInBatch,
          totalScanned,
          totalImported,
          estimatedTotal,
          completed,
        });

        if (!json.data.hasMore) break;
      }
      await loadSources();
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Não foi possível importar o histórico.");
    } finally {
      setImportingSourceId(null);
    }
  }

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

      await importHistory(json.data.id, batchSize, 0, 0, preview.totalListens);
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
                    A única fonte do Odyssey: pública, sem senha e sem custo para você.
                  </p>
                </div>
              </div>
              <span className="w-fit rounded-full border border-emerald-500/30 bg-emerald-500/10 px-2.5 py-1 text-[0.65rem] font-medium uppercase tracking-wider text-emerald-400">
                Gratuito
              </span>
            </div>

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

            {error && <p role="alert" className="mt-4 text-sm text-red-400">{error}</p>}

            {preview && (
              <div className="mt-6 rounded-2xl border border-emerald-500/20 bg-emerald-500/5 p-5">
                <p className="flex items-center gap-2 text-sm font-semibold text-emerald-300">
                  <CheckCircle2 size={16} /> Perfil encontrado: {preview.username}
                </p>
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
                  Conectar e importar {formatNumber(batchSize)} escutas
                </button>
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
                  Escolha o tamanho do próximo bloco. Os dados já importados nunca são repetidos.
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
                const complete = progress?.completed ?? source.historyImportComplete;
                const percent = total && total > 0 ? Math.min(100, Math.round((scanned / total) * 100)) : null;
                const remaining = total && total > scanned ? total - scanned : 0;
                const remainingBatches = remaining > 0 ? Math.ceil(remaining / batchSize) : 0;

                return (
                  <article key={source.id} className="glass-card overflow-hidden">
                    <div className="p-5 sm:p-6">
                      <div className="flex flex-col justify-between gap-5 lg:flex-row lg:items-start">
                        <div className="min-w-0 flex-1">
                          <div className="flex flex-wrap items-center gap-2">
                            <p className="font-body text-lg font-semibold text-[var(--text-primary)]">@{source.username}</p>
                            <span className={`rounded-full px-2 py-1 text-[0.65rem] font-medium uppercase tracking-wider ${complete ? "bg-emerald-500/10 text-emerald-300" : "bg-violet-500/10 text-violet-300"}`}>
                              {complete ? "Histórico completo" : "Importação em andamento"}
                            </span>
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
                              <div className="progress-bar h-2 flex-1"><div className="progress-bar__fill" style={{ width: `${percent}%` }} /></div>
                              <span className="font-stat text-xs text-[var(--text-secondary)]">{percent}%</span>
                            </div>
                          )}
                        </div>

                        {!complete && (
                          <div className="w-full rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-elevated)] p-4 lg:max-w-sm">
                            <p className="text-sm font-semibold">Próximo bloco</p>
                            <div className="mt-3 grid grid-cols-3 gap-2" role="group" aria-label="Tamanho do próximo lote">
                              {BATCH_OPTIONS.map((option) => (
                                <button
                                  key={option.value}
                                  type="button"
                                  disabled={importingSourceId !== null}
                                  onClick={() => setBatchSize(option.value)}
                                  className={`relative h-10 cursor-pointer rounded-lg border text-xs font-semibold transition disabled:cursor-not-allowed disabled:opacity-50 ${batchSize === option.value ? "border-[var(--border-accent)] bg-violet-500/15 text-violet-200" : "border-[var(--border-subtle)] text-[var(--text-secondary)] hover:border-[var(--border-default)]"}`}
                                >
                                  {option.label}
                                  {option.recommended && <span className="absolute -top-2 left-1/2 -translate-x-1/2 rounded-full bg-violet-600 px-1.5 py-0.5 text-[0.5rem] uppercase tracking-wide text-white">ideal</span>}
                                </button>
                              ))}
                            </div>
                            <button
                              type="button"
                              onClick={() => void importHistory(source.id, batchSize, source.historyScannedCount, source.historyImportedCount, source.totalListensEstimate)}
                              disabled={importingSourceId !== null}
                              className="mt-4 inline-flex h-11 w-full cursor-pointer items-center justify-center gap-2 rounded-xl bg-[var(--accent-primary)] px-4 text-sm font-semibold text-white transition hover:brightness-110 disabled:cursor-not-allowed disabled:opacity-60"
                            >
                              {importing ? <Loader2 className="animate-spin" size={16} /> : <ChevronRight size={16} />}
                              {importing && activeProgress
                                ? `Importando ${formatNumber(activeProgress.scannedInBatch)} de ${formatNumber(activeProgress.targetSize)}`
                                : `Importar ${formatNumber(batchSize)} escutas`}
                            </button>
                            <p className="mt-3 flex items-start gap-1.5 text-xs leading-relaxed text-[var(--text-tertiary)]">
                              <Clock3 className="mt-0.5 shrink-0" size={13} />
                              {remainingBatches > 0
                                ? `Cerca de ${remainingBatches} bloco${remainingBatches === 1 ? "" : "s"} de ${formatNumber(batchSize)} restante${remainingBatches === 1 ? "" : "s"}.`
                                : "O fim do histórico será identificado automaticamente."}
                            </p>
                          </div>
                        )}
                      </div>
                    </div>
                    {progress && !importing && (
                      <div className="border-t border-[var(--border-subtle)] bg-emerald-500/5 px-5 py-3 text-sm text-emerald-300 sm:px-6">
                        {complete
                          ? "Histórico concluído. Suas métricas já podem usar todas as escutas encontradas."
                          : `${formatNumber(progress.scannedInBatch)} escutas verificadas neste bloco. Continue quando quiser.`}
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
