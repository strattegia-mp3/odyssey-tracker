"use client";

import Link from "next/link";
import { useEffect } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { useSession } from "next-auth/react";
import {
  Album,
  ArrowLeft,
  BadgeCheck,
  CalendarDays,
  Clock3,
  Crown,
  Disc3,
  Hash,
  History,
  LibraryBig,
  Music2,
  ShieldCheck,
  Sparkles,
  Tag,
  Trophy,
} from "lucide-react";

import { Header } from "@/components/ThemeLanguageToggle";
import { useLibraryTrackDetail } from "@/hooks/useOdyssey";
import type { LibraryTrackDetail } from "@/types";

function formatDuration(durationMs: number | null) {
  if (!durationMs) return "—";
  const seconds = Math.round(durationMs / 1_000);
  const hours = Math.floor(seconds / 3_600);
  const minutes = Math.floor((seconds % 3_600) / 60);
  const secs = seconds % 60;
  return hours ? `${hours}h ${minutes}min` : `${minutes}:${String(secs).padStart(2, "0")}`;
}

function formatDate(value: string | null, options: Intl.DateTimeFormatOptions = { dateStyle: "medium" }) {
  if (!value) return "Ainda não disponível";
  return new Intl.DateTimeFormat("pt-BR", options).format(new Date(value));
}

function relativeDate(value: string | null) {
  if (!value) return "—";
  const hours = Math.max(0, Math.round((Date.now() - new Date(value).getTime()) / 3_600_000));
  if (hours < 1) return "agora";
  if (hours < 24) return `${hours} h atrás`;
  const days = Math.round(hours / 24);
  return days === 1 ? "ontem" : `${days} dias atrás`;
}

export function TrackDetailClient() {
  const router = useRouter();
  const search = useSearchParams();
  const { status } = useSession();
  const { data, error, isLoading } = useLibraryTrackDetail(search);

  useEffect(() => {
    if (status === "unauthenticated") router.replace("/login");
  }, [router, status]);

  if (status === "loading" || isLoading) return <TrackDetailSkeleton />;

  return <div className="min-h-dvh bg-[var(--bg-base)]">
    <Header syncState={{ isSyncing: false, lastSyncedAt: null, error: null }} onSync={() => router.push("/sources")} syncLabel="Atualizar escutas" />
    <main className="mx-auto w-full max-w-7xl px-4 py-7 sm:px-6 sm:py-10 lg:py-12">
      <Link href="/library" className="inline-flex cursor-pointer items-center gap-2 text-sm font-medium text-[var(--text-secondary)] transition hover:text-[var(--text-accent)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-violet-400"><ArrowLeft size={16} /> Voltar à biblioteca</Link>
      {error || !data ? <DetailError error={error?.message} /> : <TrackDetail detail={data} />}
    </main>
  </div>;
}

function TrackDetail({ detail }: { detail: LibraryTrackDetail }) {
  const { track, listening, library, epic } = detail;
  const maxActivity = Math.max(...listening.activity.map((entry) => entry.listens), 1);
  const epicShare = epic.knownDurationShare === null ? "Sem duração confirmada" : `${epic.knownDurationShare.toLocaleString("pt-BR", { maximumFractionDigits: 1 })}% das faixas com duração`;
  const titleInitial = track.title.slice(0, 1).toLocaleUpperCase("pt-BR");

  return <>
    <section className="relative mt-7 overflow-hidden rounded-3xl border border-[var(--border-default)] bg-[var(--bg-surface)] p-5 shadow-[0_24px_70px_rgba(0,0,0,.2)] sm:p-8">
      <div className="pointer-events-none absolute inset-0 opacity-80" style={track.metadata.coverArtUrl ? { backgroundImage: `linear-gradient(100deg,var(--bg-surface)_15%,var(--bg-surface)_56%,rgba(9,12,20,.91)),url(${track.metadata.coverArtUrl})`, backgroundPosition: "center", backgroundSize: "cover", filter: "blur(1px)" } : { backgroundImage: "radial-gradient(circle at 4% 15%,rgba(124,58,237,.26),transparent 38%), radial-gradient(circle at 84% 85%,rgba(34,211,238,.12),transparent 34%)" }} />
      <div className="relative grid gap-6 md:grid-cols-[minmax(9rem,12rem)_minmax(0,1fr)] md:items-end">
        <AlbumArtwork track={track} initial={titleInitial} large />
        <div className="min-w-0">
          <div className="flex flex-wrap items-center gap-2">
            {epic.isEpic && <Pill tone="gold"><Sparkles size={13} /> Faixa épica</Pill>}
            {track.metadata.quality === "verified" && <Pill tone="cyan"><BadgeCheck size={13} /> Dados confirmados</Pill>}
            {track.metadata.status === "pending" && <Pill tone="neutral">Metadados em análise</Pill>}
          </div>
          <p className="mt-4 text-xs font-semibold uppercase tracking-[0.15em] text-[var(--text-accent)]">Detalhe da faixa</p>
          <h1 className="mt-2 break-words font-display text-3xl font-bold leading-tight text-[var(--text-primary)] sm:text-5xl">{track.title}</h1>
          <p className="mt-2 truncate text-lg text-[var(--text-secondary)] sm:text-xl">{track.artist}</p>
          <div className="mt-5 flex flex-wrap gap-x-5 gap-y-2 text-sm text-[var(--text-secondary)]">
            <span className="inline-flex items-center gap-2"><Album size={15} className="text-[var(--text-accent)]" />{track.album ?? "Lançamento não informado"}</span>
            <span className="inline-flex items-center gap-2"><Clock3 size={15} className={epic.isEpic ? "text-amber-300" : "text-[var(--text-accent)]"} />{track.durationFormatted}</span>
            <span className="inline-flex items-center gap-2"><History size={15} className="text-[var(--text-accent)]" />última vez {relativeDate(track.lastPlayedAt)}</span>
          </div>
        </div>
      </div>
    </section>

    <section className="mt-5 grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
      <Metric icon={<History size={17} />} label="Escutas importadas" value={track.playCount.toLocaleString("pt-BR")} detail="registros desta faixa" />
      <Metric icon={<Clock3 size={17} />} label="Tempo confirmado" value={formatDuration(listening.totalListeningTimeMs)} detail="somente durações conhecidas" tone="cyan" />
      <Metric icon={<CalendarDays size={17} />} label="Primeira escuta" value={formatDate(listening.firstListenedAt, { month: "short", year: "numeric" })} detail={formatDate(listening.firstListenedAt)} tone="violet" />
      <Metric icon={<LibraryBig size={17} />} label="Na sua biblioteca" value={`#${library.rank}`} detail={`entre ${library.totalTracks.toLocaleString("pt-BR")} faixas`} tone="gold" />
    </section>

    <section className="mt-5 grid gap-5 xl:grid-cols-[minmax(0,1.35fr)_minmax(18rem,.65fr)]">
      <div className="space-y-5">
        <section className="rounded-2xl border border-[var(--border-default)] bg-[var(--bg-surface)] p-5 sm:p-6">
          <div className="flex flex-wrap items-start justify-between gap-4"><div><p className="flex items-center gap-2 font-display text-xl font-bold text-[var(--text-primary)]"><History size={19} className="text-[var(--text-accent)]" /> Ritmo de escuta</p><p className="mt-1 text-sm text-[var(--text-secondary)]">As últimas datas em que esta faixa apareceu na sua jornada.</p></div><span className="rounded-full border border-[var(--border-subtle)] bg-[var(--bg-elevated)] px-3 py-1 text-xs text-[var(--text-secondary)]">{track.playCount.toLocaleString("pt-BR")} no total</span></div>
          {listening.activity.length ? <div className="mt-6"><div className="flex h-36 items-end gap-1.5 rounded-xl border border-white/5 bg-[linear-gradient(180deg,rgba(124,58,237,.12),rgba(8,11,18,.18))] px-3 pb-3 pt-5 sm:h-44 sm:gap-2">
            {listening.activity.map((entry) => <div key={entry.date} className="group relative flex h-full min-w-0 flex-1 items-end"><div title={`${formatDate(entry.date)}: ${entry.listens} escutas`} style={{ height: `${Math.max(8, (entry.listens / maxActivity) * 100)}%` }} className="w-full rounded-t-sm bg-gradient-to-t from-violet-600 via-violet-400 to-cyan-300 transition-all duration-300 group-hover:brightness-125" /><span className="pointer-events-none absolute bottom-full left-1/2 z-10 mb-2 hidden -translate-x-1/2 whitespace-nowrap rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-elevated)] px-2 py-1 text-[0.65rem] text-[var(--text-primary)] shadow-lg group-hover:block">{entry.listens} escutas · {formatDate(entry.date, { day: "2-digit", month: "short" })}</span></div>)}
          </div><div className="mt-2 flex justify-between text-[0.68rem] text-[var(--text-tertiary)]"><span>{formatDate(listening.activity[0]?.date ?? null, { day: "2-digit", month: "short" })}</span><span>{formatDate(listening.activity.at(-1)?.date ?? null, { day: "2-digit", month: "short" })}</span></div>{listening.activityTruncated && <p className="mt-3 text-xs text-[var(--text-tertiary)]">A visualização considera as 5.000 escutas mais recentes desta faixa para permanecer rápida.</p>}</div> : <EmptyMini text="Ainda não há histórico de datas para esta faixa." />}
        </section>

        <section className="rounded-2xl border border-[var(--border-default)] bg-[var(--bg-surface)] p-5 sm:p-6"><div className="flex items-center justify-between gap-3"><div><p className="flex items-center gap-2 font-display text-xl font-bold text-[var(--text-primary)]"><Clock3 size={19} className="text-[var(--text-accent)]" /> Histórico recente</p><p className="mt-1 text-sm text-[var(--text-secondary)]">Cada registro preservado na sua importação.</p></div><span className="text-xs text-[var(--text-tertiary)]">mais recentes</span></div><div className="mt-5 grid gap-2 sm:grid-cols-2">{listening.recent.map((entry, index) => <div key={`${entry.listenedAt}-${index}`} className="flex items-center justify-between gap-3 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-elevated)]/45 px-3 py-2.5"><div className="min-w-0"><p className="truncate text-sm font-medium text-[var(--text-primary)]">{formatDate(entry.listenedAt, { dateStyle: "medium" })}</p><p className="mt-0.5 text-xs text-[var(--text-tertiary)]">{formatDate(entry.listenedAt, { hour: "2-digit", minute: "2-digit" })}</p></div><span className="shrink-0 font-stat text-sm text-[var(--text-accent)]">{formatDuration(entry.durationMs)}</span></div>)}</div></section>
      </div>

      <aside className="space-y-5">
        <section className="rounded-2xl border border-[var(--border-default)] bg-[var(--bg-surface)] p-5"><p className="flex items-center gap-2 font-display text-xl font-bold text-[var(--text-primary)]"><ShieldCheck size={19} className="text-cyan-300" /> Metadados</p><p className="mt-1 text-sm text-[var(--text-secondary)]">Dados públicos confirmados sem substituir o histórico original.</p><dl className="mt-5 divide-y divide-[var(--border-subtle)]"> <DetailItem icon={<Album size={15} />} label="Álbum" value={track.album ?? "Não informado"} /><DetailItem icon={<CalendarDays size={15} />} label="Lançamento" value={track.metadata.releaseDate ?? "Não informado"} /><DetailItem icon={<Clock3 size={15} />} label="Duração" value={track.durationFormatted} /><DetailItem icon={<Hash size={15} />} label="MusicBrainz" value={track.recordingMbid ? "Identificação vinculada" : "Ainda sem identificação"} /></dl>{track.metadata.tags.length > 0 && <div className="mt-5 border-t border-[var(--border-subtle)] pt-4"><p className="flex items-center gap-2 text-xs font-semibold uppercase tracking-[0.12em] text-[var(--text-tertiary)]"><Tag size={13} /> Tags MusicBrainz</p><div className="mt-3 flex flex-wrap gap-2">{track.metadata.tags.map((tag) => <span key={tag} className="rounded-full border border-violet-400/20 bg-violet-500/10 px-2.5 py-1 text-xs text-violet-100">{tag}</span>)}</div></div>}</section>

        <section className={`rounded-2xl border p-5 ${epic.isEpic ? "border-amber-400/25 bg-[linear-gradient(135deg,rgba(245,158,11,.11),rgba(124,58,237,.10))]" : "border-[var(--border-default)] bg-[var(--bg-surface)]"}`}><p className="flex items-center gap-2 font-display text-xl font-bold text-[var(--text-primary)]"><Crown size={19} className={epic.isEpic ? "text-amber-300" : "text-[var(--text-accent)]"} /> Contexto épico</p>{epic.isEpic ? <><p className="mt-3 text-sm leading-relaxed text-[var(--text-secondary)]">Com {track.durationFormatted}, esta faixa ultrapassa a marca de oito minutos e pertence ao núcleo épico da sua coleção.</p><div className="mt-5 grid grid-cols-2 gap-3"><MiniScore label="posição épica" value={epic.rank ? `#${epic.rank}` : "—"} /><MiniScore label="faixas épicas" value={epic.totalTracks.toLocaleString("pt-BR")} /></div></> : <><p className="mt-3 text-sm leading-relaxed text-[var(--text-secondary)]">A faixa ainda não cruza a marca de oito minutos usada pelo Odyssey para classificar uma escuta como épica.</p><div className="mt-4 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-elevated)]/55 p-3 text-sm text-[var(--text-secondary)]"><Sparkles size={15} className="mr-2 inline text-[var(--text-accent)]" />{epicShare} compõem a coleção épica disponível.</div></>}</section>

        <section className="rounded-2xl border border-[var(--border-default)] bg-[var(--bg-surface)] p-5"><p className="flex items-center gap-2 font-display text-xl font-bold text-[var(--text-primary)]"><Trophy size={19} className="text-[var(--text-accent)]" /> Lugar na odisseia</p><div className="mt-4 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-elevated)]/45 p-4"><p className="font-stat text-3xl font-bold text-[var(--text-primary)]">#{library.rank}</p><p className="mt-1 text-sm text-[var(--text-secondary)]">por número de escutas entre {library.totalTracks.toLocaleString("pt-BR")} faixas únicas.</p><p className="mt-4 text-xs text-[var(--text-tertiary)]">{library.totalListens.toLocaleString("pt-BR")} escutas compõem a biblioteca importada.</p></div></section>
      </aside>
    </section>
  </>;
}

function AlbumArtwork({ track, initial, large = false }: { track: LibraryTrackDetail["track"]; initial: string; large?: boolean }) {
  return <div className={`${large ? "h-36 w-36 sm:h-48 sm:w-48" : "h-12 w-12"} flex shrink-0 items-center justify-center overflow-hidden rounded-2xl border border-white/15 bg-[radial-gradient(circle_at_30%_20%,rgba(167,139,250,.78),rgba(45,34,96,.9)_55%,rgba(10,13,22,1))] text-4xl font-display font-bold text-white shadow-[0_18px_40px_rgba(0,0,0,.35)]`} style={track.metadata.coverArtUrl ? { backgroundImage: `linear-gradient(rgba(10,12,20,.15),rgba(10,12,20,.22)),url(${track.metadata.coverArtUrl})`, backgroundPosition: "center", backgroundSize: "cover" } : undefined}>{!track.metadata.coverArtUrl && (large ? initial : <Music2 size={18} />)}</div>;
}

function Metric({ icon, label, value, detail, tone = "violet" }: { icon: React.ReactNode; label: string; value: string; detail: string; tone?: "violet" | "cyan" | "gold" }) {
  const color = tone === "cyan" ? "text-cyan-200 bg-cyan-400/10" : tone === "gold" ? "text-amber-200 bg-amber-400/10" : "text-violet-200 bg-violet-500/10";
  return <div className="min-h-36 rounded-2xl border border-[var(--border-default)] bg-[var(--bg-surface)] p-4"><div className={`flex h-9 w-9 items-center justify-center rounded-xl ${color}`}>{icon}</div><p className="mt-4 text-[0.67rem] font-semibold uppercase tracking-[0.12em] text-[var(--text-tertiary)]">{label}</p><p className="mt-1 font-stat text-xl font-bold text-[var(--text-primary)]">{value}</p><p className="mt-1 text-xs text-[var(--text-secondary)]">{detail}</p></div>;
}

function Pill({ children, tone }: { children: React.ReactNode; tone: "gold" | "cyan" | "neutral" }) { const classes = tone === "gold" ? "border-amber-400/30 bg-amber-400/10 text-amber-100" : tone === "cyan" ? "border-cyan-400/30 bg-cyan-400/10 text-cyan-100" : "border-[var(--border-subtle)] bg-[var(--bg-elevated)] text-[var(--text-secondary)]"; return <span className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-xs font-semibold ${classes}`}>{children}</span>; }
function DetailItem({ icon, label, value }: { icon: React.ReactNode; label: string; value: string }) { return <div className="flex items-start gap-3 py-3"><span className="mt-0.5 text-[var(--text-accent)]">{icon}</span><div className="min-w-0"><dt className="text-xs text-[var(--text-tertiary)]">{label}</dt><dd className="mt-0.5 break-words text-sm font-medium text-[var(--text-primary)]">{value}</dd></div></div>; }
function MiniScore({ label, value }: { label: string; value: string }) { return <div className="rounded-xl border border-amber-300/15 bg-black/10 p-3"><p className="font-stat text-xl font-bold text-amber-100">{value}</p><p className="mt-1 text-[0.67rem] uppercase tracking-wide text-amber-100/65">{label}</p></div>; }
function EmptyMini({ text }: { text: string }) { return <div className="mt-5 rounded-xl border border-dashed border-[var(--border-subtle)] p-6 text-center text-sm text-[var(--text-secondary)]"><Disc3 className="mx-auto mb-2 text-[var(--text-tertiary)]" size={20} />{text}</div>; }
function DetailError({ error }: { error?: string }) { return <section className="mt-8 rounded-3xl border border-red-500/25 bg-red-500/5 p-8 text-center"><Music2 className="mx-auto text-red-300" size={30} /><h1 className="mt-4 font-display text-2xl font-bold text-[var(--text-primary)]">Não foi possível abrir esta faixa</h1><p className="mx-auto mt-2 max-w-md text-sm text-[var(--text-secondary)]">{error ?? "O endereço pode estar incompleto ou a faixa não pertence mais à sua biblioteca."}</p><Link href="/library" className="mt-6 inline-flex cursor-pointer items-center gap-2 rounded-xl bg-violet-600 px-4 py-2.5 text-sm font-semibold text-white transition hover:bg-violet-500"><ArrowLeft size={15} /> Voltar à biblioteca</Link></section>; }
function TrackDetailSkeleton() { return <main className="min-h-dvh bg-[var(--bg-base)] px-4 py-24"><div className="mx-auto max-w-7xl space-y-5"><div className="skeleton h-5 w-32 rounded" /><div className="skeleton h-80 rounded-3xl" /><div className="grid gap-3 sm:grid-cols-4">{Array.from({ length: 4 }).map((_, index) => <div key={index} className="skeleton h-36 rounded-2xl" />)}</div></div></main>; }
