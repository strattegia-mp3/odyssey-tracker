import "server-only";

import prisma from "@/lib/prisma";
import type { ListeningReport, ListeningReportPeriod } from "@/types";

const EPIC_DURATION_MS = 8 * 60 * 1000;
const DAY_MS = 86_400_000;

const periodDays: Record<Exclude<ListeningReportPeriod, "all">, number> = {
  "30d": 30,
  "90d": 90,
  year: 365,
};

const periodLabels: Record<ListeningReportPeriod, string> = {
  "30d": "Últimos 30 dias",
  "90d": "Últimos 90 dias",
  year: "Últimos 12 meses",
  all: "Toda a história importada",
};

type ReportEvent = {
  listenedAt: Date;
  trackName: string;
  artistName: string;
  releaseName: string | null;
  recordingMbid: string | null;
  durationMs: number | null;
  musicMetadata: {
    status: "PENDING" | "RESOLVED" | "NO_MATCH" | "ERROR";
    recordingMbid: string | null;
    title: string;
    artistName: string;
    albumName: string | null;
    durationMs: number | null;
    tags: string[];
  } | null;
};

function isoDay(date: Date) {
  return date.toISOString().slice(0, 10);
}

function durationOf(event: ReportEvent) {
  return event.durationMs ?? (event.musicMetadata?.status === "RESOLVED" ? event.musicMetadata.durationMs : null) ?? 0;
}

function daysBetween(start: Date, end: Date) {
  return Math.floor((Date.UTC(end.getUTCFullYear(), end.getUTCMonth(), end.getUTCDate()) - Date.UTC(start.getUTCFullYear(), start.getUTCMonth(), start.getUTCDate())) / DAY_MS);
}

export async function buildListeningReport(userId: string, period: ListeningReportPeriod): Promise<ListeningReport> {
  const events = await prisma.listenBrainzListen.findMany({
    where: { userId },
    select: {
      listenedAt: true,
      trackName: true,
      artistName: true,
      releaseName: true,
      recordingMbid: true,
      durationMs: true,
      musicMetadata: {
        select: { status: true, recordingMbid: true, title: true, artistName: true, albumName: true, durationMs: true, tags: true },
      },
    },
    orderBy: { listenedAt: "desc" },
  });

  const empty: ListeningReport = {
    period, periodLabel: periodLabels[period], firstListenAt: null, latestListenAt: null,
    listens: 0, previousPeriodListens: null, activeDays: 0, uniqueTracks: 0, uniqueArtists: 0, uniqueAlbums: 0,
    knownDurationListens: 0, totalKnownDurationMs: 0, epicListens: 0, longestStreakDays: 0, currentStreakDays: 0,
    averageListensPerActiveDay: 0, peakDay: null, peakHour: null, favoriteTimeOfDay: null,
    dailyActivity: [], hourlyActivity: Array.from({ length: 24 }, (_, hour) => ({ hour, listens: 0 })),
    weekdayActivity: ["Dom", "Seg", "Ter", "Qua", "Qui", "Sex", "Sáb"].map((label, weekday) => ({ weekday, label, listens: 0 })),
    topArtists: [], topAlbums: [], topTags: [],
  };
  if (events.length === 0) return empty;

  const latest = events[0]!.listenedAt;
  const first = events.at(-1)!.listenedAt;
  const rangeDays = period === "all" ? null : periodDays[period];
  const periodStart = rangeDays === null ? null : new Date(latest.getTime() - (rangeDays - 1) * DAY_MS);
  const selected = periodStart ? events.filter((event) => event.listenedAt >= periodStart) : events;
  const previousPeriod = periodStart && rangeDays
    ? events.filter((event) => event.listenedAt < periodStart && event.listenedAt >= new Date(periodStart.getTime() - rangeDays * DAY_MS)).length
    : null;

  const days = new Map<string, { listens: number; epicListens: number }>();
  const allDays = new Set(events.map((event) => isoDay(event.listenedAt)));
  const hours = Array.from({ length: 24 }, (_, hour) => ({ hour, listens: 0 }));
  const weekdays = ["Dom", "Seg", "Ter", "Qua", "Qui", "Sex", "Sáb"].map((label, weekday) => ({ weekday, label, listens: 0 }));
  const artists = new Map<string, { listens: number; knownDurationMs: number }>();
  const albums = new Map<string, { name: string; artist: string; listens: number }>();
  const tags = new Map<string, number>();
  const tracks = new Set<string>();
  const uniqueArtists = new Set<string>();
  const uniqueAlbums = new Set<string>();
  let knownDurationListens = 0;
  let totalKnownDurationMs = 0;
  let epicListens = 0;

  for (const event of selected) {
    const metadata = event.musicMetadata?.status === "RESOLVED" ? event.musicMetadata : null;
    const title = metadata?.title ?? event.trackName;
    const artist = metadata?.artistName ?? event.artistName;
    const album = metadata?.albumName ?? event.releaseName;
    const duration = durationOf(event);
    const day = isoDay(event.listenedAt);
    const dayStats = days.get(day) ?? { listens: 0, epicListens: 0 };
    dayStats.listens += 1;
    if (duration >= EPIC_DURATION_MS) { dayStats.epicListens += 1; epicListens += 1; }
    days.set(day, dayStats);
    hours[event.listenedAt.getUTCHours()]!.listens += 1;
    weekdays[event.listenedAt.getUTCDay()]!.listens += 1;
    tracks.add(metadata?.title && metadata?.artistName ? `${metadata.recordingMbid ?? ""}:${artist}:${title}` : `${event.recordingMbid ?? ""}:${artist}:${title}`);
    uniqueArtists.add(artist);
    if (album) uniqueAlbums.add(`${artist}:${album}`);
    const artistStats = artists.get(artist) ?? { listens: 0, knownDurationMs: 0 };
    artistStats.listens += 1; artistStats.knownDurationMs += duration; artists.set(artist, artistStats);
    if (album) {
      const key = `${artist}:${album}`;
      const albumStats = albums.get(key) ?? { name: album, artist, listens: 0 };
      albumStats.listens += 1; albums.set(key, albumStats);
    }
    for (const tag of metadata?.tags ?? []) tags.set(tag, (tags.get(tag) ?? 0) + 1);
    if (duration > 0) { knownDurationListens += 1; totalKnownDurationMs += duration; }
  }

  const sortedAllDays = [...allDays].sort();
  let longestStreakDays = 0;
  let runningStreak = 0;
  let previous: Date | null = null;
  for (const date of sortedAllDays) {
    const current = new Date(`${date}T00:00:00Z`);
    runningStreak = previous && daysBetween(previous, current) === 1 ? runningStreak + 1 : 1;
    longestStreakDays = Math.max(longestStreakDays, runningStreak);
    previous = current;
  }
  let currentStreakDays = 0;
  let cursor = new Date(`${isoDay(latest)}T00:00:00Z`);
  while (allDays.has(isoDay(cursor))) {
    currentStreakDays += 1;
    cursor = new Date(cursor.getTime() - DAY_MS);
  }

  const peakDayEntry = [...days.entries()].sort(([, a], [, b]) => b.listens - a.listens)[0];
  const peakHour = [...hours].sort((a, b) => b.listens - a.listens)[0] ?? null;
  const timeBlocks = [
    { label: "Madrugada", listens: hours.slice(0, 6).reduce((sum, item) => sum + item.listens, 0) },
    { label: "Manhã", listens: hours.slice(6, 12).reduce((sum, item) => sum + item.listens, 0) },
    { label: "Tarde", listens: hours.slice(12, 18).reduce((sum, item) => sum + item.listens, 0) },
    { label: "Noite", listens: hours.slice(18, 24).reduce((sum, item) => sum + item.listens, 0) },
  ].sort((a, b) => b.listens - a.listens)[0] ?? null;

  return {
    period, periodLabel: periodLabels[period], firstListenAt: first.toISOString(), latestListenAt: latest.toISOString(),
    listens: selected.length, previousPeriodListens: previousPeriod, activeDays: days.size,
    uniqueTracks: tracks.size, uniqueArtists: uniqueArtists.size, uniqueAlbums: uniqueAlbums.size,
    knownDurationListens, totalKnownDurationMs, epicListens, longestStreakDays, currentStreakDays,
    averageListensPerActiveDay: days.size ? selected.length / days.size : 0,
    peakDay: peakDayEntry ? { date: peakDayEntry[0], listens: peakDayEntry[1].listens } : null,
    peakHour: peakHour ? { hour: peakHour.hour, listens: peakHour.listens } : null,
    favoriteTimeOfDay: timeBlocks,
    dailyActivity: [...days.entries()].sort(([a], [b]) => a.localeCompare(b)).map(([date, activity]) => ({ date, ...activity })),
    hourlyActivity: hours,
    weekdayActivity: weekdays,
    topArtists: [...artists.entries()].sort(([, a], [, b]) => b.listens - a.listens).slice(0, 5).map(([name, stats]) => ({ name, ...stats })),
    topAlbums: [...albums.values()].sort((a, b) => b.listens - a.listens).slice(0, 5),
    topTags: [...tags.entries()].sort(([, a], [, b]) => b - a).slice(0, 12).map(([name, listens]) => ({ name, listens })),
  };
}
