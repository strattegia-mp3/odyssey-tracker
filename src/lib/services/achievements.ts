import "server-only";

import prisma from "@/lib/prisma";
import type { AchievementData, OdysseyAchievement } from "@/types";

const EPIC_DURATION_MS = 8 * 60 * 1000;
const DAY_MS = 86_400_000;

type Definition = Omit<OdysseyAchievement, "progress" | "unlocked"> & { metric: "listens" | "streak" | "artists" | "tracks" | "epicTracks" | "metadata" | "tags" };

const definitions: Definition[] = [
  { id: "first-note", title: "Primeira nota", description: "Registre sua primeira escuta no Odyssey.", category: "journey", icon: "spark", target: 1, rarity: "common", metric: "listens" },
  { id: "hundred-listens", title: "Cem ecos", description: "Alcance 100 escutas importadas.", category: "journey", icon: "disc", target: 100, rarity: "common", metric: "listens" },
  { id: "thousand-listens", title: "Mil histórias", description: "Alcance 1.000 escutas importadas.", category: "journey", icon: "disc", target: 1_000, rarity: "rare", metric: "listens" },
  { id: "ten-thousand-listens", title: "Cronista sonoro", description: "Alcance 10.000 escutas importadas.", category: "journey", icon: "trophy", target: 10_000, rarity: "epic", metric: "listens" },
  { id: "seven-day-streak", title: "Ritual semanal", description: "Ouça música em 7 dias consecutivos.", category: "consistency", icon: "flame", target: 7, rarity: "common", metric: "streak" },
  { id: "thirty-day-streak", title: "Chama persistente", description: "Construa uma sequência de 30 dias.", category: "consistency", icon: "flame", target: 30, rarity: "rare", metric: "streak" },
  { id: "hundred-day-streak", title: "Órbita perfeita", description: "Construa uma sequência de 100 dias.", category: "consistency", icon: "trophy", target: 100, rarity: "legendary", metric: "streak" },
  { id: "many-artists", title: "Mapa de constelações", description: "Descubra 25 artistas diferentes.", category: "discovery", icon: "compass", target: 25, rarity: "common", metric: "artists" },
  { id: "many-tracks", title: "Colecionador de faixas", description: "Encontre 100 faixas únicas.", category: "discovery", icon: "compass", target: 100, rarity: "rare", metric: "tracks" },
  { id: "first-epic", title: "Além dos oito", description: "Encontre sua primeira faixa épica de 8+ minutos.", category: "epic", icon: "spark", target: 1, rarity: "rare", metric: "epicTracks" },
  { id: "epic-library", title: "Biblioteca épica", description: "Reúna 25 faixas épicas na sua coleção.", category: "epic", icon: "trophy", target: 25, rarity: "legendary", metric: "epicTracks" },
  { id: "catalogue-keeper", title: "Guardião do catálogo", description: "Enriqueça 50 faixas com dados do MusicBrainz.", category: "catalog", icon: "database", target: 50, rarity: "epic", metric: "metadata" },
  { id: "genre-cartographer", title: "Cartógrafo de gêneros", description: "Descubra 10 tags musicais na sua biblioteca.", category: "catalog", icon: "database", target: 10, rarity: "rare", metric: "tags" },
];

function dayKey(date: Date) { return date.toISOString().slice(0, 10); }

function longestStreak(days: Set<string>) {
  const sorted = [...days].sort();
  let longest = 0;
  let running = 0;
  let previous: Date | null = null;
  for (const value of sorted) {
    const current = new Date(`${value}T00:00:00Z`);
    running = previous && current.getTime() - previous.getTime() === DAY_MS ? running + 1 : 1;
    longest = Math.max(longest, running);
    previous = current;
  }
  return longest;
}

export async function buildAchievementData(userId: string): Promise<AchievementData> {
  const listens = await prisma.listenBrainzListen.findMany({
    where: { userId },
    select: {
      listenedAt: true,
      trackName: true,
      artistName: true,
      recordingMbid: true,
      durationMs: true,
      musicMetadata: { select: { status: true, recordingMbid: true, title: true, artistName: true, durationMs: true, tags: true } },
    },
  });

  const tracks = new Set<string>();
  const artists = new Set<string>();
  const epicTracks = new Set<string>();
  const metadataTracks = new Set<string>();
  const tags = new Set<string>();
  const days = new Set<string>();
  for (const listen of listens) {
    const metadata = listen.musicMetadata?.status === "RESOLVED" ? listen.musicMetadata : null;
    const title = metadata?.title ?? listen.trackName;
    const artist = metadata?.artistName ?? listen.artistName;
    const key = metadata?.recordingMbid ?? listen.recordingMbid ?? `${artist}\u0000${title}`;
    const duration = listen.durationMs ?? metadata?.durationMs ?? 0;
    tracks.add(key);
    artists.add(artist);
    days.add(dayKey(listen.listenedAt));
    if (duration >= EPIC_DURATION_MS) epicTracks.add(key);
    if (metadata) {
      metadataTracks.add(key);
      for (const tag of metadata.tags) tags.add(tag);
    }
  }
  const metrics = {
    listens: listens.length,
    streak: longestStreak(days),
    artists: artists.size,
    tracks: tracks.size,
    epicTracks: epicTracks.size,
    metadata: metadataTracks.size,
    tags: tags.size,
  };
  const achievements = definitions.map(({ metric, ...definition }) => {
    const progress = metrics[metric];
    return { ...definition, progress, unlocked: progress >= definition.target };
  });
  const unlockedCount = achievements.filter((achievement) => achievement.unlocked).length;
  const nextAchievement = achievements
    .filter((achievement) => !achievement.unlocked)
    .sort((a, b) => (a.target - a.progress) / a.target - (b.target - b.progress) / b.target)[0] ?? null;
  const epicScore = Math.min(100, Math.round(unlockedCount / achievements.length * 100));
  return { achievements, summary: { unlockedCount, totalCount: achievements.length, epicScore, nextAchievement } };
}

