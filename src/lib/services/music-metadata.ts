import "server-only";

import prisma from "@/lib/prisma";
import {
  createMusicLookupKey,
  MusicBrainzRateLimitError,
  resolveMusicMetadata,
} from "@/lib/services/musicbrainz";
import { createCanonicalMusicKey } from "@/lib/services/music-normalization";

type PendingListen = {
  recordingMbid: string | null;
  trackName: string;
  artistName: string;
  releaseName: string | null;
};

function sameListenWhere(userId: string, listen: PendingListen) {
  return { userId, musicMetadataId: null, recordingMbid: listen.recordingMbid, trackName: listen.trackName, artistName: listen.artistName, releaseName: listen.releaseName };
}

function metadataPayload(result: NonNullable<Awaited<ReturnType<typeof resolveMusicMetadata>>>) {
  const checkedAt = new Date();
  return {
    recordingMbid: result.recordingMbid, releaseMbid: result.releaseMbid, releaseGroupMbid: result.releaseGroupMbid,
    artistMbids: result.artistMbids, title: result.title, artistName: result.artistName, albumName: result.albumName,
    releaseDate: result.releaseDate, durationMs: result.durationMs, tags: result.tags, coverArtUrl: result.coverArtUrl,
    source: result.source, confidence: result.confidence, canonicalKey: result.canonicalKey,
    qualityScore: result.qualityScore, qualityFlags: result.qualityFlags, status: "RESOLVED" as const,
    resolvedAt: checkedAt, qualityCheckedAt: checkedAt,
  };
}

export type MusicEnrichmentResult = {
  attempted: number; resolved: number; linked: number; noMatch: number; failed: number;
  remaining: number; coverage: number; rateLimited: boolean; retryAfterMs: number | null;
};

/** Enrich a bounded set of recordings after each page. The canonical text key
 * safely merges punctuation/accent variants, while the resolver requires a
 * strong title and artist match before public metadata can be persisted. */
export async function enrichPendingMusicMetadata(userId: string, batchSize = 3): Promise<MusicEnrichmentResult> {
  const rawPending = await prisma.listenBrainzListen.findMany({
    where: { userId, musicMetadataId: null },
    select: { recordingMbid: true, trackName: true, artistName: true, releaseName: true },
    orderBy: { listenedAt: "desc" }, take: 500,
  });
  const candidates = [...new Map(rawPending.map((listen) => [createMusicLookupKey(listen), listen])).values()].slice(0, batchSize);
  let resolved = 0, linked = 0, noMatch = 0, failed = 0, rateLimited = false;
  let retryAfterMs: number | null = null;

  for (const listen of candidates) {
    const lookupKey = createMusicLookupKey(listen);
    const canonicalKey = createCanonicalMusicKey(listen);
    try {
      let metadata = await prisma.musicMetadata.findFirst({ where: { OR: [{ lookupKey }, { canonicalKey }] } });
      const result = metadata ? null : await resolveMusicMetadata(listen);
      if (!metadata && result?.recordingMbid) metadata = await prisma.musicMetadata.findUnique({ where: { recordingMbid: result.recordingMbid } });
      if (!metadata && result?.canonicalKey) metadata = await prisma.musicMetadata.findUnique({ where: { canonicalKey: result.canonicalKey } });
      if (!metadata) {
        metadata = await prisma.musicMetadata.create({
          data: result ? { lookupKey, ...metadataPayload(result) } : {
            lookupKey, canonicalKey, title: listen.trackName, artistName: listen.artistName, albumName: listen.releaseName,
            artistMbids: [], tags: [], source: "TEXT_SEARCH", status: "NO_MATCH", confidence: 0,
            qualityScore: 0, qualityFlags: ["no_safe_match"], resolvedAt: new Date(), qualityCheckedAt: new Date(),
          },
        });
      }
      const update = await prisma.listenBrainzListen.updateMany({ where: sameListenWhere(userId, listen), data: { musicMetadataId: metadata.id } });
      linked += update.count;
      if (metadata.status === "RESOLVED") resolved += 1; else noMatch += 1;
    } catch (error) {
      if (error instanceof MusicBrainzRateLimitError) { rateLimited = true; retryAfterMs = error.retryAfterMs; break; }
      failed += 1;
      console.error("[Music metadata enrichment]", error);
    }
  }

  const [remaining, coverage] = await Promise.all([
    prisma.listenBrainzListen.count({ where: { userId, musicMetadataId: null } }),
    prisma.listenBrainzListen.count({ where: { userId, musicMetadata: { is: { status: "RESOLVED", qualityScore: { gte: 90 } } } } }),
  ]);
  return { attempted: candidates.length, resolved, linked, noMatch, failed, remaining, coverage, rateLimited, retryAfterMs };
}
