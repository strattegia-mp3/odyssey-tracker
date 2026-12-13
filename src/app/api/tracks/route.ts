export const runtime = "nodejs";
// =============================================================================
// ODYSSEY TRACKER — GET /api/tracks
// Retorna TODAS as faixas épicas do usuário, paginadas.
// Usado pelo modal "Ver todas as faixas".
// =============================================================================

import { NextRequest, NextResponse } from "next/server";
import { auth } from "@/lib/auth";
import prisma from "@/lib/prisma";
import { formatDuration } from "@/lib/services/spotify";
import type { ApiResult, Track } from "@/types";

export async function GET(
  req: NextRequest,
): Promise<NextResponse<ApiResult<Track[]>>> {
  const session = await auth();
  if (!session?.user?.id) {
    return NextResponse.json(
      { ok: false, error: "Unauthorized" },
      { status: 401 },
    );
  }

  const { searchParams } = req.nextUrl;
  const page = Math.max(1, parseInt(searchParams.get("page") ?? "1", 10));
  const limit = Math.min(100, parseInt(searchParams.get("limit") ?? "50", 10));
  const skip = (page - 1) * limit;

  const rows = await prisma.userTrack.findMany({
    where: {
      userId: session.user.id,
      track: { isEpic: true },
    },
    orderBy: { playCount: "desc" },
    skip,
    take: limit,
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
  });

  const tracks: Track[] = rows.map((ut) => ({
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

  return NextResponse.json({ ok: true, data: tracks });
}
