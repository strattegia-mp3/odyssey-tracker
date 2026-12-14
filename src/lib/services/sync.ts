// =============================================================================
// ODYSSEY TRACKER — SYNC SERVICE v5
//
// Arquitetura nova — Last.fm como fonte primária de faixas épicas:
//
//   ANTES: Spotify (150 top tracks) → filtrar épicas → enriquecer com Last.fm
//   AGORA: Last.fm (todas faixas únicas, filtradas por duration>=8min) →
//          Spotify como fallback de metadados (imagens, URLs)
//
// Por que isso resolve o problema de 183k scrobbles:
//   • user.getTopTracks retorna faixas ÚNICAS (não os 183k scrobbles)
//   • Um perfil típico tem 5k–25k faixas únicas
//   • Com pages de 1000, são ~5–25 requests (muito viável)
//   • Já vem com duration (segundos) e playcount — filtramos localmente
//   • Sem depender do limite de 150 do Spotify
//
// Timeline:
//   • Busca recentTracks mês a mês (12 meses) com paginação interna
//   • Cada scrobble tem timestamp — agregamos por dia no servidor
//   • Resultado: dados reais de atividade diária para o gráfico
// =============================================================================

import prisma from "@/lib/prisma";
import {
  getTopTracks,
  getTopArtists,
  getRecentlyPlayed,
  formatDuration,
  getBestImage,
} from "@/lib/services/spotify";
import {
  getLastFmAllEpicTracks,
  getLastFmTopArtists,
  getLastFmActivityByMonth,
  type EpicTrackResult,
} from "@/lib/services/lastfm";
import { EPIC_TRACK_THRESHOLD_MS } from "@/types";
import type { DashboardData, Track, Artist, OdysseyStats } from "@/types";

// ---------------------------------------------------------------------------
// Helper: normaliza nome para matching Spotify ↔ Last.fm
// ---------------------------------------------------------------------------

function cleanName(name: string): string {
  if (!name) return "";
  return name
    .toLowerCase()
    .replace(
      /\s*[-[(].*(remaster|live|edit|mix|version|deluxe|bonus|radio).*[\])]/gi,
      "",
    )
    .replace(/&/g, "and")
    .replace(/^the\s+/g, "")
    .replace(/[^a-z0-9]/g, "");
}

// ---------------------------------------------------------------------------
// syncUserData — entry point
// ---------------------------------------------------------------------------

// ---------------------------------------------------------------------------
// Tipo de evento de progresso — emitido durante o sync para alimentar o
// stream SSE consumido pelo cliente. Cada fase do sync chama onProgress()
// com uma mensagem legível e, quando aplicável, contadores específicos.
// ---------------------------------------------------------------------------

export interface SyncProgressEvent {
  phase:
    | "spotify"
    | "lastfm_tracks"
    | "lastfm_artists"
    | "lastfm_timeline"
    | "saving"
    | "done";
  message: string;
  /** Faixas épicas encontradas até o momento (apenas na fase lastfm_tracks) */
  epicFound?: number;
  /** Total de faixas únicas escaneadas até o momento */
  scanned?: number;
  /** Total estimado de faixas únicas a escanear */
  totalToScan?: number;
}

export type SyncProgressCallback = (event: SyncProgressEvent) => void;

export async function syncUserData(
  userId: string,
  spotifyAccessToken: string,
  lastFmUsername: string | null,
  onProgress?: SyncProgressCallback,
): Promise<{ tracksProcessed: number; error?: string }> {
  const emit = (event: SyncProgressEvent) => onProgress?.(event);

  const syncLog = await prisma.syncLog.create({
    data: {
      userId,
      source: lastFmUsername ? "COMBINED" : "SPOTIFY",
      status: "RUNNING",
    },
  });
  await prisma.user.update({
    where: { id: userId },
    data: { syncStatus: "SYNCING" },
  });

  let tracksProcessed = 0;

  try {
    // ── Fase 1: Dados do Spotify (em paralelo) ──────────────────────────────
    console.log("[Sync] Fase 1: buscando dados do Spotify...");
    emit({ phase: "spotify", message: "Buscando seus dados do Spotify..." });
    const [
      tracksLong,
      tracksMed,
      tracksShort,
      artistsLong,
      artistsMed,
      artistsShort,
      recentlyPlayed,
    ] = await Promise.all([
      getTopTracks(spotifyAccessToken, "long_term", 50).catch(() => ({
        items: [],
      })),
      getTopTracks(spotifyAccessToken, "medium_term", 50).catch(() => ({
        items: [],
      })),
      getTopTracks(spotifyAccessToken, "short_term", 50).catch(() => ({
        items: [],
      })),
      getTopArtists(spotifyAccessToken, "long_term", 50).catch(() => ({
        items: [],
      })),
      getTopArtists(spotifyAccessToken, "medium_term", 50).catch(() => ({
        items: [],
      })),
      getTopArtists(spotifyAccessToken, "short_term", 50).catch(() => ({
        items: [],
      })),
      getRecentlyPlayed(spotifyAccessToken, 50).catch(() => ({ items: [] })),
    ]);

    // Deduplicar Spotify
    const artistsMap = new Map<string, (typeof artistsLong.items)[number]>();
    [...artistsLong.items, ...artistsMed.items, ...artistsShort.items].forEach(
      (a) => {
        if (a?.id) artistsMap.set(a.id, a);
      },
    );
    const sTopArtists = Array.from(artistsMap.values());

    const spTracksMap = new Map<string, (typeof tracksLong.items)[number]>();
    [...tracksLong.items, ...tracksMed.items, ...tracksShort.items].forEach(
      (t) => {
        if (t?.id && !t.is_local) spTracksMap.set(t.id, t);
      },
    );
    recentlyPlayed?.items?.forEach((item) => {
      const t = item.track;
      if (t?.id && !t.is_local) spTracksMap.set(t.id, t);
    });

    console.log(
      `[Sync] Spotify: ${spTracksMap.size} tracks, ${sTopArtists.length} artists`,
    );

    // ── Fase 2: Last.fm — faixas épicas + artistas + timeline ──────────────
    let lastFmEpicTracks: EpicTrackResult[] = [];
    let lastFmArtists: Awaited<ReturnType<typeof getLastFmTopArtists>> = [];

    if (lastFmUsername) {
      console.log(
        `[Sync] Fase 2: buscando faixas épicas do Last.fm para ${lastFmUsername}...`,
      );
      emit({ phase: "lastfm_tracks", message: "Conectando ao Last.fm..." });

      // Busca faixas épicas e artistas em paralelo
      [lastFmEpicTracks, lastFmArtists] = await Promise.all([
        getLastFmAllEpicTracks(
          lastFmUsername,
          "overall",
          (fetched, epicFound, total) => {
            console.log(
              `[Last.fm] ${fetched}/${total} faixas scaneadas, ${epicFound} épicas encontradas`,
            );
            emit({
              phase: "lastfm_tracks",
              message: `Escaneando seu histórico do Last.fm...`,
              scanned: fetched,
              totalToScan: total,
              epicFound,
            });
          },
        ).catch((e) => {
          console.error("[Last.fm] Erro em epic tracks:", e);
          return [];
        }),
        getLastFmTopArtists({ username: lastFmUsername, limit: 1000 }).catch(
          () => [],
        ),
      ]);

      console.log(
        `[Sync] Last.fm: ${lastFmEpicTracks.length} faixas épicas, ${lastFmArtists.length} artistas`,
      );
    }

    // ── Fase 3: Upsert Artistas ─────────────────────────────────────────────
    console.log(
      `[Sync] Fase 3: upserting ${sTopArtists.length} artistas do Spotify...`,
    );
    emit({ phase: "saving", message: `Salvando ${sTopArtists.length} artistas...` });

    const lfmArtistMap = new Map<
      string,
      { playcount: number; url: string; mbid: string }
    >();
    for (const a of lastFmArtists) {
      lfmArtistMap.set(cleanName(a.name), {
        playcount: parseInt(a.playcount || "0", 10),
        url: a.url ?? "",
        mbid: a.mbid ?? "",
      });
    }

    for (const spotifyArtist of sTopArtists) {
      const lfm = lfmArtistMap.get(cleanName(spotifyArtist.name));
      await prisma.artist.upsert({
        where: { spotifyId: spotifyArtist.id },
        create: {
          spotifyId: spotifyArtist.id,
          name: spotifyArtist.name,
          imageUrl: getBestImage(spotifyArtist.images),
          genres: spotifyArtist.genres ?? [],
          popularity: spotifyArtist.popularity ?? 0,
          followers: spotifyArtist.followers?.total ?? 0,
          spotifyUrl: spotifyArtist.external_urls?.spotify ?? "",
          lastFmUrl: lfm?.url ?? null,
          lastFmMbid: lfm?.mbid ?? null,
        },
        update: {
          name: spotifyArtist.name,
          imageUrl: getBestImage(spotifyArtist.images),
          genres: spotifyArtist.genres ?? [],
          popularity: spotifyArtist.popularity ?? 0,
          followers: spotifyArtist.followers?.total ?? 0,
          lastFmUrl: lfm?.url ?? null,
        },
      });
    }

    // ── Fase 4: Upsert Faixas Épicas do Last.fm ─────────────────────────────
    // Índice de tracks do Spotify para enriquecer com dados de imagem
    const spTrackByCleanName = new Map<
      string,
      (typeof tracksLong.items)[number]
    >();
    for (const t of spTracksMap.values()) {
      const key = `${cleanName(t.name)}__${cleanName(t.artists[0]?.name ?? "")}`;
      spTrackByCleanName.set(key, t);
    }

    console.log(
      `[Sync] Fase 4: upserting ${lastFmEpicTracks.length} faixas épicas...`,
    );
    emit({
      phase: "saving",
      message: `Salvando suas faixas épicas...`,
      epicFound: lastFmEpicTracks.length,
    });

    // Também adicionar faixas épicas do Spotify que não estão no Last.fm
    // (para casos onde o Last.fm não tem o track registrado)
    const processedSpotifyIds = new Set<string>();
    const allEpicToProcess: Array<{
      source: "lastfm" | "spotify";
      lfm?: EpicTrackResult;
      spotify?: (typeof tracksLong.items)[number];
    }> = [];

    // Faixas do Last.fm (fonte primária)
    for (const lfmTrack of lastFmEpicTracks) {
      const key = `${cleanName(lfmTrack.name)}__${cleanName(lfmTrack.artist)}`;
      const spMatch = spTrackByCleanName.get(key);
      if (spMatch) processedSpotifyIds.add(spMatch.id);
      allEpicToProcess.push({
        source: "lastfm",
        lfm: lfmTrack,
        spotify: spMatch,
      });
    }

    // Faixas épicas do Spotify que não apareceram no Last.fm
    for (const spTrack of spTracksMap.values()) {
      if (processedSpotifyIds.has(spTrack.id)) continue;
      if (spTrack.duration_ms >= EPIC_TRACK_THRESHOLD_MS) {
        allEpicToProcess.push({ source: "spotify", spotify: spTrack });
      }
    }

    console.log(
      `[Sync] Total a processar: ${allEpicToProcess.length} faixas épicas`,
    );

    for (const item of allEpicToProcess) {
      const { lfm, spotify } = item;

      // Determinar metadados da faixa
      const title = lfm?.name ?? spotify?.name ?? "Unknown";
      const artistName = lfm?.artist ?? spotify?.artists[0]?.name ?? "Unknown";
      const playcount = lfm?.playcount ?? 1;
      const durationMs = lfm
        ? lfm.durationSec * 1000
        : (spotify?.duration_ms ?? 0);
      const isEpic = durationMs >= EPIC_TRACK_THRESHOLD_MS;
      const spotifyUrl = spotify?.external_urls?.spotify ?? "";
      const lastFmUrl = lfm?.url ?? null;

      if (!isEpic) continue; // garantia extra

      // Upsert Album (só se temos dados do Spotify)
      let albumId: string | undefined;
      if (spotify?.album?.id) {
        const album = await prisma.album.upsert({
          where: { spotifyId: spotify.album.id },
          create: {
            spotifyId: spotify.album.id,
            name: spotify.album.name,
            albumType: spotify.album.album_type,
            releaseDate: spotify.album.release_date,
            imageUrl: getBestImage(spotify.album.images),
            spotifyUrl: spotify.album.external_urls?.spotify ?? "",
          },
          update: { imageUrl: getBestImage(spotify.album.images) },
        });
        albumId = album.id;
      }

      // Upsert Artist (garantir que o artista principal existe)
      let dbArtistId: string | undefined;
      if (spotify?.artists[0]?.id) {
        let dbArtist = await prisma.artist.findUnique({
          where: { spotifyId: spotify.artists[0].id },
          select: { id: true },
        });
        if (!dbArtist) {
          dbArtist = await prisma.artist.create({
            data: {
              spotifyId: spotify.artists[0].id,
              name: spotify.artists[0].name,
              spotifyUrl: spotify.artists[0].external_urls?.spotify ?? "",
              genres: [],
            },
          });
        }
        dbArtistId = dbArtist.id;
      } else if (lfm) {
        // Artista só existe no Last.fm — criar/buscar por nome
        const existing = await prisma.artist.findFirst({
          where: { name: { equals: artistName, mode: "insensitive" } },
          select: { id: true },
        });
        if (existing) {
          dbArtistId = existing.id;
        } else {
          const created = await prisma.artist.create({
            data: {
              spotifyId: `lfm_${cleanName(artistName)}_${Date.now()}`,
              name: artistName,
              spotifyUrl: "",
              lastFmUrl: lfm.url,
              lastFmMbid: lfm.mbid || null,
              genres: [],
              imageUrl: lfm.imageUrl,
            },
          });
          dbArtistId = created.id;
        }
      }

      // Upsert Track
      const trackSpotifyId =
        spotify?.id ?? `lfm_${cleanName(title)}_${cleanName(artistName)}`;
      const track = await prisma.track.upsert({
        where: { spotifyId: trackSpotifyId },
        create: {
          spotifyId: trackSpotifyId,
          title,
          durationMs,
          isEpic: true,
          explicit: spotify?.explicit ?? false,
          popularity: spotify?.popularity ?? 0,
          previewUrl: spotify?.preview_url ?? null,
          spotifyUrl,
          lastFmUrl,
          albumId,
        },
        update: {
          durationMs,
          isEpic: true,
          lastFmUrl,
          popularity: spotify?.popularity ?? 0,
          previewUrl: spotify?.preview_url ?? null,
        },
      });

      // Vincular artista ao track
      if (dbArtistId) {
        await prisma.trackArtist.upsert({
          where: {
            trackId_artistId: { trackId: track.id, artistId: dbArtistId },
          },
          create: { trackId: track.id, artistId: dbArtistId, isPrimary: true },
          update: {},
        });
      }

      // Vincular artistas extras do Spotify
      if (spotify?.artists) {
        for (let i = 1; i < spotify.artists.length; i++) {
          const a = spotify.artists[i]!;
          if (!a.id) continue;
          let dbA = await prisma.artist.findUnique({
            where: { spotifyId: a.id },
            select: { id: true },
          });
          if (!dbA) {
            dbA = await prisma.artist.create({
              data: {
                spotifyId: a.id,
                name: a.name,
                spotifyUrl: a.external_urls?.spotify ?? "",
                genres: [],
              },
            });
          }
          await prisma.trackArtist.upsert({
            where: {
              trackId_artistId: { trackId: track.id, artistId: dbA.id },
            },
            create: { trackId: track.id, artistId: dbA.id, isPrimary: false },
            update: {},
          });
        }
      }

      // UserTrack — dados reais do Last.fm
      const estimatedTotalMs = BigInt(playcount) * BigInt(durationMs);
      await prisma.userTrack.upsert({
        where: { userId_trackId: { userId, trackId: track.id } },
        create: {
          userId,
          trackId: track.id,
          playCount: playcount,
          spotifyPlayCount: 0,
          lastFmPlayCount: playcount,
          totalListeningTimeMs: estimatedTotalMs,
          completedPlays: Math.floor(playcount * 0.9),
          lastPlayedAt: new Date(),
        },
        update: {
          lastFmPlayCount: playcount,
          playCount: playcount,
          totalListeningTimeMs: estimatedTotalMs,
          lastPlayedAt: new Date(),
        },
      });

      tracksProcessed++;
    }

    // ── Fase 5: UserArtist stats ─────────────────────────────────────────────
    console.log("[Sync] Fase 5: calculando stats de artistas...");
    emit({ phase: "saving", message: "Calculando estatísticas dos artistas..." });

    for (let i = 0; i < sTopArtists.length; i++) {
      const sa = sTopArtists[i]!;
      const lfm = lfmArtistMap.get(cleanName(sa.name));
      const lastFmPlays = lfm?.playcount ?? 0;

      const dbArtist = await prisma.artist.findUnique({
        where: { spotifyId: sa.id },
        select: { id: true },
      });
      if (!dbArtist) continue;

      const epicStats = await prisma.userTrack.aggregate({
        where: {
          userId,
          track: { isEpic: true, artists: { some: { artistId: dbArtist.id } } },
        },
        _sum: { playCount: true, totalListeningTimeMs: true },
      });

      await prisma.userArtist.upsert({
        where: { userId_artistId: { userId, artistId: dbArtist.id } },
        create: {
          userId,
          artistId: dbArtist.id,
          totalPlayCount: lastFmPlays || 1,
          epicPlayCount: epicStats._sum.playCount ?? 0,
          totalListeningTimeMs: BigInt(lastFmPlays) * BigInt(3 * 60 * 1000),
          epicListeningTimeMs: epicStats._sum.totalListeningTimeMs ?? BigInt(0),
          rank: i + 1,
        },
        update: {
          totalPlayCount: lastFmPlays || 1,
          epicPlayCount: epicStats._sum.playCount ?? 0,
          epicListeningTimeMs: epicStats._sum.totalListeningTimeMs ?? BigInt(0),
          rank: i + 1,
        },
      });
    }

    // ── Fase 6: Timeline — atividade diária real ─────────────────────────────
    console.log("[Sync] Fase 6: construindo timeline de atividade...");
    emit({ phase: "lastfm_timeline", message: "Construindo linha do tempo de atividade..." });

    // Fonte A: Spotify recently played (sempre disponível)
    const dayMap = new Map<
      string,
      {
        epicMin: number;
        totalMin: number;
        epicPlays: number;
        totalPlays: number;
      }
    >();

    for (const item of recentlyPlayed?.items ?? []) {
      if (!item.track?.id || !item.played_at) continue;
      const day = item.played_at.split("T")[0]!;
      const dMs = item.track.duration_ms;
      const isEpic = dMs >= EPIC_TRACK_THRESHOLD_MS;
      const mins = dMs / 60000;
      const ex = dayMap.get(day) ?? {
        epicMin: 0,
        totalMin: 0,
        epicPlays: 0,
        totalPlays: 0,
      };
      dayMap.set(day, {
        epicMin: ex.epicMin + (isEpic ? mins : 0),
        totalMin: ex.totalMin + mins,
        epicPlays: ex.epicPlays + (isEpic ? 1 : 0),
        totalPlays: ex.totalPlays + 1,
      });
    }

    // Fonte B: Last.fm — atividade por mês dos últimos 12 meses
    // Esta é a fonte principal para a timeline histórica
    if (lastFmUsername) {
      console.log("[Sync] Buscando atividade mensal do Last.fm (12 meses)...");
      const monthlyActivity = await getLastFmActivityByMonth(
        lastFmUsername,
        12,
        (month, total) => {
          console.log(`[Last.fm] Timeline: mês ${month}/${total}`);
          emit({
            phase: "lastfm_timeline",
            message: `Processando histórico mensal (${month}/${total})...`,
            scanned: month,
            totalToScan: total,
          });
        },
      ).catch((e) => {
        console.warn("[Sync] Timeline Last.fm falhou:", e);
        return [];
      });

      for (const day of monthlyActivity) {
        const ex = dayMap.get(day.date) ?? {
          epicMin: 0,
          totalMin: 0,
          epicPlays: 0,
          totalPlays: 0,
        };
        // Merge: somar ambas as fontes (evitando double-count do recently played)
        // Se o dia já existe (do Spotify recently played), manter o maior valor
        dayMap.set(day.date, {
          epicMin: Math.max(ex.epicMin, day.epicMinutes),
          totalMin: Math.max(ex.totalMin, day.totalMinutes),
          epicPlays: Math.max(ex.epicPlays, day.epicPlays),
          totalPlays: Math.max(ex.totalPlays, day.totalPlays),
        });
      }

      console.log(`[Sync] Timeline: ${dayMap.size} dias com atividade`);
    }

    // Persistir sessions
    for (const [date, data] of dayMap.entries()) {
      const sessionDate = new Date(`${date}T12:00:00Z`);
      if (isNaN(sessionDate.getTime())) continue;

      await prisma.listeningSession.upsert({
        where: { userId_date: { userId, date: sessionDate } },
        create: {
          userId,
          date: sessionDate,
          epicMinutes: Math.round(data.epicMin),
          totalMinutes: Math.round(data.totalMin),
          epicPlays: data.epicPlays,
          totalPlays: data.totalPlays,
        },
        update: {
          epicMinutes: Math.round(data.epicMin),
          totalMinutes: Math.round(data.totalMin),
          epicPlays: data.epicPlays,
          totalPlays: data.totalPlays,
        },
      });
    }

    // ── Finalizar ────────────────────────────────────────────────────────────
    await Promise.all([
      prisma.user.update({
        where: { id: userId },
        data: { lastSyncedAt: new Date(), syncStatus: "IDLE" },
      }),
      prisma.syncLog.update({
        where: { id: syncLog.id },
        data: { status: "SUCCESS", endedAt: new Date(), tracksProcessed },
      }),
    ]);

    console.log(
      `[Sync] ✓ Concluído! ${tracksProcessed} faixas épicas processadas, ${dayMap.size} dias de timeline`,
    );
    emit({
      phase: "done",
      message: `Concluído! ${tracksProcessed} faixas épicas encontradas.`,
      epicFound: tracksProcessed,
    });
    return { tracksProcessed };
  } catch (error) {
    const errMsg =
      error instanceof Error ? error.stack || error.message : "Unknown error";
    console.error("\n[SYNC CRITICAL ERROR]:\n", errMsg);
    await Promise.all([
      prisma.user.update({
        where: { id: userId },
        data: { syncStatus: "ERROR" },
      }),
      prisma.syncLog.update({
        where: { id: syncLog.id },
        data: { status: "FAILED", endedAt: new Date(), error: errMsg },
      }),
    ]).catch(() => {});
    return { tracksProcessed, error: errMsg };
  }
}

// ---------------------------------------------------------------------------
// buildDashboardData — lê do DB, sem chamadas externas
// ---------------------------------------------------------------------------

export async function buildDashboardData(
  userId: string,
): Promise<DashboardData> {
  const listenBrainzCount = await prisma.listenBrainzListen.count({ where: { userId } });
  if (listenBrainzCount > 0) return buildListenBrainzDashboardData(userId);
  const [epicTracksRaw, topArtistsRaw, timelineRaw, userRecord] =
    await Promise.all([
      // Top 10 faixas épicas por play count
      prisma.userTrack.findMany({
        where: { userId, track: { isEpic: true } },
        orderBy: { playCount: "desc" },
        take: 10,
        include: {
          track: {
            include: {
              album: true,
              artists: {
                include: { artist: true },
                where: { isPrimary: true },
                take: 1,
              },
            },
          },
        },
      }),

      // Top artistas com faixas épicas (epicPlayCount > 0)
      prisma.userArtist.findMany({
        where: { userId, epicPlayCount: { gt: 0 } },
        orderBy: { epicPlayCount: "desc" },
        take: 6,
        include: { artist: true },
      }),

      // 365 dias de atividade (filtragem temporal acontece no front)
      prisma.listeningSession.findMany({
        where: {
          userId,
          date: { gte: new Date(Date.now() - 365 * 24 * 60 * 60 * 1000) },
        },
        orderBy: { date: "asc" },
      }),

      prisma.user.findUnique({
        where: { id: userId },
        select: { lastSyncedAt: true },
      }),
    ]);

  // Stats agregadas de TODAS as faixas épicas (sem limite de take)
  const statsRaw = await prisma.userTrack.aggregate({
    where: { userId, track: { isEpic: true } },
    _sum: { playCount: true, totalListeningTimeMs: true, completedPlays: true },
    _count: { _all: true },
  });

  const totalEpicPlays = statsRaw._sum.playCount ?? 0;
  const totalEpicMs = Number(statsRaw._sum.totalListeningTimeMs ?? 0);
  const totalCompleted = statsRaw._sum.completedPlays ?? 0;
  const totalUniqueTracks = statsRaw._count._all;
  const avgEpicMs = totalUniqueTracks > 0 ? totalEpicMs / totalEpicPlays : 0;
  const completionRate =
    totalEpicPlays > 0 ? totalCompleted / totalEpicPlays : 0;
  const longestSession = timelineRaw.reduce(
    (max, s) => Math.max(max, s.epicMinutes * 60 * 1000),
    0,
  );
  const favoriteEpicArtist = topArtistsRaw[0]?.artist.name ?? null;

  const stats: OdysseyStats = {
    totalEpicListeningTimeMs: totalEpicMs,
    totalEpicTracksPlayed: totalEpicPlays,
    longestEpicSessionMs: longestSession,
    favoriteEpicArtist,
    averageEpicTrackLengthMs: avgEpicMs,
    epicCompletionRate: completionRate,
    lastSyncedAt: userRecord?.lastSyncedAt?.toISOString() ?? null,
  };

  const topEpicTracks: Track[] = epicTracksRaw.map((ut) => ({
    id: ut.track.id,
    title: ut.track.title,
    artist: ut.track.artists[0]?.artist.name ?? "Unknown",
    artistId: ut.track.artists[0]?.artist.id,
    album: ut.track.album?.name ?? "Unknown",
    albumId: ut.track.album?.id,
    albumArt: ut.track.album?.imageUrl ?? null,
    durationMs: ut.track.durationMs,
    durationFormatted: formatDuration(ut.track.durationMs),
    isEpic: ut.track.isEpic,
    playCount: ut.playCount,
    completedPlays: ut.completedPlays,
    totalTimeListenedMs: Number(ut.totalListeningTimeMs),
    lastPlayedAt: ut.lastPlayedAt?.toISOString() ?? null,
    spotifyUrl: ut.track.spotifyUrl,
    lastFmUrl: ut.track.lastFmUrl ?? undefined,
  }));

  const topArtists: Artist[] = topArtistsRaw.map((ua, i) => ({
    id: ua.artist.id,
    name: ua.artist.name,
    imageUrl: ua.artist.imageUrl,
    genres: ua.artist.genres,
    totalPlayCount: ua.totalPlayCount,
    totalEpicPlayCount: ua.epicPlayCount,
    totalListeningTimeMs: Number(ua.totalListeningTimeMs),
    epicListeningTimeMs: Number(ua.epicListeningTimeMs),
    spotifyUrl: ua.artist.spotifyUrl,
    lastFmUrl: ua.artist.lastFmUrl ?? undefined,
    rank: i + 1,
  }));

  // Timeline: passar todos os 365 dias — filtro temporal no front
  const timeline = timelineRaw.map((s) => ({
    date: s.date.toISOString().split("T")[0]!,
    epicMinutes: s.epicMinutes,
    totalMinutes: s.totalMinutes,
    epicPlays: s.epicPlays,
  }));

  return {
    stats,
    topEpicTracks,
    topArtists,
    recentEpicTracks: topEpicTracks.slice(0, 5),
    timeline,
    currentlyPlaying: null,
    dataSource: "legacy",
  };
}

// ---------------------------------------------------------------------------
// ListenBrainz dashboard — built exclusively from normalized listen events.
// A scrobble proves a listen happened, but not full completion; the UI must
// never infer completion data from it.
// ---------------------------------------------------------------------------

async function buildListenBrainzDashboardData(userId: string): Promise<DashboardData> {
  const [events, importState, sources] = await Promise.all([
    prisma.listenBrainzListen.findMany({
      where: { userId },
      orderBy: { listenedAt: "desc" },
      include: { musicMetadata: true },
    }),
    prisma.listenBrainzSource.aggregate({
      where: { userId },
      _max: { lastImportedAt: true },
      _sum: { historyScannedCount: true, totalListensEstimate: true },
    }),
    prisma.listenBrainzSource.findMany({
      where: { userId },
      select: { historyImportComplete: true },
    }),
  ]);
  const tracks = new Map<string, { title: string; artist: string; album: string; albumArt: string | null; durationMs: number; plays: number; totalMs: number; lastPlayedAt: Date; metadataSource: "RECORDING_MBID" | "TEXT_SEARCH" | null; metadataConfidence: number | null; releaseDate: string | null; tags: string[] }>();
  const artists = new Map<string, { plays: number; totalMs: number }>();
  const days = new Map<string, { epicMinutes: number; epicPlays: number; listenCount: number }>();
  const albums = new Set<string>();
  const albumStats = new Map<string, { name: string; artist: string; listens: number }>();
  const hours = new Map<number, number>();
  for (const event of events) {
    const metadata = event.musicMetadata?.status === "RESOLVED" ? event.musicMetadata : null;
    const durationMs = event.durationMs ?? metadata?.durationMs ?? 0;
    const title = metadata?.title ?? event.trackName;
    const artistName = metadata?.artistName ?? event.artistName;
    const albumName = metadata?.albumName ?? event.releaseName ?? "Single / unknown release";
    const trackKey = metadata?.recordingMbid ?? `${artistName}\u0000${title}`;
    const track = tracks.get(trackKey) ?? { title, artist: artistName, album: albumName, albumArt: metadata?.coverArtUrl ?? null, durationMs, plays: 0, totalMs: 0, lastPlayedAt: event.listenedAt, metadataSource: metadata?.source ?? null, metadataConfidence: metadata?.confidence ?? null, releaseDate: metadata?.releaseDate ?? null, tags: metadata?.tags ?? [] };
    track.durationMs = Math.max(track.durationMs, durationMs);
    track.plays += 1; track.totalMs += durationMs;
    if (event.listenedAt > track.lastPlayedAt) track.lastPlayedAt = event.listenedAt;
    tracks.set(trackKey, track);
    if (albumName.trim()) albums.add(albumName.trim());
    if (albumName.trim()) {
      const albumKey = `${artistName}\u0000${albumName.trim()}`;
      const album = albumStats.get(albumKey) ?? { name: albumName.trim(), artist: artistName, listens: 0 };
      album.listens += 1;
      albumStats.set(albumKey, album);
    }
    const hour = event.listenedAt.getUTCHours();
    hours.set(hour, (hours.get(hour) ?? 0) + 1);
    const artist = artists.get(artistName) ?? { plays: 0, totalMs: 0 };
    artist.plays += 1; artist.totalMs += durationMs; artists.set(artistName, artist);
    const date = event.listenedAt.toISOString().slice(0, 10);
    const day = days.get(date) ?? { epicMinutes: 0, epicPlays: 0, listenCount: 0 };
    if (durationMs >= EPIC_TRACK_THRESHOLD_MS) {
      day.epicMinutes += durationMs / 60_000;
      day.epicPlays += 1;
    }
    day.listenCount += 1;
    days.set(date, day);
  }
  const durationOf = (event: (typeof events)[number]) => event.durationMs ?? event.musicMetadata?.durationMs ?? 0;
  const epicEvents = events.filter((event) => durationOf(event) >= EPIC_TRACK_THRESHOLD_MS);
  const totalEpicMs = epicEvents.reduce((sum, event) => sum + durationOf(event), 0);
  const totalEpicPlays = epicEvents.length;
  const knownDurationEvents = events.filter((event) => durationOf(event) > 0);
  const rankedTracks = [...tracks.values()].sort((a, b) => b.plays - a.plays);
  const topEpicTracks: Track[] = rankedTracks.slice(0, 50).map((track, index) => ({ id: `listenbrainz-track-${index}`, title: track.title, artist: track.artist, album: track.album, albumArt: track.albumArt, durationMs: track.durationMs, durationFormatted: track.durationMs > 0 ? formatDuration(track.durationMs) : "—", isEpic: track.durationMs >= EPIC_TRACK_THRESHOLD_MS, playCount: track.plays, completedPlays: 0, totalTimeListenedMs: track.totalMs, lastPlayedAt: track.lastPlayedAt.toISOString(), metadataSource: track.metadataSource === "RECORDING_MBID" ? "recording_mbid" : track.metadataSource === "TEXT_SEARCH" ? "text_search" : null, metadataConfidence: track.metadataConfidence, releaseDate: track.releaseDate, tags: track.tags }));
  const topArtists: Artist[] = [...artists.entries()].sort(([, a], [, b]) => b.plays - a.plays).slice(0, 6).map(([name, artist], index) => ({ id: `listenbrainz-artist-${index}`, name, imageUrl: null, genres: [], totalPlayCount: artist.plays, totalEpicPlayCount: artist.plays, totalListeningTimeMs: artist.totalMs, epicListeningTimeMs: artist.totalMs, rank: index + 1 }));
  const timeline = [...days.entries()].sort(([a], [b]) => a.localeCompare(b)).map(([date, day]) => ({ date, epicMinutes: Math.round(day.epicMinutes), totalMinutes: Math.round(day.epicMinutes), epicPlays: day.epicPlays, listenCount: day.listenCount }));
  const longestEpic = [...tracks.values()]
    .filter((track) => track.durationMs >= EPIC_TRACK_THRESHOLD_MS)
    .sort((a, b) => b.durationMs - a.durationMs)[0];
  const activeDates = [...days.keys()].sort();
  let currentStreak = 0;
  let longestStreakDays = 0;
  let previousDate: Date | null = null;
  for (const date of activeDates) {
    const currentDate = new Date(`${date}T00:00:00Z`);
    const followsPrevious = previousDate && currentDate.getTime() - previousDate.getTime() === 86_400_000;
    currentStreak = followsPrevious ? currentStreak + 1 : 1;
    longestStreakDays = Math.max(longestStreakDays, currentStreak);
    previousDate = currentDate;
  }
  const mostActiveDay = [...days.entries()].sort(([, a], [, b]) => b.listenCount - a.listenCount)[0];
  const mostActiveHour = [...hours.entries()].sort(([, a], [, b]) => b - a)[0];
  const topAlbum = [...albumStats.values()].sort((a, b) => b.listens - a.listens)[0];
  const metadataPendingTracks = new Set(events.filter((event) => !event.musicMetadataId).map((event) => `${event.recordingMbid ?? ""}\u0000${event.artistName}\u0000${event.trackName}\u0000${event.releaseName ?? ""}`)).size;
  const insights = {
    uniqueTracks: tracks.size,
    uniqueArtists: artists.size,
    uniqueAlbums: albums.size,
    activeDays: days.size,
    firstListenAt: events.at(-1)?.listenedAt.toISOString() ?? null,
    latestListenAt: events[0]?.listenedAt.toISOString() ?? null,
    knownDurationRate: events.length ? knownDurationEvents.length / events.length : 0,
    epicUniqueTracks: [...tracks.values()].filter((track) => track.durationMs >= EPIC_TRACK_THRESHOLD_MS).length,
    epicListenCount: totalEpicPlays,
    epicShareOfKnownDuration: knownDurationEvents.length ? totalEpicPlays / knownDurationEvents.length : 0,
    longestEpic: longestEpic ? { title: longestEpic.title, artist: longestEpic.artist, durationMs: longestEpic.durationMs, durationFormatted: formatDuration(longestEpic.durationMs) } : null,
    averagePlaysPerTrack: tracks.size ? events.length / tracks.size : 0,
    longestStreakDays,
    mostActiveDay: mostActiveDay ? { date: mostActiveDay[0], listens: mostActiveDay[1].listenCount } : null,
    mostActiveHour: mostActiveHour ? { hour: mostActiveHour[0], listens: mostActiveHour[1] } : null,
    topAlbum: topAlbum ?? null,
    mbidCoverageRate: events.length ? events.filter((event) => Boolean(event.recordingMbid)).length / events.length : 0,
    metadataResolvedRate: events.length ? events.filter((event) => event.musicMetadata?.status === "RESOLVED").length / events.length : 0,
    metadataResolvedTracks: new Set(events.filter((event) => event.musicMetadata?.status === "RESOLVED").map((event) => event.musicMetadataId)).size,
    metadataPendingTracks,
    processedListens: importState._sum.historyScannedCount ?? 0,
    totalListenEstimate: importState._sum.totalListensEstimate ?? null,
    listenBrainzProcessedRate: importState._sum.totalListensEstimate
      ? Math.min(1, (importState._sum.historyScannedCount ?? 0) / importState._sum.totalListensEstimate)
      : null,
    historyImportComplete: sources.length > 0 && sources.every((source) => source.historyImportComplete) && metadataPendingTracks === 0,
  };
  return { stats: { totalEpicListeningTimeMs: totalEpicMs, totalEpicTracksPlayed: totalEpicPlays, longestEpicSessionMs: Math.max(0, ...timeline.map((day) => day.epicMinutes * 60_000)), favoriteEpicArtist: topArtists[0]?.name ?? null, averageEpicTrackLengthMs: knownDurationEvents.length ? knownDurationEvents.reduce((sum, event) => sum + durationOf(event), 0) / knownDurationEvents.length : 0, epicCompletionRate: 0, lastSyncedAt: importState._max.lastImportedAt?.toISOString() ?? null, totalListens: events.length, knownDurationPlays: knownDurationEvents.length }, insights, topEpicTracks, topArtists, recentEpicTracks: topEpicTracks.slice(0, 5), timeline, currentlyPlaying: null, dataSource: "listenbrainz" };
}
