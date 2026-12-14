import { NextRequest, NextResponse } from "next/server";

import { auth } from "@/lib/auth";
import prisma from "@/lib/prisma";
import type { ApiResult, LibraryTrack, LibraryTrackDetail } from "@/types";

export const runtime = "nodejs";

const EPIC_DURATION_MS = 8 * 60 * 1_000;
const HISTORY_SAMPLE_LIMIT = 5_000;

function formatDuration(durationMs: number | null) {
  if (!durationMs) return "—";
  const seconds = Math.round(durationMs / 1_000);
  return `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, "0")}`;
}

function dateKey(date: Date) {
  return new Intl.DateTimeFormat("sv-SE", { timeZone: "UTC" }).format(date);
}

/**
 * Details are always resolved against the signed-in user's own imported rows.
 * The identity sent by the page selects an aggregate; it never grants access
 * to another user's listening history.
 */
export async function GET(request: NextRequest): Promise<NextResponse<ApiResult<LibraryTrackDetail>>> {
  const session = await auth();
  if (!session?.user?.id) {
    return NextResponse.json({ ok: false, error: "Unauthorized" }, { status: 401 });
  }

  const params = request.nextUrl.searchParams;
  const metadataId = params.get("metadataId")?.trim() || null;
  const trackName = params.get("track")?.trim().slice(0, 500) || "";
  const artistName = params.get("artist")?.trim().slice(0, 500) || "";
  const releaseName = params.get("release")?.trim().slice(0, 500) || null;
  const recordingMbid = params.get("recordingMbid")?.trim().slice(0, 80) || null;

  if (!metadataId && (!trackName || !artistName)) {
    return NextResponse.json({ ok: false, error: "Faixa inválida." }, { status: 400 });
  }

  try {
    const listenWhere = metadataId
      ? { userId: session.user.id, musicMetadataId: metadataId }
      : {
        userId: session.user.id,
        musicMetadataId: null,
        trackName,
        artistName,
        releaseName,
        ...(recordingMbid ? { recordingMbid } : {}),
      };

    const [aggregate, recentRows, historyRows, grouped] = await Promise.all([
      prisma.listenBrainzListen.aggregate({
        where: listenWhere,
        _count: { _all: true },
        _sum: { durationMs: true },
        _min: { listenedAt: true },
        _max: { listenedAt: true, durationMs: true },
      }),
      prisma.listenBrainzListen.findMany({
        where: listenWhere,
        select: { listenedAt: true, durationMs: true },
        orderBy: { listenedAt: "desc" },
        take: 24,
      }),
      prisma.listenBrainzListen.findMany({
        where: listenWhere,
        select: { listenedAt: true },
        orderBy: { listenedAt: "desc" },
        take: HISTORY_SAMPLE_LIMIT,
      }),
      prisma.listenBrainzListen.groupBy({
        by: ["musicMetadataId", "recordingMbid", "trackName", "artistName", "releaseName"],
        where: { userId: session.user.id },
        _count: { _all: true },
        _sum: { durationMs: true },
        _max: { durationMs: true, listenedAt: true },
      }),
    ]);

    if (!aggregate._count._all) {
      return NextResponse.json({ ok: false, error: "Essa faixa não está mais disponível na sua biblioteca." }, { status: 404 });
    }

    const metadataIds = [...new Set(grouped.map((row) => row.musicMetadataId).filter((id): id is string => Boolean(id)))];
    const metadataRows = metadataIds.length
      ? await prisma.musicMetadata.findMany({ where: { id: { in: metadataIds } } })
      : [];
    const metadataById = new Map(metadataRows.map((row) => [row.id, row]));

    const items: LibraryTrack[] = grouped.map((row) => {
      const metadata = row.musicMetadataId ? metadataById.get(row.musicMetadataId) ?? null : null;
      const durationMs = Math.max(row._max.durationMs ?? 0, metadata?.durationMs ?? 0) || null;
      const status = metadata?.status === "RESOLVED" ? "resolved" : metadata?.status === "NO_MATCH" ? "unmatched" : "pending";
      const quality = status === "resolved"
        ? (metadata?.qualityScore ?? metadata?.confidence ?? 0) >= 90 ? "verified" : "review"
        : status === "unmatched" ? "unmatched" : "pending";
      return {
        key: `${row.musicMetadataId ?? row.recordingMbid ?? "text"}:${row.artistName}:${row.trackName}:${row.releaseName ?? ""}`,
        identity: {
          musicMetadataId: row.musicMetadataId,
          recordingMbid: row.recordingMbid,
          trackName: row.trackName,
          artistName: row.artistName,
          releaseName: row.releaseName,
        },
        title: metadata?.title ?? row.trackName,
        artist: metadata?.artistName ?? row.artistName,
        album: metadata?.albumName ?? row.releaseName,
        recordingMbid: metadata?.recordingMbid ?? row.recordingMbid,
        durationMs,
        durationFormatted: formatDuration(durationMs),
        playCount: row._count._all,
        totalListeningTimeMs: Number(row._sum.durationMs ?? 0),
        lastPlayedAt: row._max.listenedAt?.toISOString() ?? new Date(0).toISOString(),
        metadata: {
          status,
          releaseDate: metadata?.releaseDate ?? null,
          tags: metadata?.tags ?? [],
          coverArtUrl: metadata?.coverArtUrl ?? null,
          confidence: metadata?.confidence ?? null,
          qualityScore: metadata?.qualityScore ?? null,
          qualityFlags: metadata?.qualityFlags ?? [],
          quality,
          source: metadata?.source === "RECORDING_MBID" ? "recording_mbid" : metadata?.source === "TEXT_SEARCH" ? "text_search" : null,
        },
      };
    });

    const target = items.find((item) => metadataId
      ? item.identity.musicMetadataId === metadataId
      : item.identity.musicMetadataId === null
        && item.identity.trackName === trackName
        && item.identity.artistName === artistName
        && item.identity.releaseName === releaseName
        && (!recordingMbid || item.identity.recordingMbid === recordingMbid));

    if (!target) {
      return NextResponse.json({ ok: false, error: "Não foi possível identificar essa faixa na sua biblioteca." }, { status: 404 });
    }

    const ranked = [...items].sort((a, b) => b.playCount - a.playCount || new Date(b.lastPlayedAt).getTime() - new Date(a.lastPlayedAt).getTime());
    const libraryRank = ranked.findIndex((item) => item.key === target.key) + 1;
    const epicTracks = ranked.filter((item) => (item.durationMs ?? 0) >= EPIC_DURATION_MS);
    const epicRank = epicTracks.findIndex((item) => item.key === target.key);
    const knownDurationTracks = items.filter((item) => item.durationMs !== null).length;

    const byDate = new Map<string, number>();
    historyRows.forEach((row) => {
      const key = dateKey(row.listenedAt);
      byDate.set(key, (byDate.get(key) ?? 0) + 1);
    });
    const activity = [...byDate.entries()]
      .sort(([a], [b]) => a.localeCompare(b))
      .slice(-18)
      .map(([date, listens]) => ({ date, listens }));

    return NextResponse.json({
      ok: true,
      data: {
        track: target,
        library: {
          rank: libraryRank,
          totalTracks: items.length,
          totalListens: ranked.reduce((sum, item) => sum + item.playCount, 0),
        },
        epic: {
          isEpic: (target.durationMs ?? 0) >= EPIC_DURATION_MS,
          rank: epicRank >= 0 ? epicRank + 1 : null,
          totalTracks: epicTracks.length,
          knownDurationShare: knownDurationTracks ? Math.round((epicTracks.length / knownDurationTracks) * 1000) / 10 : null,
        },
        listening: {
          firstListenedAt: aggregate._min.listenedAt?.toISOString() ?? null,
          lastListenedAt: aggregate._max.listenedAt?.toISOString() ?? null,
          totalListeningTimeMs: Number(aggregate._sum.durationMs ?? 0),
          recent: recentRows.map((row) => ({ listenedAt: row.listenedAt.toISOString(), durationMs: row.durationMs })),
          activity,
          activityTruncated: aggregate._count._all > historyRows.length,
        },
      },
    });
  } catch (error) {
    console.error("[GET /api/library/detail]", error);
    return NextResponse.json({ ok: false, error: "Não foi possível carregar os detalhes da faixa." }, { status: 500 });
  }
}
