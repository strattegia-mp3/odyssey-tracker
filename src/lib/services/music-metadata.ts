import "server-only";

import prisma from "@/lib/prisma";
import {
  createMusicLookupKey,
  MusicBrainzRateLimitError,
  resolveMusicMetadata,
} from "@/lib/services/musicbrainz";

type PendingListen = {
  recordingMbid: string | null;
  trackName: string;
  artistName: string;
  releaseName: string | null;
};

function sameListenWhere(userId: string, listen: PendingListen) {
  return {
    userId,
    musicMetadataId: null,
    recordingMbid: listen.recordingMbid,
    trackName: listen.trackName,
    artistName: listen.artistName,
    releaseName: listen.releaseName,
  };
}

export type MusicEnrichmentResult = {
  attempted: number;
  resolved: number;
  linked: number;
  noMatch: number;
  failed: number;
  remaining: number;
  coverage: number;
  rateLimited: boolean;
  retryAfterMs: number | null;
};

/**
 * Enriches a few unique recordings after each ListenBrainz page. This couples
 * import and catalogue quality without turning a 1,000-listen request into a
 * long job or violating MusicBrainz's public rate limit.
 */
export async function enrichPendingMusicMetadata(
  userId: string,
  batchSize = 3,
): Promise<MusicEnrichmentResult> {
  const rawPending = await prisma.listenBrainzListen.findMany({
    where: { userId, musicMetadataId: null },
    select: { recordingMbid: true, trackName: true, artistName: true, releaseName: true },
    orderBy: { listenedAt: "desc" },
    take: 500,
  });
  const candidates = [...new Map(rawPending.map((listen) => [createMusicLookupKey(listen), listen])).values()]
    .slice(0, batchSize);

  let resolved = 0;
  let linked = 0;
  let noMatch = 0;
  let failed = 0;
  let rateLimited = false;
  let retryAfterMs: number | null = null;

  for (const listen of candidates) {
    const lookupKey = createMusicLookupKey(listen);
    try {
      let metadata = await prisma.musicMetadata.findUnique({ where: { lookupKey } });
      if (!metadata) {
        const result = await resolveMusicMetadata(listen);
        metadata = result?.recordingMbid
          ? await prisma.musicMetadata.findUnique({ where: { recordingMbid: result.recordingMbid } })
          : null;
        if (!metadata) {
          metadata = await prisma.musicMetadata.create({
            data: result
              ? {
                  lookupKey,
                  recordingMbid: result.recordingMbid,
                  releaseMbid: result.releaseMbid,
                  releaseGroupMbid: result.releaseGroupMbid,
                  artistMbids: result.artistMbids,
                  title: result.title,
                  artistName: result.artistName,
                  albumName: result.albumName,
                  releaseDate: result.releaseDate,
                  durationMs: result.durationMs,
                  tags: result.tags,
                  coverArtUrl: result.coverArtUrl,
                  source: result.source,
                  confidence: result.confidence,
                  status: "RESOLVED",
                  resolvedAt: new Date(),
                }
              : {
                  lookupKey,
                  title: listen.trackName,
                  artistName: listen.artistName,
                  albumName: listen.releaseName,
                  artistMbids: [],
                  tags: [],
                  source: "TEXT_SEARCH",
                  status: "NO_MATCH",
                  confidence: 0,
                  resolvedAt: new Date(),
                },
          });
        }
      }

      const update = await prisma.listenBrainzListen.updateMany({
        where: sameListenWhere(userId, listen),
        data: { musicMetadataId: metadata.id },
      });
      linked += update.count;
      if (metadata.status === "RESOLVED") resolved += 1;
      else noMatch += 1;
    } catch (error) {
      if (error instanceof MusicBrainzRateLimitError) {
        rateLimited = true;
        retryAfterMs = error.retryAfterMs;
        break;
      }
      failed += 1;
      console.error("[Music metadata enrichment]", error);
    }
  }

  const [remaining, coverage] = await Promise.all([
    prisma.listenBrainzListen.count({ where: { userId, musicMetadataId: null } }),
    prisma.listenBrainzListen.count({ where: { userId, musicMetadata: { is: { status: "RESOLVED" } } } }),
  ]);
  return { attempted: candidates.length, resolved, linked, noMatch, failed, remaining, coverage, rateLimited, retryAfterMs };
}
