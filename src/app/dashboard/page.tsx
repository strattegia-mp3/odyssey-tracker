"use client";

// =============================================================================
// ODYSSEY TRACKER — DASHBOARD PAGE v2
// • Authenticated (redirects to /login if no session)
// • Real data via SWR from /api/dashboard
// • Now playing polls /api/spotify/now-playing every 15s
// • Sync button triggers /api/sync
// =============================================================================

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import { useSession } from "next-auth/react";
import { motion, AnimatePresence, type Variants } from "framer-motion";
import {
  Clock,
  Disc3,
  Zap,
  Trophy,
  Timer,
  CheckCircle2,
  TrendingUp,
  Music,
  PlayCircle,
  Pause,
  ChevronRight,
  Flame,
  Star,
  Database,
  Search,
  LibraryBig,
  Album,
  CalendarDays,
  Sparkles,
  Loader2,
} from "lucide-react";

import { Header } from "@/components/ThemeLanguageToggle";
import { SyncProgressBanner } from "@/components/dashboard/SyncProgressBanner";
import { useLanguage } from "@/contexts/LanguageContext";
import { useDashboard, useNowPlaying, useSync } from "@/hooks/useOdyssey";
import type {
  OdysseyStats,
  Track,
  Artist,
  TimelineDataPoint,
  TimelineFilter,
  LibraryInsights,
} from "@/types";

// ---------------------------------------------------------------------------
// Helpers
// ---------------------------------------------------------------------------

function msToHours(ms: number): string {
  return (ms / 3_600_000).toFixed(0);
}
function msToMinutes(ms: number): string {
  return (ms / 60_000).toFixed(0);
}
function formatRelative(iso: string): string {
  const diff = Date.now() - new Date(iso).getTime();
  const m = Math.floor(diff / 60000);
  if (m <= 0) return "agora";
  if (m < 60) return `${m} min atrás`;
  const h = Math.floor(m / 60);
  if (h < 24) return `${h} h atrás`;
  return `${Math.floor(h / 24)} d atrás`;
}
// ---------------------------------------------------------------------------
// Animation variants
// ---------------------------------------------------------------------------

const fadeUp: Variants = {
  hidden: { opacity: 0, y: 22 },
  visible: (i = 0) => ({
    opacity: 1,
    y: 0,
    transition: { delay: i * 0.06, duration: 0.5, ease: [0.16, 1, 0.3, 1] },
  }),
};

const stagger: Variants = {
  hidden: {},
  visible: { transition: { staggerChildren: 0.065, delayChildren: 0.05 } },
};

// ---------------------------------------------------------------------------
// StatCard
// ---------------------------------------------------------------------------

interface StatCardProps {
  icon: React.ReactNode;
  label: string;
  value: string;
  unit?: string;
  detail?: string;
  valueKind?: "number" | "artist";
  accent?: "purple" | "gold" | "neon";
  index?: number;
}

function StatCard({
  icon,
  label,
  value,
  unit,
  detail,
  valueKind = "number",
  accent = "purple",
  index = 0,
}: StatCardProps) {
  const glow = {
    purple: "hover:shadow-[var(--shadow-glow-purple)]",
    gold: "hover:shadow-[var(--shadow-glow-gold)]",
    neon: "hover:shadow-[var(--shadow-glow-neon)]",
  };
  const iconStyle = {
    purple: "from-violet-700/30 to-violet-900/10 text-violet-400",
    gold: "from-amber-600/20 to-amber-900/5 text-amber-400",
    neon: "from-sky-600/20 to-sky-900/5 text-sky-400",
  };
  return (
    <motion.div
      variants={fadeUp}
      custom={index}
      className={`glass-card min-h-[184px] overflow-hidden p-5 flex flex-col gap-3 cursor-default ${glow[accent]}`}
    >
      <div
        className={`w-9 h-9 rounded-xl flex items-center justify-center bg-gradient-to-br ${iconStyle[accent]} border border-white/5`}
      >
        {icon}
      </div>
      <p className="text-xs text-[var(--text-secondary)] tracking-wider uppercase font-medium leading-none">
        {label}
      </p>
      <div className="mt-auto">
        <div className={valueKind === "artist" ? "" : "flex items-baseline gap-1.5"}>
          <span
            title={valueKind === "artist" ? value : undefined}
            className={valueKind === "artist"
              ? "block max-w-full break-words font-display text-xl font-bold leading-[1.04] text-[var(--text-primary)] sm:text-2xl"
              : "font-stat text-3xl font-bold text-[var(--text-primary)] leading-none tabular-nums"}
          >
            {value}
          </span>
          {unit && (
            <span className="text-xs text-[var(--text-secondary)] font-medium">
              {unit}
            </span>
          )}
        </div>
        {detail && <p className="mt-2 text-xs text-[var(--text-secondary)]">{detail}</p>}
      </div>
    </motion.div>
  );
}

// Skeleton variant of StatCard
function StatCardSkeleton() {
  return (
    <div className="glass-card p-5 flex flex-col gap-3">
      <div className="skeleton w-9 h-9 rounded-xl" />
      <div className="skeleton h-3 w-24 rounded" />
      <div className="skeleton h-8 w-16 rounded" />
    </div>
  );
}

function EpicityPanel({ insights }: { insights: LibraryInsights }) {
  const formatPercent = (ratio: number) => `${(ratio * 100).toLocaleString("pt-BR", { maximumFractionDigits: ratio > 0 && ratio < 0.01 ? 1 : 0 })}%`;
  const durationCoverage = formatPercent(insights.knownDurationRate);
  const epicRate = formatPercent(insights.epicShareOfKnownDuration);

  return (
    <motion.section
      variants={fadeUp}
      initial="hidden"
      animate="visible"
      className="glass-card overflow-hidden border-[var(--border-accent)]"
    >
      <div className="grid gap-6 p-5 sm:p-6 lg:grid-cols-[1.15fr_1fr] lg:items-center">
        <div>
          <div className="flex items-center gap-2 text-[var(--text-accent)]">
            <Sparkles size={17} />
            <p className="text-xs font-semibold uppercase tracking-[0.16em]">Perfil épico</p>
          </div>
          <h2 className="mt-3 font-display text-2xl font-bold text-[var(--text-primary)]">
            {insights.epicUniqueTracks > 0
              ? `${insights.epicUniqueTracks.toLocaleString("pt-BR")} faixas atravessam a marca de 8 minutos.`
              : "Sua biblioteca está sendo mapeada para encontrar faixas épicas."}
          </h2>
          <p className="mt-2 max-w-xl text-sm leading-relaxed text-[var(--text-secondary)]">
            {insights.knownDurationRate > 0
              ? `${insights.epicListenCount.toLocaleString("pt-BR")} escutas épicas representam ${epicRate} das escutas com duração conhecida.`
              : "O ListenBrainz ainda não forneceu duração para suas escutas importadas. A classificação aparecerá assim que esses dados existirem."}
          </p>
          {insights.longestEpic && (
            <div className="mt-4 inline-flex max-w-full items-center gap-2 rounded-xl border border-amber-400/20 bg-amber-400/5 px-3 py-2 text-sm">
              <Trophy size={15} className="shrink-0 text-amber-400" />
              <span className="min-w-0 truncate text-[var(--text-secondary)]">Mais longa: <strong className="text-[var(--text-primary)]">{insights.longestEpic.title}</strong> · {insights.longestEpic.durationFormatted}</span>
            </div>
          )}
          {insights.firstListenAt && insights.latestListenAt && (
            <p className="mt-3 text-xs text-[var(--text-tertiary)]">
              Período importado: {new Intl.DateTimeFormat("pt-BR", { month: "short", year: "numeric" }).format(new Date(insights.firstListenAt))} até {new Intl.DateTimeFormat("pt-BR", { month: "short", year: "numeric" }).format(new Date(insights.latestListenAt))}.
            </p>
          )}
        </div>
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-4 lg:grid-cols-2">
          <MetricMini icon={<LibraryBig size={15} />} label="Faixas únicas" value={insights.uniqueTracks.toLocaleString("pt-BR")} />
          <MetricMini icon={<Album size={15} />} label="Álbuns" value={insights.uniqueAlbums.toLocaleString("pt-BR")} />
          <MetricMini icon={<CalendarDays size={15} />} label="Dias ativos" value={insights.activeDays.toLocaleString("pt-BR")} />
          <MetricMini icon={<CheckCircle2 size={15} />} label="Cobertura de duração" value={`${durationCoverage}%`} />
        </div>
      </div>
      <div className="border-t border-[var(--border-subtle)] bg-violet-500/5 px-5 py-3 text-xs text-[var(--text-secondary)] sm:px-6">
        Uma faixa é considerada épica a partir de 8 minutos. Métricas épicas usam somente registros que receberam duração na fonte.
      </div>
    </motion.section>
  );
}

function LibrarySnapshot({ insights }: { insights: LibraryInsights }) {
  const formatDate = (date: string) => new Intl.DateTimeFormat("pt-BR", { day: "2-digit", month: "short", year: "numeric" }).format(new Date(`${date}T12:00:00Z`));
  const mbidCoverage = `${(insights.mbidCoverageRate * 100).toLocaleString("pt-BR", { maximumFractionDigits: insights.mbidCoverageRate > 0 && insights.mbidCoverageRate < 0.01 ? 1 : 0 })}%`;
  const facts = [
    { label: "Repetição média", value: `${insights.averagePlaysPerTrack.toLocaleString("pt-BR", { maximumFractionDigits: 1 })}×`, detail: "escutas por faixa" },
    { label: "Maior sequência", value: `${insights.longestStreakDays} dias`, detail: "dias consecutivos ativos" },
    { label: "Dia mais intenso", value: insights.mostActiveDay ? formatDate(insights.mostActiveDay.date) : "—", detail: insights.mostActiveDay ? `${insights.mostActiveDay.listens.toLocaleString("pt-BR")} escutas` : "sem dados" },
    { label: "Horário recorrente", value: insights.mostActiveHour ? `${String(insights.mostActiveHour.hour).padStart(2, "0")}:00` : "—", detail: insights.mostActiveHour ? `${insights.mostActiveHour.listens.toLocaleString("pt-BR")} escutas · UTC` : "sem dados" },
    { label: "IDs MusicBrainz", value: mbidCoverage, detail: "registros com identificação" },
  ];

  return (
    <section className="glass-card p-5 sm:p-6">
      <div className="flex flex-col justify-between gap-3 sm:flex-row sm:items-end">
        <div>
          <div className="flex items-center gap-2 text-[var(--text-accent)]"><Database size={17} /><p className="text-xs font-semibold uppercase tracking-[0.16em]">Mapa dos dados importados</p></div>
          <h2 className="mt-2 font-display text-xl font-bold">Detalhes que a sua biblioteca já revela</h2>
        </div>
        {insights.topAlbum && <p className="max-w-sm text-xs leading-relaxed text-[var(--text-secondary)]">Álbum mais ouvido: <strong className="text-[var(--text-primary)]">{insights.topAlbum.name}</strong> · {insights.topAlbum.artist} · {insights.topAlbum.listens.toLocaleString("pt-BR")} escutas</p>}
      </div>
      <div className="mt-5 grid gap-3 sm:grid-cols-2 lg:grid-cols-5">
        {facts.map((fact) => <div key={fact.label} className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-elevated)] p-4"><p className="text-[0.65rem] font-medium uppercase tracking-wide text-[var(--text-tertiary)]">{fact.label}</p><p className="mt-2 font-stat text-lg font-bold text-[var(--text-primary)]">{fact.value}</p><p className="mt-1 text-xs text-[var(--text-secondary)]">{fact.detail}</p></div>)}
      </div>
    </section>
  );
}

function ListenBrainzProgressCard({ insights }: { insights: LibraryInsights }) {
  const percent = insights.listenBrainzProcessedRate === null ? null : Math.round(insights.listenBrainzProcessedRate * 100);
  const total = insights.totalListenEstimate;

  return (
    <section className="glass-card overflow-hidden border-[var(--border-accent)]">
      <div className="flex flex-col gap-5 p-5 sm:p-6 md:flex-row md:items-center md:justify-between">
        <div className="flex min-w-0 items-center gap-4">
          <div className="relative flex h-16 w-16 shrink-0 items-center justify-center rounded-full border-4 border-violet-500/15 bg-violet-500/10">
            <span className="font-stat text-lg font-bold text-violet-200">{percent === null ? "—" : `${percent}%`}</span>
          </div>
          <div>
            <div className="flex flex-wrap items-center gap-2"><p className="font-display text-lg font-bold">Processamento do ListenBrainz</p><span className={`rounded-full px-2 py-1 text-[0.6rem] font-semibold uppercase tracking-wide ${insights.historyImportComplete ? "bg-emerald-500/10 text-emerald-300" : "bg-violet-500/10 text-violet-200"}`}>{insights.historyImportComplete ? "Completo" : "Em andamento"}</span></div>
            <p className="mt-1 text-sm text-[var(--text-secondary)]">
              {total
                ? `${insights.processedListens.toLocaleString("pt-BR")} de aproximadamente ${total.toLocaleString("pt-BR")} escutas verificadas.`
                : `${insights.processedListens.toLocaleString("pt-BR")} escutas verificadas; o total do perfil ainda não está disponível.`}
            </p>
          </div>
        </div>
        <div className="w-full md:max-w-sm">
          <div className="flex justify-between text-xs text-[var(--text-secondary)]"><span>{insights.historyImportComplete ? "Histórico disponível no Odyssey" : "Importação retomável"}</span><span>{percent === null ? "Sem estimativa" : `${percent}%`}</span></div>
          <div className="mt-2 h-2 overflow-hidden rounded-full bg-[var(--bg-elevated)]"><div className="h-full rounded-full bg-gradient-to-r from-violet-500 via-fuchsia-400 to-cyan-300 transition-[width] duration-700" style={{ width: `${percent ?? 0}%` }} /></div>
          {!insights.historyImportComplete && <Link href="/sources" className="mt-3 inline-flex cursor-pointer items-center gap-1.5 text-xs font-semibold text-[var(--text-accent)] transition hover:text-violet-300">Continuar importação <ChevronRight size={13} /></Link>}
        </div>
      </div>
      <div className="border-t border-[var(--border-subtle)] bg-violet-500/5 px-5 py-3 text-xs text-[var(--text-secondary)] sm:px-6">O progresso é calculado pelas escutas verificadas no histórico público, não apenas pelas faixas que possuem duração.</div>
    </section>
  );
}

function MusicMetadataProgressCard({ insights, onUpdated }: { insights: LibraryInsights; onUpdated: () => Promise<unknown> }) {
  const [running, setRunning] = useState(false);
  const [stopRequested, setStopRequested] = useState(false);
  const [message, setMessage] = useState<string | null>(null);
  const stopRef = useRef(false);
  const enrichedPercent = Math.round(insights.metadataResolvedRate * 100);

  const enrichAutomatically = useCallback(async () => {
    if (running) return;
    setRunning(true);
    setStopRequested(false);
    stopRef.current = false;
    setMessage("Preparando os metadados mais relevantes…");
    let remaining = insights.metadataPendingTracks;
    try {
      while (remaining > 0 && !stopRef.current) {
        const response = await fetch("/api/sources/listenbrainz/enrich", { method: "POST" });
        const json = (await response.json()) as { ok: boolean; error?: string; data?: { attempted: number; resolved: number; remaining: number } };
        if (!json.ok || !json.data) throw new Error(json.error ?? "Não foi possível consultar o MusicBrainz.");
        remaining = json.data.remaining;
        setMessage(json.data.attempted === 0 ? "Não há novas faixas aguardando enriquecimento." : `${json.data.resolved} faixas confirmadas neste lote. ${remaining.toLocaleString("pt-BR")} ainda aguardam.`);
        await onUpdated();
        if (json.data.attempted === 0 || remaining === 0) break;
        await new Promise((resolve) => window.setTimeout(resolve, 350));
      }
    } catch (error) {
      setMessage(error instanceof Error ? error.message : "O enriquecimento foi pausado. Você pode continuar depois.");
    } finally {
      setRunning(false);
      setStopRequested(false);
      stopRef.current = false;
    }
  }, [insights.metadataPendingTracks, onUpdated, running]);

  return (
    <section className="glass-card overflow-hidden border-[var(--border-subtle)]">
      <div className="flex flex-col gap-5 p-5 sm:p-6 md:flex-row md:items-center md:justify-between">
        <div className="flex min-w-0 items-center gap-4">
          <div className="flex h-14 w-14 shrink-0 items-center justify-center rounded-2xl border border-cyan-400/20 bg-cyan-400/5 text-cyan-300"><Database size={21} /></div>
          <div>
            <div className="flex flex-wrap items-center gap-2"><p className="font-display text-lg font-bold">Metadados da sua coleção</p><span className="rounded-full bg-cyan-400/10 px-2 py-1 text-[0.6rem] font-semibold uppercase tracking-wide text-cyan-200">MusicBrainz</span></div>
            <p className="mt-1 max-w-2xl text-sm leading-relaxed text-[var(--text-secondary)]">{insights.metadataResolvedTracks.toLocaleString("pt-BR")} faixas únicas verificadas com duração, lançamento, créditos e capa quando disponíveis. Os dados são públicos e armazenados uma única vez.</p>
          </div>
        </div>
        <div className="w-full md:max-w-sm">
          <div className="flex justify-between text-xs text-[var(--text-secondary)]"><span>Cobertura enriquecida</span><span>{enrichedPercent}%</span></div>
          <div className="mt-2 h-2 overflow-hidden rounded-full bg-[var(--bg-elevated)]"><div className="h-full rounded-full bg-gradient-to-r from-cyan-500 via-sky-400 to-violet-400 transition-[width] duration-700" style={{ width: `${enrichedPercent}%` }} /></div>
          <p aria-live="polite" className="mt-3 text-xs leading-relaxed text-[var(--text-secondary)]">{message ?? (insights.metadataPendingTracks > 0 ? `${insights.metadataPendingTracks.toLocaleString("pt-BR")} faixas únicas aguardam análise segura.` : "Todas as faixas importadas já foram analisadas.")}</p>
          {running ? (
            <button type="button" onClick={() => { stopRef.current = true; setStopRequested(true); }} className="mt-3 inline-flex h-10 w-full cursor-pointer items-center justify-center gap-2 rounded-xl border border-[var(--border-default)] text-sm font-semibold transition hover:bg-white/5"><Loader2 size={15} className="animate-spin" /> {stopRequested ? "Pausando após este lote…" : "Pausar com segurança"}</button>
          ) : insights.metadataPendingTracks > 0 ? (
            <button type="button" onClick={() => void enrichAutomatically()} className="mt-3 inline-flex h-10 w-full cursor-pointer items-center justify-center gap-2 rounded-xl bg-cyan-500/15 px-4 text-sm font-semibold text-cyan-100 transition hover:bg-cyan-500/25"><Sparkles size={15} /> Enriquecer automaticamente</button>
          ) : null}
        </div>
      </div>
      <div className="border-t border-[var(--border-subtle)] bg-cyan-400/5 px-5 py-3 text-xs text-[var(--text-secondary)] sm:px-6">Prioridade para faixas mais ouvidas. O Odyssey respeita o limite público do MusicBrainz e pode ser pausado e retomado sem perder resultados.</div>
    </section>
  );
}

function MetricMini({ icon, label, value }: { icon: React.ReactNode; label: string; value: string }) {
  return (
    <div className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-elevated)] p-3">
      <div className="flex items-center gap-1.5 text-[var(--text-accent)]">{icon}<span className="text-[0.63rem] font-medium uppercase tracking-wide text-[var(--text-tertiary)]">{label}</span></div>
      <p className="mt-2 font-stat text-xl font-bold text-[var(--text-primary)]">{value}</p>
    </div>
  );
}

// ---------------------------------------------------------------------------
// TrackRow
// ---------------------------------------------------------------------------

function TrackRow({
  track,
  rank,
  index,
}: {
  track: Track;
  rank: number;
  index: number;
}) {
  return (
    <motion.div
      variants={fadeUp}
      custom={index}
      className="track-row group grid grid-cols-[2rem_1fr_auto_auto_auto] sm:grid-cols-[2rem_1fr_1fr_auto_auto_auto] items-center gap-3 sm:gap-4 px-4 py-3 rounded-xl border border-transparent hover:border-[var(--border-subtle)]"
    >
      <span className="font-stat text-xs text-[var(--text-tertiary)] text-right tabular-nums">
        {rank}
      </span>
      <div className="flex items-center gap-3 min-w-0">
        <div className="w-9 h-9 rounded-lg shrink-0 overflow-hidden bg-gradient-to-br from-violet-900/40 to-slate-800/40 border border-[var(--border-subtle)] flex items-center justify-center group-hover:shadow-[var(--shadow-glow-purple)] transition-shadow duration-200">
          {track.albumArt ? (
            <img
              src={track.albumArt}
              alt={track.album}
              className="w-full h-full object-cover"
            />
          ) : (
            <Music size={14} className="text-[var(--text-tertiary)]" />
          )}
        </div>
        <div className="min-w-0">
          {track.spotifyUrl ? (
            <a
              href={track.spotifyUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="text-sm font-medium text-[var(--text-primary)] truncate leading-snug block hover:text-[var(--text-accent)] transition-colors"
            >
              {track.title}
            </a>
          ) : (
            <p className="text-sm font-medium text-[var(--text-primary)] truncate leading-snug">
              {track.title}
            </p>
          )}
          <p className="text-xs text-[var(--text-secondary)] truncate">
            {track.artist}
          </p>
          {(track.releaseDate || track.metadataSource) && (
            <p className="mt-0.5 truncate text-[0.62rem] text-[var(--text-tertiary)]">
              {[track.releaseDate?.slice(0, 4), track.metadataSource === "recording_mbid" ? "MusicBrainz confirmado" : track.metadataSource === "text_search" ? "MusicBrainz verificado" : null].filter(Boolean).join(" · ")}
            </p>
          )}
        </div>
      </div>
      <p className="hidden sm:block text-xs text-[var(--text-tertiary)] truncate">
        {track.album}
      </p>
      <span className="font-stat text-xs text-[var(--text-accent)] tabular-nums">
        {track.durationFormatted}
      </span>
      <span className="font-stat text-xs text-[var(--text-secondary)] tabular-nums hidden sm:block">
        ×{track.playCount}
      </span>
      {track.isEpic && (
        <span className="badge-epic">
          <Flame size={8} />
          Epic
        </span>
      )}
    </motion.div>
  );
}

function TrackSkeleton() {
  return (
    <div className="flex items-center gap-4 px-4 py-3">
      <div className="skeleton w-6 h-4 rounded" />
      <div className="skeleton w-9 h-9 rounded-lg shrink-0" />
      <div className="flex-1 min-w-0 space-y-2">
        <div className="skeleton h-3 w-40 rounded" />
        <div className="skeleton h-2.5 w-24 rounded" />
      </div>
      <div className="skeleton h-3 w-10 rounded" />
    </div>
  );
}

// ---------------------------------------------------------------------------
// ArtistCard
// ---------------------------------------------------------------------------

function ArtistCard({ artist, index, isListenBrainzSource = false }: { artist: Artist; index: number; isListenBrainzSource?: boolean }) {
  const rankColors = [
    "text-amber-400",
    "text-slate-300",
    "text-amber-700",
    "text-[var(--text-tertiary)]",
  ];
  return (
    <motion.div
      variants={fadeUp}
      custom={index}
      className="glass-card p-4 flex items-center gap-4"
    >
      <span
        className={`font-display text-2xl font-bold ${rankColors[index] ?? rankColors[3]} w-8 text-center shrink-0`}
      >
        {artist.rank}
      </span>
      <div className="w-11 h-11 rounded-full shrink-0 bg-gradient-to-br from-violet-800/50 to-slate-700/30 border-2 border-[var(--border-accent)] overflow-hidden flex items-center justify-center shadow-[var(--shadow-glow-purple)]">
        {artist.imageUrl ? (
          <img
            src={artist.imageUrl}
            alt={artist.name}
            className="w-full h-full object-cover"
          />
        ) : (
          <Star size={16} className="text-[var(--text-accent)]" />
        )}
      </div>
      <div className="flex-1 min-w-0">
        <p className="font-semibold text-sm text-[var(--text-primary)] truncate leading-snug">
          {artist.name}
        </p>
        <p className="text-xs text-[var(--text-secondary)] truncate mt-0.5">
          {isListenBrainzSource ? `${artist.totalPlayCount} escutas` : `${artist.totalEpicPlayCount} epic plays`}
        </p>
      </div>
      <div className="text-right shrink-0">
        <p className="font-stat text-lg font-bold text-[var(--text-accent)] tabular-nums leading-none">
          {msToHours(isListenBrainzSource ? artist.totalListeningTimeMs : artist.epicListeningTimeMs)}
          <span className="text-xs text-[var(--text-secondary)] ml-0.5 font-normal">
            h
          </span>
        </p>
        <p className="text-xs text-[var(--text-tertiary)]">{isListenBrainzSource ? "com duração" : "epic"}</p>
      </div>
    </motion.div>
  );
}

// ---------------------------------------------------------------------------
// Timeline Chart — with real temporal filtering on 365-day data
// ---------------------------------------------------------------------------

function TimelineChart({
  data,
  filter,
  onFilterChange,
  isListenBrainzSource = false,
}: {
  data: TimelineDataPoint[];
  filter: TimelineFilter;
  onFilterChange: (f: TimelineFilter) => void;
  isListenBrainzSource?: boolean;
}) {
  const { dict } = useLanguage();
  const [hoveredIdx, setHoveredIdx] = useState<number | null>(null);

  const filters: TimelineFilter[] = ["week", "month", "year"];
  const filterLabels: Record<TimelineFilter, string> = {
    week: dict.timeline.filterWeek,
    month: dict.timeline.filterMonth,
    year: dict.timeline.filterYear,
  };

  // ── Filtro temporal real ─────────────────────────────────────────────────
  // O DB entrega 365 dias; aqui cortamos pela janela selecionada.
  const windowMs: Record<TimelineFilter, number> = {
    week: 7 * 24 * 60 * 60 * 1000,
    month: 30 * 24 * 60 * 60 * 1000,
    year: 365 * 24 * 60 * 60 * 1000,
  };
  // eslint-disable-next-line react-hooks/purity
  const cutoff = Date.now() - windowMs[filter];
  const filtered = data.filter(
    (d) => new Date(d.date + "T12:00:00Z").getTime() >= cutoff,
  );

  // Para o filtro "ano" com muitos pontos, agregar por semana para legibilidade
  function aggregateByWeek(days: TimelineDataPoint[]): TimelineDataPoint[] {
    const weekMap = new Map<string, TimelineDataPoint>();
    for (const d of days) {
      const dt = new Date(d.date + "T12:00:00Z");
      const dow = dt.getUTCDay(); // 0=dom
      const diffToMon = (dow + 6) % 7;
      const mon = new Date(dt.getTime() - diffToMon * 86400000);
      const key = mon.toISOString().split("T")[0]!;
      const ex = weekMap.get(key) ?? {
        date: key,
        epicMinutes: 0,
        totalMinutes: 0,
        epicPlays: 0,
      };
      weekMap.set(key, {
        date: key,
        epicMinutes: ex.epicMinutes + d.epicMinutes,
        totalMinutes: ex.totalMinutes + d.totalMinutes,
        epicPlays: ex.epicPlays + d.epicPlays,
      });
    }
    return Array.from(weekMap.values()).sort((a, b) =>
      a.date.localeCompare(b.date),
    );
  }

  const chartData =
    filter === "year" && filtered.length > 31
      ? aggregateByWeek(filtered)
      : filtered;

  const maxMin = Math.max(...chartData.map((d) => isListenBrainzSource ? (d.listenCount ?? 0) : d.epicMinutes), 1);

  // Label do eixo X adaptável ao filtro
  function xLabel(dateStr: string, idx: number, total: number): string {
    const dt = new Date(dateStr + "T12:00:00Z");
    if (filter === "week") {
      return dt
        .toLocaleDateString("pt-BR", { weekday: "short" })
        .replace(".", "");
    }
    if (filter === "month") {
      const day = dt.getUTCDate();
      // mostrar apenas dias múltiplos de 5 (ou primeiros e últimos) para não amontoar
      if (day === 1 || day % 5 === 0 || idx === total - 1) return String(day);
      return "";
    }
    // year / aggregated by week → mostrar mês
    const isFirst = idx === 0;
    const prevDate =
      idx > 0 ? new Date(chartData[idx - 1]!.date + "T12:00:00Z") : null;
    const isNewMonth = !prevDate || prevDate.getUTCMonth() !== dt.getUTCMonth();
    if (isFirst || isNewMonth) {
      return dt
        .toLocaleDateString("pt-BR", { month: "short" })
        .replace(".", "");
    }
    return "";
  }

  // Empty state
  if (data.length === 0) {
    return (
      <div className="flex flex-col items-center justify-center h-32 text-[var(--text-tertiary)] text-sm gap-2">
        <TrendingUp size={24} className="opacity-30" />
        <span>{dict.timeline.noData}</span>
        <span className="text-xs opacity-60">
          Sincronize sua conta para ver os dados
        </span>
      </div>
    );
  }

  if (chartData.length === 0) {
    return (
      <>
        {/* Filter pills */}
        <div className="flex gap-1 p-1 bg-[var(--bg-elevated)] rounded-xl w-fit border border-[var(--border-subtle)] mb-5">
          {filters.map((f) => (
            <button
              key={f}
              onClick={() => onFilterChange(f)}
              className="relative px-4 py-1.5 text-xs font-medium rounded-lg transition-colors duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--accent-primary)]"
            >
              {filter === f && (
                <motion.span
                  layoutId="timeline-pill"
                  className="absolute inset-0 bg-[var(--accent-primary)] rounded-lg"
                  transition={{ type: "spring", stiffness: 400, damping: 30 }}
                />
              )}
              <span
                className={`relative z-10 ${filter === f ? "text-white" : "text-[var(--text-secondary)] hover:text-[var(--text-primary)]"}`}
              >
                {filterLabels[f]}
              </span>
            </button>
          ))}
        </div>
        <div className="text-center py-6 text-[var(--text-tertiary)] text-sm">
          Sem dados para este período — tente sincronizar novamente
        </div>
      </>
    );
  }

  const totalEpicMinInPeriod = chartData.reduce((s, d) => s + d.epicMinutes, 0);
  const totalListensInPeriod = chartData.reduce((s, d) => s + (d.listenCount ?? 0), 0);

  return (
    <div className="space-y-5">
      {/* Filter + summary */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex gap-1 p-1 bg-[var(--bg-elevated)] rounded-xl border border-[var(--border-subtle)]">
          {filters.map((f) => (
            <button
              key={f}
              onClick={() => onFilterChange(f)}
              className="relative px-4 py-1.5 text-xs font-medium rounded-lg transition-colors duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--accent-primary)]"
            >
              {filter === f && (
                <motion.span
                  layoutId="timeline-pill"
                  className="absolute inset-0 bg-[var(--accent-primary)] rounded-lg"
                  transition={{ type: "spring", stiffness: 400, damping: 30 }}
                />
              )}
              <span
                className={`relative z-10 ${filter === f ? "text-white" : "text-[var(--text-secondary)] hover:text-[var(--text-primary)]"}`}
              >
                {filterLabels[f]}
              </span>
            </button>
          ))}
        </div>
        <span className="text-xs text-[var(--text-tertiary)]">
          <span className="font-stat text-[var(--text-accent)] font-semibold">
            {isListenBrainzSource ? totalListensInPeriod.toLocaleString("pt-BR") : `${(totalEpicMinInPeriod / 60).toFixed(1)}h`}
          </span>{" "}
          {isListenBrainzSource ? "escutas no período" : "épicas no período"}
        </span>
      </div>

      {/* Bars */}
      <div className="relative flex items-end gap-0.5 sm:gap-1 h-36">
        {chartData.map((point, i) => {
          const epicPct = ((isListenBrainzSource ? (point.listenCount ?? 0) : point.epicMinutes) / maxMin) * 100;
          const totalPct = isListenBrainzSource
            ? 0
            : Math.min((point.totalMinutes / (maxMin * 1.4)) * 100, 100);
          const isHov = hoveredIdx === i;
          const label = xLabel(point.date, i, chartData.length);

          return (
            <div
              key={point.date}
              className="flex-1 flex flex-col items-center gap-1 group cursor-default min-w-0"
              onMouseEnter={() => setHoveredIdx(i)}
              onMouseLeave={() => setHoveredIdx(null)}
            >
              {/* Tooltip */}
              <AnimatePresence>
                {isHov && (
                  <motion.div
                    initial={{ opacity: 0, y: 4, scale: 0.95 }}
                    animate={{ opacity: 1, y: 0, scale: 1 }}
                    exit={{ opacity: 0 }}
                    transition={{ duration: 0.12 }}
                    className="absolute bottom-[calc(100%+4px)] z-20 bg-[var(--bg-elevated)] border border-[var(--border-default)] rounded-xl px-2.5 py-2 text-xs whitespace-nowrap shadow-lg pointer-events-none"
                    style={{
                      left: `${Math.min(Math.max((i / chartData.length) * 100, 2), 72)}%`,
                      transform: "translateX(-50%)",
                    }}
                  >
                    <p className="font-semibold text-[var(--text-primary)] mb-0.5">
                      {point.date}
                    </p>
                    <p className="text-[var(--text-accent)]">
                      {isListenBrainzSource
                        ? `${point.listenCount ?? 0} escutas · ${point.epicPlays} faixas épicas`
                        : `${point.epicMinutes}min épicos · ${point.epicPlays} plays`}
                    </p>
                    {!isListenBrainzSource && <p className="text-[var(--text-secondary)]">
                      {point.totalMinutes}min total
                    </p>}
                  </motion.div>
                )}
              </AnimatePresence>

              {/* Bar area */}
              <div className="w-full flex-1 flex items-end relative">
                {/* Total bar (bg) */}
                {!isListenBrainzSource && <div
                  className="absolute bottom-0 left-0 right-0 rounded-t-sm bg-[var(--bg-elevated)] border border-[var(--border-subtle)] transition-all duration-150"
                  style={{ height: `${totalPct.toFixed(1)}%` }}
                />}
                {/* Epic bar */}
                <motion.div
                  className={`relative w-full rounded-t-sm transition-opacity duration-150 ${isHov ? "opacity-100" : "opacity-70"}`}
                  style={{
                    background:
                      "linear-gradient(to top, var(--accent-primary), var(--accent-neon))",
                  }}
                  initial={{ height: "0%" }}
                  animate={{ height: `${epicPct.toFixed(1)}%` }}
                  transition={{
                    delay: i * 0.02,
                    duration: 0.5,
                    ease: [0.16, 1, 0.3, 1],
                  }}
                />
              </div>

              {/* X-axis label */}
              <span
                className={`text-[0.6rem] font-stat min-h-[1em] leading-none transition-colors ${isHov ? "text-[var(--text-secondary)]" : "text-[var(--text-tertiary)]"}`}
              >
                {label}
              </span>
            </div>
          );
        })}
      </div>

      {/* Legend */}
      <div className="flex items-center gap-4 text-xs text-[var(--text-tertiary)]">
        <span className="flex items-center gap-1.5">
          <span
            className="w-3 h-2 rounded-sm inline-block"
            style={{
              background:
                "linear-gradient(to right, var(--accent-primary), var(--accent-neon))",
            }}
          />
          {isListenBrainzSource ? "Escutas" : "Épico"}
        </span>
        {!isListenBrainzSource && <span className="flex items-center gap-1.5">
          <span className="w-3 h-2 rounded-sm inline-block bg-[var(--bg-elevated)] border border-[var(--border-subtle)]" />
          Total
        </span>}
        <span className="ml-auto opacity-60">
          {chartData.length} pontos · {filtered.length} dias
        </span>
      </div>
    </div>
  );
}

// ---------------------------------------------------------------------------
// Now Playing Widget
// ---------------------------------------------------------------------------

function NowPlayingWidget({ track }: { track: Track }) {
  const { dict } = useLanguage();
  const [playing, setPlaying] = useState(true);

  return (
    <motion.div
      initial={{ opacity: 0, y: 20 }}
      animate={{ opacity: 1, y: 0 }}
      exit={{ opacity: 0, y: 20 }}
      transition={{ duration: 0.5, ease: [0.16, 1, 0.3, 1] }}
      className="fixed bottom-6 right-6 z-40 glass-card px-4 py-3 flex items-center gap-3 max-w-xs w-full shadow-[var(--shadow-glow-purple)] border-[var(--border-accent)]"
    >
      <div className="relative shrink-0">
        <motion.div
          animate={{ rotate: playing ? 360 : 0 }}
          transition={{ duration: 4, repeat: Infinity, ease: "linear" }}
          className="w-10 h-10 rounded-full border-2 border-[var(--border-accent)] overflow-hidden flex items-center justify-center"
          style={{
            background: track.albumArt
              ? "transparent"
              : "linear-gradient(135deg, #4c1d95, #1e293b)",
          }}
        >
          {track.albumArt ? (
            <img
              src={track.albumArt}
              alt={track.album}
              className="w-full h-full object-cover"
            />
          ) : (
            <Disc3 size={16} className="text-violet-300" />
          )}
        </motion.div>
        <span className="absolute -top-0.5 -right-0.5 w-2.5 h-2.5 rounded-full bg-emerald-500 ring-2 ring-[var(--bg-surface)] pulse-ring" />
      </div>
      <div className="flex-1 min-w-0">
        <p className="text-[0.6rem] text-[var(--text-tertiary)] uppercase tracking-widest font-medium">
          {dict.nowPlaying.label}
        </p>
        <a
          href={track.spotifyUrl}
          target="_blank"
          rel="noopener noreferrer"
          className="text-xs font-semibold text-[var(--text-primary)] truncate leading-snug block hover:text-[var(--text-accent)] transition-colors"
        >
          {track.title}
        </a>
        <p className="text-[0.65rem] text-[var(--text-secondary)] truncate">
          {track.artist}
        </p>
        <div className="progress-bar mt-1.5">
          <div
            className="progress-bar__fill"
            style={{ width: `${track.progressPercent ?? 0}%` }}
          />
        </div>
      </div>
      <button
        onClick={() => setPlaying((p) => !p)}
        className="shrink-0 text-[var(--text-accent)] hover:text-white transition-colors"
        aria-label={playing ? "Pause" : "Play"}
      >
        {playing ? <Pause size={18} /> : <PlayCircle size={18} />}
      </button>
      {track.isEpic && (
        <span className="badge-epic absolute -top-2 -left-1 text-[0.55rem] px-1.5">
          <Flame size={6} />
          {dict.nowPlaying.epicBadge}
        </span>
      )}
    </motion.div>
  );
}

// ---------------------------------------------------------------------------
// MAIN DASHBOARD PAGE
// ---------------------------------------------------------------------------

export default function DashboardPage() {
  const { data: session, status } = useSession();
  const router = useRouter();
  const { dict } = useLanguage();
  const [timelineFilter, setTimelineFilter] = useState<TimelineFilter>("week");
  const [trackQuery, setTrackQuery] = useState("");
  const [trackFilter, setTrackFilter] = useState<"all" | "epic" | "duration">("all");
  const [trackSort, setTrackSort] = useState<"plays" | "recent" | "duration">("plays");
  const [showAllTracks, setShowAllTracks] = useState(false);

  // Redirect if not authenticated
  useEffect(() => {
    if (status === "unauthenticated") router.replace("/login");
  }, [status, router]);

  // Data hooks
  const { data: dashboard, isLoading, mutate } = useDashboard();
  const filteredTracks = useMemo(() => {
    const query = trackQuery.trim().toLocaleLowerCase("pt-BR");
    const tracks = (dashboard?.topEpicTracks ?? []).filter((track) => {
      const matchesQuery = !query || `${track.title} ${track.artist} ${track.album}`.toLocaleLowerCase("pt-BR").includes(query);
      const matchesFilter = trackFilter === "all" || (trackFilter === "epic" ? track.isEpic : track.durationMs > 0);
      return matchesQuery && matchesFilter;
    });
    return tracks.sort((a, b) => {
      if (trackSort === "recent") return new Date(b.lastPlayedAt ?? 0).getTime() - new Date(a.lastPlayedAt ?? 0).getTime();
      if (trackSort === "duration") return b.durationMs - a.durationMs;
      return b.playCount - a.playCount;
    });
  }, [dashboard?.topEpicTracks, trackFilter, trackQuery, trackSort]);
  const hasSpotify = Boolean(session?.user?.spotifyId);
  const { data: nowPlaying } = useNowPlaying(
    hasSpotify && dashboard?.dataSource !== "listenbrainz",
  );
  const { triggerSync, isSyncing, syncError, lastSyncedAt, progress } = useSync(() => {
    void mutate(); // Re-fetch dashboard after sync
  });
  const [isListenBrainzSyncing, setIsListenBrainzSyncing] = useState(false);
  const [listenBrainzSyncError, setListenBrainzSyncError] = useState<string | null>(null);
  const [listenBrainzLastSyncedAt, setListenBrainzLastSyncedAt] = useState<string | null>(null);

  const syncListenBrainz = useCallback(async () => {
    if (isListenBrainzSyncing) return;

    setIsListenBrainzSyncing(true);
    setListenBrainzSyncError(null);
    try {
      const sourcesResponse = await fetch("/api/sources/listenbrainz");
      const sourcesJson = (await sourcesResponse.json()) as {
        ok: boolean;
        data?: Array<{ id: string }>;
        error?: string;
      };
      if (!sourcesJson.ok) {
        throw new Error(sourcesJson.error ?? "Não foi possível carregar suas fontes.");
      }
      if (!sourcesJson.data?.length) {
        router.push("/sources");
        return;
      }

      const results = await Promise.all(
        sourcesJson.data.map(async (source) => {
          const response = await fetch("/api/sources/listenbrainz/import", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ sourceId: source.id }),
          });
          const json = (await response.json()) as { ok: boolean; error?: string };
          if (!json.ok) throw new Error(json.error ?? "Não foi possível importar as escutas.");
        }),
      );
      await Promise.all(results);
      setListenBrainzLastSyncedAt(new Date().toISOString());
      await mutate();
    } catch (error) {
      setListenBrainzSyncError(
        error instanceof Error ? error.message : "Não foi possível atualizar as escutas.",
      );
    } finally {
      setIsListenBrainzSyncing(false);
    }
  }, [isListenBrainzSyncing, mutate, router]);

  if (status === "loading" || status === "unauthenticated") {
    return (
      <div className="min-h-dvh bg-[var(--bg-base)] flex items-center justify-center">
        <motion.div
          animate={{ rotate: 360 }}
          transition={{ duration: 1.2, repeat: Infinity, ease: "linear" }}
        >
          <Disc3 size={32} className="text-[var(--text-accent)]" />
        </motion.div>
      </div>
    );
  }

  const stats: OdysseyStats | null = dashboard?.stats ?? null;
  const tracks = dashboard?.topEpicTracks ?? [];
  const artists = dashboard?.topArtists ?? [];
  const timeline = dashboard?.timeline ?? [];
  const insights = dashboard?.insights;
  const displayName = session?.user?.name?.split(" ")[0] ?? "Traveller";
  const isListenBrainzSource = dashboard?.dataSource === "listenbrainz";
  const isListenBrainzMode = isListenBrainzSource || !hasSpotify;
  const effectiveLastSync = isListenBrainzSource
    ? listenBrainzLastSyncedAt ?? stats?.lastSyncedAt ?? null
    : lastSyncedAt ?? stats?.lastSyncedAt ?? null;
  const activeSync = isListenBrainzMode ? syncListenBrainz : triggerSync;
  const activeIsSyncing = isListenBrainzMode ? isListenBrainzSyncing : isSyncing;
  const activeSyncError = isListenBrainzMode ? listenBrainzSyncError : syncError;

  // Stat card definitions (null stats → show skeleton)
  const statCards = stats
    ? isListenBrainzSource
      ? [
          {
            icon: <Music size={16} />,
            label: "Escutas importadas",
            value: (insights?.processedListens ?? stats.totalListens ?? 0).toLocaleString("pt-BR"),
            detail: insights && insights.processedListens !== (stats.totalListens ?? 0)
              ? `${(stats.totalListens ?? 0).toLocaleString("pt-BR")} registros únicos salvos`
              : undefined,
            accent: "purple" as const,
          },
          {
            icon: <Clock size={16} />,
            label: "Tempo confirmado",
            value: msToHours(stats.totalEpicListeningTimeMs),
            unit: "h",
            accent: "gold" as const,
          },
          {
            icon: <Flame size={16} />,
            label: "Faixas épicas",
            value: stats.totalEpicTracksPlayed.toLocaleString("pt-BR"),
            accent: "neon" as const,
          },
          {
            icon: <Trophy size={16} />,
            label: "Artista mais ouvido",
            value: stats.favoriteEpicArtist ?? "—",
            detail: artists[0] ? `${artists[0].totalPlayCount.toLocaleString("pt-BR")} escutas no histórico` : undefined,
            valueKind: "artist" as const,
            accent: "gold" as const,
          },
          {
            icon: <Timer size={16} />,
            label: "Duração média",
            value: msToMinutes(stats.averageEpicTrackLengthMs),
            unit: "min",
            accent: "neon" as const,
          },
          {
            icon: <CheckCircle2 size={16} />,
            label: "Com duração",
            value: `${stats.knownDurationPlays ?? 0}/${insights?.processedListens ?? stats.totalListens ?? 0}`,
            accent: "purple" as const,
          },
        ]
      : [
        {
          icon: <Clock size={16} />,
          label: dict.stats.totalEpicTime,
          value: msToHours(stats.totalEpicListeningTimeMs),
          unit: dict.stats.totalEpicTimeUnit,
          accent: "gold" as const,
        },
        {
          icon: <Disc3 size={16} />,
          label: dict.stats.epicTracksPlayed,
          value: stats.totalEpicTracksPlayed.toString(),
          accent: "purple" as const,
        },
        {
          icon: <Timer size={16} />,
          label: dict.stats.longestSession,
          value: msToMinutes(stats.longestEpicSessionMs),
          unit: dict.stats.longestSessionUnit,
          accent: "neon" as const,
        },
        {
          icon: <Trophy size={16} />,
          label: dict.stats.favoriteEpicArtist,
          value: stats.favoriteEpicArtist ?? "—",
          valueKind: "artist" as const,
          accent: "gold" as const,
        },
        {
          icon: <Zap size={16} />,
          label: dict.stats.avgTrackLength,
          value: msToMinutes(stats.averageEpicTrackLengthMs),
          unit: dict.stats.avgTrackLengthUnit,
          accent: "neon" as const,
        },
        ...(isListenBrainzSource
          ? []
          : [
              {
                icon: <CheckCircle2 size={16} />,
                label: dict.stats.completionRate,
                value: `${(stats.epicCompletionRate * 100).toFixed(0)}`,
                unit: "%",
                accent: "purple" as const,
              },
            ]),
      ]
    : null;

  return (
    <div className="min-h-dvh bg-[var(--bg-base)]">
      {/* Atmosphere */}
      <div
        className="fixed inset-0 pointer-events-none overflow-hidden z-0"
        aria-hidden
      >
        <div
          className="aura-blob aura-blob--purple"
          style={{ width: 600, height: 600, top: "-10%", left: "-5%" }}
        />
        <div
          className="aura-blob aura-blob--gold"
          style={{ width: 400, height: 400, top: "30%", right: "-8%" }}
        />
        <div
          className="aura-blob aura-blob--neon"
          style={{ width: 350, height: 350, bottom: "10%", left: "30%" }}
        />
      </div>

      {/* Header */}
      <Header
        syncState={{
          isSyncing: activeIsSyncing,
          lastSyncedAt: effectiveLastSync,
          error: activeSyncError,
        }}
        onSync={activeSync}
        syncLabel={isListenBrainzMode ? (isListenBrainzSource ? "Atualizar escutas" : "Conectar fonte") : undefined}
      />

      <main className="relative z-10 max-w-7xl mx-auto px-4 sm:px-6 pb-24 pt-10 space-y-6">
        {/* Banner de progresso de sincronização em tempo real (SSE) */}
        {isListenBrainzMode ? (
          (activeIsSyncing || activeSyncError) && (
            <div
              role="status"
              className={`glass-card px-4 py-3 flex items-center gap-3 text-sm border ${activeSyncError ? "border-red-500/30 bg-red-500/5" : "border-[var(--border-accent)] bg-violet-500/5"}`}
            >
              <Database size={16} className={activeSyncError ? "text-red-400" : "text-[var(--text-accent)]"} />
              <p className="flex-1 text-xs text-[var(--text-secondary)]">
                {activeSyncError ?? "Importando as suas 100 escutas mais recentes do ListenBrainz..."}
              </p>
              {activeSyncError && (
                <button onClick={syncListenBrainz} className="text-xs font-medium text-[var(--text-accent)] hover:underline">
                  Tentar novamente
                </button>
              )}
            </div>
          )
        ) : (
          <SyncProgressBanner
            isSyncing={isSyncing}
            error={syncError}
            progress={progress}
            onRetry={triggerSync}
          />
        )}

        <div className="space-y-12">
        {/* HERO */}
        <section>
          <motion.div
            initial={{ opacity: 0, y: 32 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.7, ease: [0.16, 1, 0.3, 1] }}
            className="mb-10"
          >
            <p className="text-sm text-[var(--text-secondary)] mb-1 tracking-wide">
              {dict.hero.greeting}{" "}
              <span className="text-[var(--text-accent)] font-semibold">
                {displayName}
              </span>
            </p>
            <h1 className="font-display text-3xl sm:text-4xl lg:text-5xl font-bold text-[var(--text-primary)] leading-tight">
              Sua <span className="text-gradient-gold">Odisseia</span>
              <br />
              Em Dados
            </h1>
            <p className="mt-3 text-sm text-[var(--text-secondary)] max-w-lg leading-relaxed">
              {isListenBrainzSource
                ? "Sua jornada é calculada a partir de todas as escutas importadas do ListenBrainz. A duração só é usada quando a fonte a disponibiliza."
                : dict.hero.subheading}
            </p>
            <p className="mt-3 text-xs text-[var(--text-tertiary)] flex items-center gap-1.5">
              <span className="w-1.5 h-1.5 rounded-full bg-emerald-500" />
              {effectiveLastSync
                ? `${isListenBrainzMode ? "Última atualização" : dict.hero.lastSync}: ${formatRelative(effectiveLastSync)}`
                : dict.hero.neverSynced}
            </p>

            {/* No data yet CTA */}
            {!isLoading && tracks.length === 0 && (
              <motion.div
                initial={{ opacity: 0, y: 8 }}
                animate={{ opacity: 1, y: 0 }}
                className="mt-4 glass-card p-4 flex items-center gap-3 max-w-md border-[var(--border-accent)]"
              >
                <Disc3
                  size={20}
                  className="text-[var(--text-accent)] shrink-0"
                />
                <div>
                  <p className="text-sm font-medium text-[var(--text-primary)]">
                    {dict.tracks.noEpicYet}
                  </p>
                  <button
                    onClick={activeSync}
                    className="text-xs text-[var(--text-accent)] hover:underline mt-0.5 flex items-center gap-1"
                  >
                    {dict.hero.syncNow} <ChevronRight size={12} />
                  </button>
                </div>
              </motion.div>
            )}
          </motion.div>

          {isListenBrainzSource && insights && (
            <div className="mt-10 mb-12 space-y-6">
              <EpicityPanel insights={insights} />
              <ListenBrainzProgressCard insights={insights} />
              <MusicMetadataProgressCard insights={insights} onUpdated={mutate} />
              <LibrarySnapshot insights={insights} />
            </div>
          )}

          {/* Stats grid */}
          <motion.div
            variants={stagger}
            initial="hidden"
            animate="visible"
            className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-3 sm:gap-4"
          >
            {isLoading || !statCards
              ? Array.from({ length: 6 }).map((_, i) => (
                  <StatCardSkeleton key={i} />
                ))
              : statCards.map((card, i) => (
                  <StatCard key={card.label} {...card} index={i} />
                ))}
          </motion.div>
        </section>

        {/* TRACKS + ARTISTS */}
        <div className="grid grid-cols-1 lg:grid-cols-[1fr_340px] gap-6 lg:gap-8">
          <section className="glass-card p-6">
            <div className="flex items-start justify-between gap-4 mb-6">
              <div>
                <div className="flex items-center gap-2.5">
                  <Disc3 size={18} className="text-[var(--text-accent)]" />
                  <h2 className="font-display text-lg sm:text-xl font-bold text-[var(--text-primary)] tracking-wide">
                    {isListenBrainzSource ? "Explorar faixas importadas" : dict.tracks.sectionTitle}
                  </h2>
                </div>
                <p className="text-xs text-[var(--text-secondary)] mt-1 leading-relaxed">
                  {isListenBrainzSource ? "Busca e filtros na seleção mais relevante da sua biblioteca." : dict.tracks.sectionSubtitle}
                </p>
              </div>
              <span className="text-xs text-[var(--text-tertiary)] hidden sm:block">
                {isListenBrainzSource ? `${tracks.length} faixas analisadas` : "Top 10"}
              </span>
            </div>
            {isListenBrainzSource && (
              <div className="mb-5 grid gap-3 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-elevated)] p-3 sm:grid-cols-[1fr_auto_auto]">
                <label className="relative block">
                  <Search size={15} className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-[var(--text-tertiary)]" />
                  <input value={trackQuery} onChange={(event) => { setTrackQuery(event.target.value); setShowAllTracks(false); }} placeholder="Buscar faixa, artista ou álbum" className="h-10 w-full rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-base)] pl-9 pr-3 text-sm outline-none transition focus:border-[var(--border-accent)]" />
                </label>
                <div className="flex rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-base)] p-1" role="group" aria-label="Filtrar faixas">
                  {(["all", "epic", "duration"] as const).map((filter) => (
                    <button key={filter} type="button" onClick={() => { setTrackFilter(filter); setShowAllTracks(false); }} className={`cursor-pointer rounded-md px-2.5 py-1.5 text-xs font-medium transition ${trackFilter === filter ? "bg-violet-500/20 text-violet-200" : "text-[var(--text-secondary)] hover:text-[var(--text-primary)]"}`}>
                      {filter === "all" ? "Todas" : filter === "epic" ? "Épicas" : "Com duração"}
                    </button>
                  ))}
                </div>
                <label className="sr-only" htmlFor="track-sort">Ordenar faixas</label>
                <select id="track-sort" value={trackSort} onChange={(event) => setTrackSort(event.target.value as typeof trackSort)} className="h-10 cursor-pointer rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-base)] px-3 text-xs text-[var(--text-secondary)] outline-none focus:border-[var(--border-accent)]">
                  <option value="plays">Mais ouvidas</option>
                  <option value="recent">Mais recentes</option>
                  <option value="duration">Maior duração</option>
                </select>
              </div>
            )}
            {/* Column headers */}
            <div className="grid grid-cols-[2rem_1fr_auto_auto_auto] sm:grid-cols-[2rem_1fr_1fr_auto_auto_auto] gap-3 sm:gap-4 px-4 pb-2 mb-1 border-b border-[var(--border-subtle)]">
              {[
                "#",
                dict.tracks.columnTitle,
                dict.tracks.columnAlbum,
                dict.tracks.columnDuration,
                dict.tracks.columnPlays,
                "",
              ].map((h, i) => (
                <span
                  key={i}
                  className={`text-[0.6rem] text-[var(--text-tertiary)] uppercase tracking-widest ${i === 2 ? "hidden sm:block" : ""} ${i === 4 ? "hidden sm:block" : ""}`}
                >
                  {h}
                </span>
              ))}
            </div>
            <AnimatePresence mode="wait">
              {isLoading ? (
                <motion.div
                  key="skeleton"
                  initial={{ opacity: 0 }}
                  animate={{ opacity: 1 }}
                  exit={{ opacity: 0 }}
                  className="space-y-1"
                >
                  {Array.from({ length: 5 }).map((_, i) => (
                    <TrackSkeleton key={i} />
                  ))}
                </motion.div>
              ) : filteredTracks.length === 0 ? (
                <motion.div
                  key="empty"
                  className="text-center py-12 text-[var(--text-tertiary)] text-sm"
                >
                  {dict.tracks.emptyState}
                </motion.div>
              ) : (
                <motion.div
                  key="tracks"
                  variants={stagger}
                  initial="hidden"
                  animate="visible"
                  className="space-y-0.5 mt-2"
                >
                  {(showAllTracks ? filteredTracks : filteredTracks.slice(0, 12)).map((track, i) => (
                    <TrackRow
                      key={track.id}
                      track={track}
                      rank={i + 1}
                      index={i}
                    />
                  ))}
                </motion.div>
              )}
            </AnimatePresence>
            {isListenBrainzSource && filteredTracks.length > 12 && (
              <button type="button" onClick={() => setShowAllTracks((visible) => !visible)} className="mt-5 inline-flex cursor-pointer items-center gap-1.5 text-xs font-semibold text-[var(--text-accent)] transition hover:text-violet-300">
                {showAllTracks ? "Mostrar menos" : `Ver mais ${Math.min(38, filteredTracks.length - 12)} faixas`} <ChevronRight size={13} className={showAllTracks ? "-rotate-90" : "rotate-90"} />
              </button>
            )}
          </section>

          <section className="glass-card p-6">
            <div className="mb-6">
              <div className="flex items-center gap-2.5 mb-1">
                <Trophy size={18} className="text-[var(--text-accent)]" />
                <h2 className="font-display text-lg font-bold text-[var(--text-primary)] tracking-wide">
                  {dict.artists.sectionTitle}
                </h2>
              </div>
              <p className="text-xs text-[var(--text-secondary)] leading-relaxed">
                {dict.artists.sectionSubtitle}
              </p>
            </div>
            <AnimatePresence mode="wait">
              {isLoading ? (
                <motion.div
                  key="a-skeleton"
                  className="space-y-3"
                  initial={{ opacity: 0 }}
                  animate={{ opacity: 1 }}
                  exit={{ opacity: 0 }}
                >
                  {Array.from({ length: 4 }).map((_, i) => (
                    <div key={i} className="flex items-center gap-3 p-2">
                      <div className="skeleton w-8 h-6 rounded" />
                      <div className="skeleton w-10 h-10 rounded-full" />
                      <div className="flex-1 space-y-2">
                        <div className="skeleton h-3 w-28 rounded" />
                        <div className="skeleton h-2.5 w-16 rounded" />
                      </div>
                      <div className="skeleton h-5 w-10 rounded" />
                    </div>
                  ))}
                </motion.div>
              ) : (
                <motion.div
                  key="artists"
                  variants={stagger}
                  initial="hidden"
                  animate="visible"
                  className="space-y-3"
                >
                  {artists.map((artist, i) => (
                    <ArtistCard key={artist.id} artist={artist} index={i} isListenBrainzSource={isListenBrainzSource} />
                  ))}
                </motion.div>
              )}
            </AnimatePresence>
          </section>
        </div>

        {/* TIMELINE */}
        <section className="glass-card p-6">
          <div className="mb-6">
            <div className="flex items-center gap-2.5 mb-1">
              <TrendingUp size={18} className="text-[var(--text-accent)]" />
              <h2 className="font-display text-lg font-bold text-[var(--text-primary)] tracking-wide">
                {dict.timeline.sectionTitle}
              </h2>
            </div>
            <p className="text-xs text-[var(--text-secondary)] leading-relaxed">
              {dict.timeline.sectionSubtitle}
            </p>
          </div>
          <TimelineChart
            data={timeline}
            filter={timelineFilter}
            onFilterChange={setTimelineFilter}
            isListenBrainzSource={isListenBrainzSource}
          />
        </section>

        {/* Footer */}
        <motion.footer
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          transition={{ delay: 0.8 }}
          className="text-center text-xs text-[var(--text-tertiary)] pt-4 pb-2"
        >
          <p>
            Odyssey Tracker · Dados via{" "}
            <span className="text-[var(--text-accent)]">
              ListenBrainz
            </span>
          </p>
          <p className="mt-1 font-stat">
            &ldquo;The music is not in the notes, but in the silence between
            them.&rdquo;
          </p>
        </motion.footer>
        </div>
      </main>

      {/* Now Playing */}
      <AnimatePresence>
        {!isListenBrainzSource && nowPlaying && <NowPlayingWidget key="np" track={nowPlaying} />}
      </AnimatePresence>
    </div>
  );
}
