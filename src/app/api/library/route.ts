import { NextRequest, NextResponse } from "next/server";

import { auth } from "@/lib/auth";
import prisma from "@/lib/prisma";
import type {
  ApiResult,
  LibraryPage,
  LibraryTrack,
  LibraryTrackScope,
  LibraryTrackSort,
} from "@/types";

export const runtime = "nodejs";

const EPIC_DURATION_MS = 8 * 60 * 1000;
const PAGE_SIZE = 25;

const scopes = new Set<LibraryTrackScope>(["all", "epic", "duration", "enriched", "unmatched"]);
const sorts = new Set<LibraryTrackSort>(["plays", "recent", "duration", "title"]);

function formatDuration(durationMs: number | null) {
  if (!durationMs) return "—";
  const seconds = Math.round(durationMs / 1_000);
  return `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, "0")}`;
}

/**
 * Returns aggregated recordings rather than raw scrobbles. This keeps the
 * explorer useful for large ListenBrainz histories while still including
 * records that have not received MusicBrainz metadata yet.
 */
export async function GET(request: NextRequest): Promise<NextResponse<ApiResult<LibraryPage>>> {
  const session = await auth();
  if (!session?.user?.id) {
    return NextResponse.json({ ok: false, error: "Unauthorized" }, { status: 401 });
  }

  const { searchParams } = request.nextUrl;
  const query = (searchParams.get("q") ?? "").trim().slice(0, 120).toLocaleLowerCase("pt-BR");
  const requestedScope = searchParams.get("scope") as LibraryTrackScope | null;
  const requestedSort = searchParams.get("sort") as LibraryTrackSort | null;
  const scope = requestedScope && scopes.has(requestedScope) ? requestedScope : "all";
  const sort = requestedSort && sorts.has(requestedSort) ? requestedSort : "plays";
  const requestedPage = Math.max(1, Number.parseInt(searchParams.get("page") ?? "1", 10) || 1);

  try {
    const grouped = await prisma.listenBrainzListen.groupBy({
      by: ["musicMetadataId", "recordingMbid", "trackName", "artistName", "releaseName"],
      where: { userId: session.user.id },
      _count: { _all: true },
      _sum: { durationMs: true },
      _max: { durationMs: true, listenedAt: true },
    });

    const metadataIds = [...new Set(grouped.map((row) => row.musicMetadataId).filter((id): id is string => Boolean(id)))];
    const metadataRows = metadataIds.length
      ? await prisma.musicMetadata.findMany({ where: { id: { in: metadataIds } } })
      : [];
    const metadataById = new Map(metadataRows.map((row) => [row.id, row]));

    const allItems: LibraryTrack[] = grouped.map((row) => {
      const metadata = row.musicMetadataId ? metadataById.get(row.musicMetadataId) ?? null : null;
      const durationMs = Math.max(row._max.durationMs ?? 0, metadata?.durationMs ?? 0) || null;
      const title = metadata?.title ?? row.trackName;
      const artist = metadata?.artistName ?? row.artistName;
      const album = metadata?.albumName ?? row.releaseName;
      const status = metadata?.status === "RESOLVED"
        ? "resolved"
        : metadata?.status === "NO_MATCH"
          ? "unmatched"
          : "pending";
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
        title,
        artist,
        album,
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
          source: metadata?.source === "RECORDING_MBID"
            ? "recording_mbid"
            : metadata?.source === "TEXT_SEARCH"
              ? "text_search"
              : null,
        },
      };
    });

    const matchesScope = (item: LibraryTrack, value: LibraryTrackScope) => {
      if (value === "epic") return (item.durationMs ?? 0) >= EPIC_DURATION_MS;
      if (value === "duration") return item.durationMs !== null;
      if (value === "enriched") return item.metadata.status === "resolved";
      if (value === "unmatched") return item.metadata.status !== "resolved";
      return true;
    };
    const facets = {
      all: allItems.length,
      epic: allItems.filter((item) => matchesScope(item, "epic")).length,
      duration: allItems.filter((item) => matchesScope(item, "duration")).length,
      enriched: allItems.filter((item) => matchesScope(item, "enriched")).length,
      unmatched: allItems.filter((item) => matchesScope(item, "unmatched")).length,
    };
    const quality = {
      verified: allItems.filter((item) => item.metadata.quality === "verified").length,
      review: allItems.filter((item) => item.metadata.quality === "review").length,
      pending: allItems.filter((item) => item.metadata.quality === "pending").length,
      unmatched: allItems.filter((item) => item.metadata.quality === "unmatched").length,
    };
    const filtered = allItems.filter((item) => {
      const searchable = `${item.title} ${item.artist} ${item.album ?? ""} ${item.metadata.tags.join(" ")}`.toLocaleLowerCase("pt-BR");
      return matchesScope(item, scope) && (!query || searchable.includes(query));
    });
    filtered.sort((a, b) => {
      if (sort === "recent") return new Date(b.lastPlayedAt).getTime() - new Date(a.lastPlayedAt).getTime();
      if (sort === "duration") return (b.durationMs ?? -1) - (a.durationMs ?? -1) || b.playCount - a.playCount;
      if (sort === "title") return a.title.localeCompare(b.title, "pt-BR");
      return b.playCount - a.playCount || new Date(b.lastPlayedAt).getTime() - new Date(a.lastPlayedAt).getTime();
    });

    const totalPages = Math.max(1, Math.ceil(filtered.length / PAGE_SIZE));
    const page = Math.min(requestedPage, totalPages);
    const items = filtered.slice((page - 1) * PAGE_SIZE, page * PAGE_SIZE);
    return NextResponse.json({ ok: true, data: { items, total: filtered.length, page, pageSize: PAGE_SIZE, totalPages, facets, quality } });
  } catch (error) {
    console.error("[GET /api/library]", error);
    return NextResponse.json({ ok: false, error: "Não foi possível carregar a biblioteca." }, { status: 500 });
  }
}
