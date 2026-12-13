"use client";

import Link from "next/link";
import { FormEvent, useCallback, useEffect, useState } from "react";
import { ArrowLeft, ArrowRight, CheckCircle2, ChevronRight, FileUp, Loader2, Radio, ShieldCheck, Waves } from "lucide-react";

type Preview = { username: string; totalListens: number; lastListenAt: string | null; topArtists: Array<{ name: string; listens: number }> };
type Source = { id: string; username: string; historyImportComplete: boolean; historyImportedCount: number; historyScannedCount: number; totalListensEstimate: number | null };
type HistoryResult = { imported: number; scanned: number; hasMore: boolean; completed?: boolean; totalImported?: number; totalScanned?: number; estimatedTotal?: number | null };
const PAGES_PER_RUN = 5;

export default function SourcesPage() {
  const [username, setUsername] = useState("");
  const [preview, setPreview] = useState<Preview | null>(null);
  const [sources, setSources] = useState<Source[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const [connecting, setConnecting] = useState(false);
  const [importingSourceId, setImportingSourceId] = useState<string | null>(null);
  const [importProgress, setImportProgress] = useState<HistoryResult | null>(null);

  const loadSources = useCallback(async () => {
    const response = await fetch("/api/sources/listenbrainz");
    if (!response.ok) return;
    const json = await response.json() as { ok: boolean; data?: Source[] };
    if (json.ok && json.data) setSources(json.data);
  }, []);
  useEffect(() => {
    let cancelled = false;
    void fetch("/api/sources/listenbrainz")
      .then((response) => response.ok ? response.json() as Promise<{ ok: boolean; data?: Source[] }> : null)
      .then((json) => {
        if (!cancelled && json?.ok && json.data) setSources(json.data);
      });
    return () => { cancelled = true; };
  }, []);

  async function previewProfile(event: FormEvent<HTMLFormElement>) {
    event.preventDefault(); setLoading(true); setError(null); setPreview(null);
    try {
      const response = await fetch("/api/listenbrainz/preview?username=" + encodeURIComponent(username.trim()));
      const json = await response.json() as { ok: boolean; data?: Preview; error?: string };
      if (!json.ok || !json.data) throw new Error(json.error ?? "Não foi possível encontrar esse perfil.");
      setPreview(json.data);
    } catch (cause) { setError(cause instanceof Error ? cause.message : "Não foi possível encontrar esse perfil."); }
    finally { setLoading(false); }
  }

  async function importHistory(sourceId: string) {
    setImportingSourceId(sourceId); setError(null);
    try {
      for (let page = 0; page < PAGES_PER_RUN; page += 1) {
        const response = await fetch("/api/sources/listenbrainz/import", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ sourceId, mode: "history" }) });
        const json = await response.json() as { ok: boolean; data?: HistoryResult; error?: string };
        if (!json.ok || !json.data) throw new Error(json.error ?? "Não foi possível importar o histórico.");
        setImportProgress(json.data);
        if (!json.data.hasMore) break;
      }
      await loadSources();
    } catch (cause) { setError(cause instanceof Error ? cause.message : "Não foi possível importar o histórico."); }
    finally { setImportingSourceId(null); }
  }

  async function connectSource() {
    if (!preview) return;
    setConnecting(true); setError(null);
    try {
      const response = await fetch("/api/sources/listenbrainz", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ username: preview.username }) });
      const json = await response.json() as { ok: boolean; data?: { id: string }; error?: string };
      if (!json.ok || !json.data) throw new Error(json.error ?? "Não foi possível salvar a fonte.");
      await importHistory(json.data.id);
    } catch (cause) { setError(cause instanceof Error ? cause.message : "Não foi possível salvar a fonte."); }
    finally { setConnecting(false); }
  }

  return <main className="min-h-dvh bg-[var(--bg-base)] px-5 py-8 sm:px-8"><div className="mx-auto max-w-4xl">
    <Link href="/dashboard" className="inline-flex cursor-pointer items-center gap-2 text-sm text-[var(--text-secondary)] hover:text-[var(--text-primary)]"><ArrowLeft size={16} /> Voltar ao dashboard</Link>
    <div className="mt-14 max-w-2xl"><p className="text-sm text-[var(--text-accent)]">Sua biblioteca</p><h1 className="mt-3 text-4xl font-bold sm:text-5xl">Onde está sua história musical?</h1><p className="mt-4 text-lg text-[var(--text-secondary)]">Conecte um perfil público. A importação acontece em lotes de até 5.000 escutas e pode ser retomada quando quiser.</p></div>
    <section className="mt-10 grid gap-4 md:grid-cols-3" aria-label="Fontes de histórico musical">
      <article className="glass-card border-[var(--border-accent)] p-6 md:col-span-2"><div className="flex items-start justify-between"><span className="flex h-11 w-11 items-center justify-center rounded-xl bg-violet-500/10 text-[var(--text-accent)]"><Waves size={20} /></span><span className="rounded-full border border-emerald-500/30 bg-emerald-500/10 px-2 py-1 text-[0.65rem] font-medium uppercase tracking-wider text-emerald-400">Recomendado</span></div><h2 className="mt-6 font-body text-lg font-semibold">ListenBrainz</h2><p className="mt-2 max-w-xl text-sm leading-relaxed text-[var(--text-secondary)]">Consulte seu perfil primeiro. Nenhum token é pedido e nada é salvo até você confirmar a conexão.</p>
        <form onSubmit={previewProfile} className="mt-5 flex flex-col gap-3 sm:flex-row"><label className="sr-only" htmlFor="listenbrainz-username">Seu username no ListenBrainz</label><input id="listenbrainz-username" value={username} onChange={(event) => setUsername(event.target.value)} placeholder="seu-username" required className="h-11 flex-1 rounded-xl border border-[var(--border-default)] bg-[var(--bg-elevated)] px-4 text-sm outline-none transition focus:border-[var(--border-accent)]" /><button disabled={loading} className="inline-flex h-11 cursor-pointer items-center justify-center gap-2 rounded-xl bg-[var(--accent-primary)] px-4 text-sm font-semibold text-white disabled:cursor-not-allowed disabled:opacity-60">{loading ? <Loader2 className="animate-spin" size={16} /> : <>Ver prévia <ArrowRight size={16} /></>}</button></form>
        {error && <p role="alert" className="mt-3 text-sm text-red-400">{error}</p>}
        {preview && <div className="mt-5 rounded-xl border border-emerald-500/20 bg-emerald-500/5 p-4"><p className="flex items-center gap-2 text-sm font-semibold text-emerald-300"><CheckCircle2 size={16} /> Perfil encontrado: {preview.username}</p><div className="mt-4 grid gap-3 sm:grid-cols-3"><p className="text-sm text-[var(--text-secondary)]"><strong className="block text-xl text-[var(--text-primary)]">{preview.totalListens.toLocaleString("pt-BR")}</strong>escutas catalogadas</p><p className="text-sm text-[var(--text-secondary)]"><strong className="block text-xl text-[var(--text-primary)]">{preview.topArtists.length}</strong>artistas na prévia</p><p className="text-sm text-[var(--text-secondary)]"><strong className="block text-sm text-[var(--text-primary)]">{preview.lastListenAt ? new Intl.DateTimeFormat("pt-BR", { dateStyle: "medium" }).format(new Date(preview.lastListenAt)) : "—"}</strong>último dado disponível</p></div>{preview.topArtists.length > 0 && <p className="mt-4 text-sm text-[var(--text-secondary)]">Mais ouvidos: {preview.topArtists.map((artist) => artist.name).join(", ")}.</p>}<button onClick={connectSource} disabled={connecting || importingSourceId !== null} className="mt-5 inline-flex h-10 cursor-pointer items-center gap-2 rounded-xl border border-emerald-500/30 px-4 text-sm font-semibold text-emerald-300 disabled:cursor-not-allowed disabled:opacity-60">{connecting || importingSourceId ? <Loader2 className="animate-spin" size={15} /> : <CheckCircle2 size={15} />}Salvar e importar o histórico</button></div>}
      </article>
      <div className="grid gap-4"><article className="glass-card p-5"><Radio size={19} className="text-[var(--text-accent)]" /><h2 className="mt-3 font-body font-semibold">Last.fm</h2><p className="mt-1 text-sm text-[var(--text-secondary)]">Use sua integração atual.</p><Link href="/login" className="mt-4 inline-flex cursor-pointer items-center gap-1 text-sm font-semibold text-[var(--text-accent)]">Entrar <ArrowRight size={15} /></Link></article><article className="glass-card p-5 opacity-75"><FileUp size={19} className="text-[var(--text-tertiary)]" /><h2 className="mt-3 font-body font-semibold">Importar arquivo</h2><p className="mt-1 text-sm text-[var(--text-secondary)]">CSV e exportações, em breve.</p></article></div>
    </section>
    {sources.length > 0 && <section className="mt-8 space-y-3" aria-label="Fontes conectadas"><h2 className="font-display text-xl font-bold">Importações em andamento</h2>{sources.map((source) => { const total = source.totalListensEstimate ?? 0; const percent = total > 0 ? Math.min(100, Math.round((source.historyScannedCount / total) * 100)) : null; const importing = importingSourceId === source.id; return <article key={source.id} className="glass-card p-5"><div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-center"><div><p className="font-semibold text-[var(--text-primary)]">{source.username}</p><p className="mt-1 text-sm text-[var(--text-secondary)]">{source.historyImportComplete ? source.historyScannedCount.toLocaleString("pt-BR") + " escutas verificadas · histórico completo" : source.historyScannedCount.toLocaleString("pt-BR") + (total ? " de aproximadamente " + total.toLocaleString("pt-BR") : "") + " escutas verificadas"}</p>{percent !== null && <div className="mt-3 flex items-center gap-2"><div className="progress-bar h-1.5 flex-1 max-w-sm"><div className="progress-bar__fill" style={{ width: String(percent) + "%" }} /></div><span className="font-stat text-xs text-[var(--text-tertiary)]">{percent}%</span></div>}</div><button onClick={() => void importHistory(source.id)} disabled={importing || source.historyImportComplete} className="inline-flex h-10 cursor-pointer items-center justify-center gap-2 rounded-xl border border-[var(--border-accent)] px-4 text-sm font-semibold text-[var(--text-accent)] disabled:cursor-not-allowed disabled:opacity-60">{importing ? <Loader2 className="animate-spin" size={15} /> : null}{source.historyImportComplete ? "Histórico importado" : "Importar próximo lote"}{!importing && !source.historyImportComplete && <ChevronRight size={15} />}</button></div></article>; })}</section>}
    {importProgress && <div className="mt-5 flex flex-wrap items-center gap-3" role="status"><p className="text-sm text-emerald-300">{(importProgress.totalScanned ?? 0).toLocaleString("pt-BR")} escutas verificadas nesta importação. {importProgress.completed ? "Histórico concluído." : "Você pode continuar no próximo lote."}</p><Link href="/dashboard" className="inline-flex h-9 cursor-pointer items-center gap-1.5 rounded-lg border border-emerald-500/30 px-3 text-xs font-semibold text-emerald-300 transition-colors hover:bg-emerald-500/10">Ver meus dados <ArrowRight size={14} /></Link></div>}
    <aside className="mt-8 flex gap-3 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-glass)] p-4 text-sm text-[var(--text-secondary)]"><ShieldCheck className="mt-0.5 shrink-0 text-emerald-400" size={18} />O ponto de importação é salvo após cada página. Você pode sair e voltar sem perder o progresso.</aside>
  </div></main>;
}
