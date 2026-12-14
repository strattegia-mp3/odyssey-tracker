"use client";

import Link from "next/link";
import { useDeferredValue, useEffect, useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import { useSession } from "next-auth/react";
import {
  Album,
  ArrowLeft,
  CalendarDays,
  ChevronLeft,
  ChevronRight,
  Clock3,
  Database,
  Disc3,
  Filter,
  Loader2,
  Music2,
  Search,
  Sparkles,
  Tag,
  X,
} from "lucide-react";

import { Header } from "@/components/ThemeLanguageToggle";
import { useLibraryExplorer } from "@/hooks/useOdyssey";
import type { LibraryTrackScope, LibraryTrackSort } from "@/types";

const scopes: Array<{ value: LibraryTrackScope; label: string }> = [
  { value: "all", label: "Todas" },
  { value: "epic", label: "Épicas" },
  { value: "duration", label: "Com duração" },
  { value: "enriched", label: "Enriquecidas" },
  { value: "unmatched", label: "Aguardando dados" },
];

function relativeDate(iso: string) {
  const diff = Date.now() - new Date(iso).getTime();
  const days = Math.floor(diff / 86_400_000);
  if (days <= 0) return "hoje";
  if (days === 1) return "ontem";
  if (days < 30) return `${days} dias atrás`;
  return new Intl.DateTimeFormat("pt-BR", { month: "short", year: "numeric" }).format(new Date(iso)).replace(".", "");
}

export default function LibraryPage() {
  const router = useRouter();
  const { status } = useSession();
  const [query, setQuery] = useState("");
  const [scope, setScope] = useState<LibraryTrackScope>("all");
  const [sort, setSort] = useState<LibraryTrackSort>("plays");
  const [page, setPage] = useState(1);
  const deferredQuery = useDeferredValue(query);
  const { data, error, isLoading, isValidating } = useLibraryExplorer({ query: deferredQuery, scope, sort, page });

  useEffect(() => {
    if (status === "unauthenticated") router.replace("/login");
  }, [router, status]);

  const activeScope = useMemo(() => scopes.find((item) => item.value === scope), [scope]);
  const resetPage = (nextScope: LibraryTrackScope) => { setScope(nextScope); setPage(1); };

  if (status === "loading") return <main className="min-h-dvh bg-[var(--bg-base)]" />;

  return (
    <div className="min-h-dvh bg-[var(--bg-base)]">
      <Header
        syncState={{ isSyncing: false, lastSyncedAt: null, error: null }}
        onSync={() => router.push("/sources")}
        syncLabel="Atualizar escutas"
      />
      <main className="mx-auto w-full max-w-7xl px-4 py-8 sm:px-6 lg:py-12">
        <Link href="/dashboard" className="inline-flex cursor-pointer items-center gap-2 text-sm font-medium text-[var(--text-secondary)] transition hover:text-[var(--text-accent)]">
          <ArrowLeft size={16} /> Voltar ao painel
        </Link>

        <section className="mt-8 overflow-hidden rounded-3xl border border-[var(--border-default)] bg-[linear-gradient(120deg,rgba(124,58,237,0.17),transparent_48%,rgba(34,211,238,0.07))] p-6 sm:p-8">
          <div className="flex flex-col justify-between gap-6 lg:flex-row lg:items-end">
            <div className="max-w-2xl">
              <p className="flex items-center gap-2 text-xs font-semibold uppercase tracking-[0.14em] text-[var(--text-accent)]"><LibraryIcon /> Biblioteca completa</p>
              <h1 className="mt-3 font-display text-3xl font-bold text-[var(--text-primary)] sm:text-4xl">Explore cada detalhe da sua <span className="text-gradient-gold">odisseia musical.</span></h1>
              <p className="mt-3 text-sm leading-relaxed text-[var(--text-secondary)]">Uma visão pesquisável de todas as faixas únicas encontradas nas suas escutas importadas, inclusive registros ainda aguardando metadados.</p>
            </div>
            <div className="flex flex-wrap gap-3">
              <Insight label="Faixas" value={data?.facets.all ?? "—"} icon={<Music2 size={15} />} />
              <Insight label="Épicas" value={data?.facets.epic ?? "—"} icon={<Sparkles size={15} />} />
              <Insight label="Enriquecidas" value={data?.facets.enriched ?? "—"} icon={<Database size={15} />} />
            </div>
          </div>
          <div className="mt-6 grid gap-3 border-t border-white/5 pt-5 sm:grid-cols-3">
            <QualityInsight label="Confirmadas" value={data?.quality.verified} detail="identidade validada" tone="cyan" />
            <QualityInsight label="Em análise" value={(data?.quality.pending ?? 0) + (data?.quality.review ?? 0)} detail="não entram como dado confirmado" tone="violet" />
            <QualityInsight label="Sem match seguro" value={data?.quality.unmatched} detail="histórico preservado sem inventar dados" tone="neutral" />
          </div>
        </section>

        <section className="mt-7 rounded-2xl border border-[var(--border-default)] bg-[var(--bg-surface)] p-4 sm:p-5">
          <div className="flex flex-col gap-3 lg:flex-row">
            <label className="relative block flex-1">
              <span className="sr-only">Buscar faixa, artista, álbum ou tag</span>
              <Search size={17} className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 text-[var(--text-tertiary)]" />
              <input value={query} onChange={(event) => { setQuery(event.target.value); setPage(1); }} placeholder="Buscar faixa, artista, álbum ou tag" className="h-12 w-full rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-base)] pl-10 pr-10 text-sm outline-none transition focus:border-[var(--border-accent)] focus:ring-2 focus:ring-violet-500/15" />
              {query && <button type="button" onClick={() => { setQuery(""); setPage(1); }} aria-label="Limpar busca" className="absolute right-3 top-1/2 flex h-7 w-7 -translate-y-1/2 cursor-pointer items-center justify-center rounded-lg text-[var(--text-tertiary)] hover:bg-white/5 hover:text-[var(--text-primary)]"><X size={15} /></button>}
            </label>
            <label className="flex h-12 items-center gap-2 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-base)] px-3 text-xs text-[var(--text-secondary)]"><Filter size={15} /><span className="sr-only">Ordenar</span><select value={sort} onChange={(event) => { setSort(event.target.value as LibraryTrackSort); setPage(1); }} className="cursor-pointer bg-transparent pr-4 outline-none"><option value="plays">Mais ouvidas</option><option value="recent">Mais recentes</option><option value="duration">Maior duração</option><option value="title">A–Z</option></select></label>
          </div>
          <div className="mt-4 flex gap-2 overflow-x-auto pb-1">
            {scopes.map((item) => {
              const count = data?.facets[item.value];
              return <button key={item.value} type="button" onClick={() => resetPage(item.value)} className={`inline-flex shrink-0 cursor-pointer items-center gap-2 rounded-xl border px-3 py-2 text-xs font-medium transition ${scope === item.value ? "border-violet-400/50 bg-violet-500/15 text-violet-100" : "border-[var(--border-subtle)] text-[var(--text-secondary)] hover:border-[var(--border-accent)] hover:text-[var(--text-primary)]"}`}><span>{item.label}</span>{typeof count === "number" && <span className="font-stat text-[0.65rem] opacity-70">{count.toLocaleString("pt-BR")}</span>}</button>;
            })}
          </div>
        </section>

        <section className="mt-5">
          <div className="mb-4 flex flex-wrap items-center justify-between gap-2 px-1">
            <p className="text-sm text-[var(--text-secondary)]"><span className="font-semibold text-[var(--text-primary)]">{data?.total.toLocaleString("pt-BR") ?? "—"}</span> resultados em <span className="text-[var(--text-accent)]">{activeScope?.label.toLocaleLowerCase()}</span></p>
            <p className="flex items-center gap-1.5 text-xs text-[var(--text-tertiary)]">{isValidating && <Loader2 size={13} className="animate-spin" />}Dados agregados das escutas importadas</p>
          </div>

          {isLoading ? <LibrarySkeleton /> : error ? (
            <div className="rounded-2xl border border-red-500/25 bg-red-500/5 p-8 text-center text-sm text-red-200">Não foi possível carregar a biblioteca. <button type="button" onClick={() => router.refresh()} className="cursor-pointer font-semibold underline">Tentar novamente</button></div>
          ) : data?.items.length === 0 ? (
            <div className="rounded-2xl border border-dashed border-[var(--border-default)] p-12 text-center"><Disc3 className="mx-auto text-[var(--text-tertiary)]" size={28} /><p className="mt-3 font-semibold text-[var(--text-primary)]">Nenhuma faixa encontrada</p><p className="mt-1 text-sm text-[var(--text-secondary)]">Ajuste sua busca ou seus filtros para explorar outro recorte.</p></div>
          ) : (
            <div className="overflow-hidden rounded-2xl border border-[var(--border-default)] bg-[var(--bg-surface)]">
              <div className="hidden grid-cols-[minmax(18rem,1.4fr)_minmax(10rem,0.8fr)_auto_auto_auto] gap-5 border-b border-[var(--border-subtle)] px-5 py-3 text-[0.65rem] font-semibold uppercase tracking-[0.12em] text-[var(--text-tertiary)] md:grid"><span>Faixa</span><span>Álbum e metadados</span><span>Duração</span><span>Escutas</span><span className="sr-only">Detalhes</span></div>
              <div className="divide-y divide-[var(--border-subtle)]">{data?.items.map((track) => <LibraryRow key={track.key} track={track} />)}</div>
            </div>
          )}
        </section>

        {data && data.totalPages > 1 && <nav aria-label="Paginação da biblioteca" className="mt-6 flex items-center justify-between gap-4 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-4 py-3"><p className="text-xs text-[var(--text-secondary)]">Página <b className="text-[var(--text-primary)]">{data.page}</b> de {data.totalPages}</p><div className="flex gap-2"><button type="button" disabled={data.page === 1} onClick={() => setPage((value) => Math.max(1, value - 1))} className="inline-flex h-9 cursor-pointer items-center gap-1 rounded-lg border border-[var(--border-default)] px-3 text-xs font-semibold disabled:cursor-not-allowed disabled:opacity-40"><ChevronLeft size={14} /> Anterior</button><button type="button" disabled={data.page === data.totalPages} onClick={() => setPage((value) => Math.min(data.totalPages, value + 1))} className="inline-flex h-9 cursor-pointer items-center gap-1 rounded-lg border border-[var(--border-default)] px-3 text-xs font-semibold disabled:cursor-not-allowed disabled:opacity-40">Próxima <ChevronRight size={14} /></button></div></nav>}
      </main>
    </div>
  );
}

function LibraryIcon() { return <Album size={15} />; }

function Insight({ label, value, icon }: { label: string; value: number | string; icon: React.ReactNode }) {
  return <div className="min-w-28 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-base)]/60 px-3 py-2.5"><p className="flex items-center gap-1.5 text-[0.65rem] uppercase tracking-wide text-[var(--text-tertiary)]">{icon}{label}</p><p className="mt-1 font-stat text-lg font-bold text-[var(--text-primary)]">{typeof value === "number" ? value.toLocaleString("pt-BR") : value}</p></div>;
}

function QualityInsight({ label, value, detail, tone }: { label: string; value?: number; detail: string; tone: "cyan" | "violet" | "neutral" }) {
  const color = tone === "cyan" ? "text-cyan-200" : tone === "violet" ? "text-violet-200" : "text-[var(--text-secondary)]";
  return <div className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-base)]/45 px-3 py-3"><p className="text-[0.67rem] font-semibold uppercase tracking-[0.12em] text-[var(--text-tertiary)]">{label}</p><p className={`mt-1 font-stat text-xl font-bold ${color}`}>{value?.toLocaleString("pt-BR") ?? "—"}</p><p className="mt-0.5 text-[0.68rem] text-[var(--text-tertiary)]">{detail}</p></div>;
}

function LibraryRow({ track }: { track: import("@/types").LibraryTrack }) {
  const epic = (track.durationMs ?? 0) >= 8 * 60 * 1000;
  const params = new URLSearchParams();
  if (track.identity.musicMetadataId) params.set("metadataId", track.identity.musicMetadataId);
  else {
    params.set("track", track.identity.trackName);
    params.set("artist", track.identity.artistName);
    if (track.identity.releaseName) params.set("release", track.identity.releaseName);
    if (track.identity.recordingMbid) params.set("recordingMbid", track.identity.recordingMbid);
  }
  return <article className="grid gap-4 px-4 py-4 transition-colors hover:bg-white/[0.025] sm:px-5 md:grid-cols-[minmax(18rem,1.4fr)_minmax(10rem,0.8fr)_auto_auto_auto] md:items-center md:gap-5">
    <div className="flex min-w-0 gap-3">
      <div className="flex h-12 w-12 shrink-0 items-center justify-center overflow-hidden rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-elevated)]" style={track.metadata.coverArtUrl ? { backgroundImage: `linear-gradient(rgba(8,11,18,.25), rgba(8,11,18,.25)), url(${track.metadata.coverArtUrl})`, backgroundSize: "cover", backgroundPosition: "center" } : undefined}>{!track.metadata.coverArtUrl && <Music2 size={18} className="text-[var(--text-accent)]" />}</div>
      <div className="min-w-0"><p className="truncate font-semibold text-[var(--text-primary)]">{track.title}</p><p className="mt-0.5 truncate text-sm text-[var(--text-secondary)]">{track.artist}</p><div className="mt-2 flex flex-wrap gap-1.5">{epic && <Badge tone="gold">Épica</Badge>}{track.metadata.quality === "verified" ? <Badge tone="cyan">Dados confirmados</Badge> : track.metadata.quality === "review" ? <Badge tone="neutral">Em revisão</Badge> : track.metadata.status === "pending" ? <Badge tone="neutral">Aguardando dados</Badge> : <Badge tone="neutral">Sem match seguro</Badge>}</div></div>
    </div>
    <div className="min-w-0"><p className="truncate text-sm text-[var(--text-secondary)]">{track.album ?? "Lançamento não informado"}</p><div className="mt-1 flex flex-wrap gap-1.5">{track.metadata.releaseDate && <span className="inline-flex items-center gap-1 text-[0.68rem] text-[var(--text-tertiary)]"><CalendarDays size={11} />{track.metadata.releaseDate.slice(0, 4)}</span>}{track.metadata.tags.slice(0, 2).map((tag) => <span key={tag} className="inline-flex items-center gap-1 rounded-md bg-violet-500/10 px-1.5 py-0.5 text-[0.65rem] text-violet-200"><Tag size={10} />{tag}</span>)}</div></div>
    <div className="flex items-center gap-2 text-sm text-[var(--text-secondary)]"><Clock3 size={14} className="text-[var(--text-tertiary)]" /><span className={epic ? "font-semibold text-amber-200" : ""}>{track.durationFormatted}</span></div>
    <div className="text-left md:text-right"><p className="font-stat text-lg font-bold text-[var(--text-primary)]">{track.playCount.toLocaleString("pt-BR")}</p><p className="text-[0.68rem] text-[var(--text-tertiary)]">última: {relativeDate(track.lastPlayedAt)}</p></div>
    <Link href={`/library/track?${params.toString()}`} aria-label={`Ver detalhes de ${track.title}`} className="inline-flex h-9 w-fit cursor-pointer items-center gap-1.5 rounded-lg border border-[var(--border-subtle)] px-3 text-xs font-semibold text-[var(--text-secondary)] transition hover:border-violet-400/50 hover:bg-violet-500/10 hover:text-violet-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-violet-400"><span>Detalhes</span><ChevronRight size={14} /></Link>
  </article>;
}

function Badge({ tone, children }: { tone: "gold" | "cyan" | "neutral"; children: React.ReactNode }) {
  const styles = tone === "gold" ? "border-amber-400/25 bg-amber-400/10 text-amber-200" : tone === "cyan" ? "border-cyan-400/25 bg-cyan-400/10 text-cyan-100" : "border-[var(--border-subtle)] bg-[var(--bg-elevated)] text-[var(--text-tertiary)]";
  return <span className={`rounded-full border px-2 py-0.5 text-[0.62rem] font-semibold ${styles}`}>{children}</span>;
}

function LibrarySkeleton() { return <div className="overflow-hidden rounded-2xl border border-[var(--border-default)] bg-[var(--bg-surface)] p-4"><div className="space-y-3">{Array.from({ length: 8 }).map((_, index) => <div key={index} className="flex gap-3 rounded-xl p-2"><div className="skeleton h-12 w-12 rounded-xl" /><div className="flex-1 space-y-2"><div className="skeleton h-4 w-1/3 rounded" /><div className="skeleton h-3 w-1/4 rounded" /></div><div className="skeleton h-5 w-12 rounded" /></div>)}</div></div>; }
