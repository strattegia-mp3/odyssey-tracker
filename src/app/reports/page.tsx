"use client";

import Link from "next/link";
import { useEffect, useState, type ReactNode } from "react";
import { useRouter } from "next/navigation";
import { useSession } from "next-auth/react";
import {
  Activity,
  Album,
  ArrowLeft,
  CalendarDays,
  Clock3,
  Disc3,
  Flame,
  LibraryBig,
  Loader2,
  Moon,
  Music2,
  Sparkles,
  Sunrise,
  Sunset,
  Tag,
  TrendingUp,
  Trophy,
  Users,
} from "lucide-react";

import { Header } from "@/components/ThemeLanguageToggle";
import { useListeningReport } from "@/hooks/useOdyssey";
import type { ListeningReport, ListeningReportPeriod } from "@/types";

const periods: Array<{ value: ListeningReportPeriod; label: string }> = [
  { value: "30d", label: "30 dias" },
  { value: "90d", label: "90 dias" },
  { value: "year", label: "1 ano" },
  { value: "all", label: "Tudo" },
];

function formatNumber(value: number) { return value.toLocaleString("pt-BR"); }
function formatHours(value: number) { return value < 60 ? `${Math.round(value)} min` : `${(value / 60).toFixed(value < 600 ? 1 : 0)} h`; }
function formatDate(iso: string) { return new Intl.DateTimeFormat("pt-BR", { day: "2-digit", month: "short", year: "numeric" }).format(new Date(iso)).replace(".", ""); }

export default function ReportsPage() {
  const router = useRouter();
  const { status } = useSession();
  const [period, setPeriod] = useState<ListeningReportPeriod>("90d");
  const { data: report, error, isLoading, isValidating } = useListeningReport(period);

  useEffect(() => {
    if (status === "unauthenticated") router.replace("/login");
  }, [router, status]);

  if (status === "loading") return <main className="min-h-dvh bg-[var(--bg-base)]" />;

  return (
    <div className="min-h-dvh bg-[var(--bg-base)]">
      <Header syncState={{ isSyncing: false, lastSyncedAt: null, error: null }} onSync={() => router.push("/sources")} syncLabel="Atualizar escutas" />
      <main className="mx-auto w-full max-w-7xl px-4 py-8 sm:px-6 lg:py-12">
        <Link href="/dashboard" className="inline-flex cursor-pointer items-center gap-2 text-sm font-medium text-[var(--text-secondary)] transition hover:text-[var(--text-accent)]"><ArrowLeft size={16} /> Voltar ao painel</Link>

        <header className="mt-8 rounded-3xl border border-[var(--border-default)] bg-[linear-gradient(120deg,rgba(124,58,237,0.18),transparent_50%,rgba(250,204,21,0.08))] p-6 sm:p-8">
          <div className="flex flex-col justify-between gap-6 lg:flex-row lg:items-end">
            <div className="max-w-2xl"><p className="flex items-center gap-2 text-xs font-semibold uppercase tracking-[0.14em] text-[var(--text-accent)]"><Activity size={15} /> Relatório de hábitos</p><h1 className="mt-3 font-display text-3xl font-bold text-[var(--text-primary)] sm:text-4xl">A forma como você <span className="text-gradient-gold">vive a música.</span></h1><p className="mt-3 text-sm leading-relaxed text-[var(--text-secondary)]">Padrões reais extraídos das escutas importadas: ritmo, horários, consistência, descoberta e os nomes que mais marcam a sua biblioteca.</p></div>
            <div className="flex flex-wrap gap-1 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-base)]/60 p-1">{periods.map((item) => <button key={item.value} type="button" onClick={() => setPeriod(item.value)} className={`cursor-pointer rounded-lg px-3 py-2 text-xs font-semibold transition ${period === item.value ? "bg-[var(--accent-primary)] text-white shadow-[var(--shadow-glow-purple)]" : "text-[var(--text-secondary)] hover:text-[var(--text-primary)]"}`}>{item.label}</button>)}</div>
          </div>
        </header>

        {isLoading ? <ReportSkeleton /> : error ? <ErrorState /> : report && report.listens === 0 ? <EmptyState /> : report ? <ReportContent report={report} loading={isValidating} /> : null}
      </main>
    </div>
  );
}

function ReportContent({ report, loading }: { report: ListeningReport; loading: boolean }) {
  const change = report.previousPeriodListens === null || report.previousPeriodListens === 0 ? null : ((report.listens - report.previousPeriodListens) / report.previousPeriodListens) * 100;
  const durationCoverage = report.listens ? (report.knownDurationListens / report.listens) * 100 : 0;
  const epicShare = report.knownDurationListens ? (report.epicListens / report.knownDurationListens) * 100 : 0;
  const chartActivity = compactDailyActivity(report.dailyActivity);

  return <section className={`mt-7 space-y-6 transition-opacity ${loading ? "opacity-70" : "opacity-100"}`}>
    <div className="flex flex-wrap items-center justify-between gap-3 px-1"><p className="text-sm text-[var(--text-secondary)]"><span className="font-semibold text-[var(--text-primary)]">{report.periodLabel}</span>{report.latestListenAt && <> · até {formatDate(report.latestListenAt)}</>}</p>{loading && <span className="flex items-center gap-1.5 text-xs text-[var(--text-tertiary)]"><Loader2 size={13} className="animate-spin" />Atualizando recorte</span>}</div>

    <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
      <Metric icon={<Music2 size={17} />} label="Escutas" value={formatNumber(report.listens)} detail={change === null ? "primeiro período comparável" : `${change >= 0 ? "+" : ""}${change.toFixed(0)}% versus período anterior`} tone="violet" />
      <Metric icon={<CalendarDays size={17} />} label="Dias ativos" value={formatNumber(report.activeDays)} detail={`${report.averageListensPerActiveDay.toFixed(1)} escutas por dia ativo`} tone="cyan" />
      <Metric icon={<Flame size={17} />} label="Sequência atual" value={`${report.currentStreakDays} dias`} detail={`recorde: ${report.longestStreakDays} dias consecutivos`} tone="amber" />
      <Metric icon={<Sparkles size={17} />} label="Escutas épicas" value={formatNumber(report.epicListens)} detail={report.knownDurationListens ? `${epicShare.toFixed(1)}% das faixas com duração` : "aguardando durações"} tone="pink" />
    </div>

    <div className="grid gap-6 xl:grid-cols-[minmax(0,1.55fr)_minmax(20rem,.85fr)]">
      <section className="min-w-0 overflow-hidden rounded-2xl border border-[var(--border-default)] bg-[var(--bg-surface)] p-5 sm:p-6"><SectionTitle icon={<TrendingUp size={18} />} title="Ritmo de escuta" subtitle="Dias ativos e intensidade no período escolhido." /><ListeningRhythmChart activity={chartActivity} totalDays={report.dailyActivity.length} /></section>
      <section className="rounded-2xl border border-[var(--border-default)] bg-[var(--bg-surface)] p-5 sm:p-6"><SectionTitle icon={<Trophy size={18} />} title="Momento de ouro" subtitle="Quando sua biblioteca fica mais ativa." /><div className="mt-6 space-y-4"><Highlight icon={<CalendarDays size={16} />} label="Dia mais intenso" value={report.peakDay ? formatDate(report.peakDay.date) : "—"} detail={report.peakDay ? `${formatNumber(report.peakDay.listens)} escutas` : ""} /><Highlight icon={<Clock3 size={16} />} label="Horário recorrente" value={report.peakHour ? `${String(report.peakHour.hour).padStart(2, "0")}:00 UTC` : "—"} detail={report.peakHour ? `${formatNumber(report.peakHour.listens)} escutas` : ""} /><Highlight icon={<TimeIcon label={report.favoriteTimeOfDay?.label} />} label="Faixa do dia" value={report.favoriteTimeOfDay?.label ?? "—"} detail={report.favoriteTimeOfDay ? `${formatNumber(report.favoriteTimeOfDay.listens)} escutas` : ""} /></div></section>
    </div>

    <div className="grid gap-6 lg:grid-cols-2">
      <section className="rounded-2xl border border-[var(--border-default)] bg-[var(--bg-surface)] p-5 sm:p-6"><SectionTitle icon={<Clock3 size={18} />} title="Relógio musical" subtitle="Distribuição das escutas por hora em UTC." /><HourChart report={report} /></section>
      <section className="rounded-2xl border border-[var(--border-default)] bg-[var(--bg-surface)] p-5 sm:p-6"><SectionTitle icon={<CalendarDays size={18} />} title="Semana sonora" subtitle="Em quais dias você costuma ouvir mais." /><WeekdayChart report={report} /></section>
    </div>

    <div className="grid gap-6 xl:grid-cols-[1.2fr_1fr_.9fr]">
      <RankedList icon={<Users size={18} />} title="Artistas que te acompanham" subtitle="Mais presentes neste período" items={report.topArtists.map((item) => ({ title: item.name, detail: `${formatNumber(item.listens)} escutas · ${formatHours(item.knownDurationMs / 60_000)} confirmados` }))} />
      <RankedList icon={<Album size={18} />} title="Álbuns de referência" subtitle="Os lançamentos mais recorrentes" items={report.topAlbums.map((item) => ({ title: item.name, detail: `${item.artist} · ${formatNumber(item.listens)} escutas` }))} />
      <section className="rounded-2xl border border-[var(--border-default)] bg-[var(--bg-surface)] p-5 sm:p-6"><SectionTitle icon={<Tag size={18} />} title="Assinatura sonora" subtitle="Tags vindas do MusicBrainz" /><div className="mt-5 flex flex-wrap gap-2">{report.topTags.length ? report.topTags.map((tag, index) => <span key={tag.name} className="rounded-full border border-violet-400/20 bg-violet-500/10 px-2.5 py-1.5 text-xs text-violet-100" style={{ opacity: Math.max(.5, 1 - index * .04) }}>{tag.name}<b className="ml-1.5 font-stat text-violet-300">{tag.listens}</b></span>) : <p className="text-sm leading-relaxed text-[var(--text-secondary)]">As tags aparecerão à medida que o catálogo MusicBrainz for enriquecido.</p>}</div></section>
    </div>

    <section className="grid gap-3 rounded-2xl border border-[var(--border-default)] bg-[linear-gradient(135deg,rgba(34,211,238,.08),transparent)] p-5 sm:grid-cols-3 sm:p-6"><Summary icon={<LibraryBig size={18} />} label="Diversidade" value={`${formatNumber(report.uniqueTracks)} faixas`} detail={`${formatNumber(report.uniqueArtists)} artistas e ${formatNumber(report.uniqueAlbums)} álbuns`} /><Summary icon={<Disc3 size={18} />} label="Tempo confirmado" value={formatHours(report.totalKnownDurationMs / 60_000)} detail={`${durationCoverage.toFixed(1)}% das escutas possuem duração`} /><Summary icon={<Music2 size={18} />} label="Período importado" value={report.firstListenAt ? formatDate(report.firstListenAt) : "—"} detail={report.latestListenAt ? `até ${formatDate(report.latestListenAt)}` : ""} /></section>
  </section>;
}

function SectionTitle({ icon, title, subtitle }: { icon: ReactNode; title: string; subtitle: string }) { return <div><div className="flex items-center gap-2 text-[var(--text-accent)]">{icon}<h2 className="font-display text-lg font-bold tracking-wide text-[var(--text-primary)]">{title}</h2></div><p className="mt-1 text-xs leading-relaxed text-[var(--text-secondary)]">{subtitle}</p></div>; }
function Metric({ icon, label, value, detail, tone }: { icon: ReactNode; label: string; value: string; detail: string; tone: "violet" | "cyan" | "amber" | "pink" }) { const colors = { violet: "bg-violet-500/12 text-violet-200", cyan: "bg-cyan-400/10 text-cyan-200", amber: "bg-amber-400/10 text-amber-200", pink: "bg-pink-500/10 text-pink-200" }; return <article className="rounded-2xl border border-[var(--border-default)] bg-[var(--bg-surface)] p-4"><span className={`flex h-9 w-9 items-center justify-center rounded-xl ${colors[tone]}`}>{icon}</span><p className="mt-4 text-[0.68rem] font-semibold uppercase tracking-[0.1em] text-[var(--text-tertiary)]">{label}</p><p className="mt-1 font-stat text-2xl font-bold text-[var(--text-primary)]">{value}</p><p className="mt-1 text-xs text-[var(--text-secondary)]">{detail}</p></article>; }
function Highlight({ icon, label, value, detail }: { icon: ReactNode; label: string; value: string; detail: string }) { return <div className="flex items-center gap-3 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-elevated)] p-3"><span className="text-[var(--text-accent)]">{icon}</span><div className="min-w-0"><p className="text-xs text-[var(--text-tertiary)]">{label}</p><p className="truncate font-semibold text-[var(--text-primary)]">{value}</p><p className="text-xs text-[var(--text-secondary)]">{detail}</p></div></div>; }
function TimeIcon({ label }: { label?: string }) { return label === "Madrugada" ? <Moon size={16} /> : label === "Manhã" ? <Sunrise size={16} /> : label === "Tarde" ? <Sunset size={16} /> : <Moon size={16} />; }
type DailyActivity = ListeningReport["dailyActivity"][number];
type ChartActivity = DailyActivity & { endDate: string };
function compactDailyActivity(activity: DailyActivity[], maximumColumns = 90): ChartActivity[] {
  if (activity.length <= maximumColumns) return activity.map((item) => ({ ...item, endDate: item.date }));
  const bucketSize = Math.ceil(activity.length / maximumColumns);
  const compacted: ChartActivity[] = [];
  for (let index = 0; index < activity.length; index += bucketSize) {
    const bucket = activity.slice(index, index + bucketSize);
    const first = bucket[0]!;
    compacted.push({
      date: first.date,
      endDate: bucket.at(-1)!.date,
      listens: bucket.reduce((total, item) => total + item.listens, 0),
      epicListens: bucket.reduce((total, item) => total + item.epicListens, 0),
    });
  }
  return compacted;
}
function ListeningRhythmChart({ activity, totalDays }: { activity: ChartActivity[]; totalDays: number }) {
  const peak = Math.max(...activity.map((item) => item.listens), 1);
  const grouped = activity.length !== totalDays;
  return <><div className="mt-6 h-44 overflow-hidden rounded-xl border border-[var(--border-subtle)] bg-[linear-gradient(180deg,rgba(124,58,237,.08),transparent)] p-3"><div className={`grid h-full min-w-0 items-end ${activity.length > 31 ? "gap-px" : "gap-1"}`} style={{ gridTemplateColumns: `repeat(${activity.length}, minmax(0, 1fr))` }}>{activity.map((item) => {
    const label = item.date === item.endDate ? formatDate(item.date) : `${formatDate(item.date)} — ${formatDate(item.endDate)}`;
    return <div key={`${item.date}-${item.endDate}`} className="group flex h-full min-w-0 items-end"><div title={`${label}: ${formatNumber(item.listens)} escutas${item.epicListens ? ` · ${formatNumber(item.epicListens)} épicas` : ""}`} aria-label={`${label}: ${formatNumber(item.listens)} escutas`} className="w-full min-w-0 cursor-default rounded-t-sm bg-gradient-to-t from-violet-600 to-cyan-300 transition-[filter,height] duration-500 group-hover:brightness-125" style={{ height: `${Math.max(3, (item.listens / peak) * 100)}%` }} /></div>;
  })}</div></div><div className="mt-3 flex items-center justify-between gap-3 text-xs text-[var(--text-tertiary)]"><span className="truncate">{activity[0] ? formatDate(activity[0].date) : "—"}</span><span className="text-center">{grouped ? `${totalDays} dias resumidos em ${activity.length} colunas` : `${activity.length} dias`}</span><span className="truncate text-right">{activity.at(-1) ? formatDate(activity.at(-1)!.endDate) : "—"}</span></div></>;
}
function HourChart({ report }: { report: ListeningReport }) { const max = Math.max(...report.hourlyActivity.map((item) => item.listens), 1); return <div className="mt-6"><div className="flex h-32 items-end gap-1">{report.hourlyActivity.map((item) => <div key={item.hour} className="group flex h-full flex-1 items-end"><div title={`${String(item.hour).padStart(2, "0")}:00 · ${item.listens} escutas`} className="w-full cursor-default rounded-t-sm bg-gradient-to-t from-violet-700 to-cyan-300 transition group-hover:brightness-125" style={{ height: `${Math.max(2, item.listens / max * 100)}%` }} /></div>)}</div><div className="mt-2 flex justify-between font-stat text-[0.62rem] text-[var(--text-tertiary)]"><span>00h</span><span>06h</span><span>12h</span><span>18h</span><span>23h</span></div></div>; }
function WeekdayChart({ report }: { report: ListeningReport }) { const max = Math.max(...report.weekdayActivity.map((item) => item.listens), 1); return <div className="mt-6 space-y-3">{report.weekdayActivity.map((item) => <div key={item.weekday} className="grid grid-cols-[2.25rem_1fr_auto] items-center gap-3"><span className="text-xs text-[var(--text-secondary)]">{item.label}</span><div className="h-2.5 overflow-hidden rounded-full bg-[var(--bg-elevated)]"><div className="h-full rounded-full bg-gradient-to-r from-violet-600 to-cyan-300" style={{ width: `${item.listens / max * 100}%` }} /></div><span className="font-stat text-xs text-[var(--text-primary)]">{formatNumber(item.listens)}</span></div>)}</div>; }
function RankedList({ icon, title, subtitle, items }: { icon: ReactNode; title: string; subtitle: string; items: Array<{ title: string; detail: string }> }) { return <section className="rounded-2xl border border-[var(--border-default)] bg-[var(--bg-surface)] p-5 sm:p-6"><SectionTitle icon={icon} title={title} subtitle={subtitle} /><ol className="mt-5 space-y-2.5">{items.length ? items.map((item, index) => <li key={`${item.title}-${index}`} className="flex items-center gap-3 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-elevated)] p-3"><span className="font-stat text-lg font-bold text-[var(--text-accent)]">{index + 1}</span><div className="min-w-0"><p className="truncate text-sm font-semibold text-[var(--text-primary)]">{item.title}</p><p className="truncate text-xs text-[var(--text-secondary)]">{item.detail}</p></div></li>) : <li className="text-sm text-[var(--text-secondary)]">Ainda não há dados suficientes neste período.</li>}</ol></section>; }
function Summary({ icon, label, value, detail }: { icon: ReactNode; label: string; value: string; detail: string }) { return <div className="flex gap-3"><span className="mt-0.5 text-[var(--text-accent)]">{icon}</span><div><p className="text-xs text-[var(--text-secondary)]">{label}</p><p className="mt-0.5 font-semibold text-[var(--text-primary)]">{value}</p><p className="mt-0.5 text-xs text-[var(--text-tertiary)]">{detail}</p></div></div>; }
function ReportSkeleton() { return <div className="mt-7 space-y-6"><div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">{Array.from({ length: 4 }).map((_, index) => <div key={index} className="skeleton h-40 rounded-2xl" />)}</div><div className="grid gap-6 lg:grid-cols-2"><div className="skeleton h-80 rounded-2xl" /><div className="skeleton h-80 rounded-2xl" /></div></div>; }
function ErrorState() { return <div className="mt-7 rounded-2xl border border-red-500/25 bg-red-500/5 p-8 text-center text-sm text-red-200">Não foi possível calcular este relatório agora. Tente atualizar a página.</div>; }
function EmptyState() { return <div className="mt-7 rounded-2xl border border-dashed border-[var(--border-default)] p-12 text-center"><Disc3 className="mx-auto text-[var(--text-tertiary)]" size={30} /><p className="mt-3 font-semibold text-[var(--text-primary)]">Ainda não há escutas importadas</p><Link href="/sources" className="mt-3 inline-flex cursor-pointer text-sm font-semibold text-[var(--text-accent)]">Importar histórico ListenBrainz</Link></div>; }
