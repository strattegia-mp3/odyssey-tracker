import { NextResponse } from "next/server";
import { auth } from "@/lib/auth";
import prisma from "@/lib/prisma";
import {
  createMusicLookupKey,
  resolveMusicMetadata,
  waitForMusicBrainzSlot,
} from "@/lib/services/musicbrainz";

export const runtime = "nodejs";
export const maxDuration = 60;

const BATCH_SIZE = 10;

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

export async function POST() {
  const session = await auth();
  if (!session?.user?.id) {
    return NextResponse.json({ ok: false, error: "Faça login para enriquecer sua biblioteca." }, { status: 401 });
  }

  const rawPending = await prisma.listenBrainzListen.findMany({
    where: { userId: session.user.id, musicMetadataId: null },
    select: { recordingMbid: true, trackName: true, artistName: true, releaseName: true },
    orderBy: { listenedAt: "desc" },
    take: 500,
  });
  const candidates = [...new Map(rawPending.map((listen) => [
    createMusicLookupKey(listen), listen,
  ])).values()].slice(0, BATCH_SIZE);

  let resolved = 0;
  let linked = 0;
  let noMatch = 0;
  let failed = 0;

  for (const listen of candidates) {
    const lookupKey = createMusicLookupKey(listen);
    try {
      let metadata = await prisma.musicMetadata.findUnique({ where: { lookupKey } });
      if (!metadata) {
        await waitForMusicBrainzSlot();
        const result = await resolveMusicMetadata(listen);
        // Different spelling or release names can resolve to the same canonical
        // recording. Reuse that row instead of competing for its unique MBID.
        metadata = result?.recordingMbid
          ? await prisma.musicMetadata.findUnique({ where: { recordingMbid: result.recordingMbid } })
          : null;
        if (!metadata) metadata = await prisma.musicMetadata.create({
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

      const update = await prisma.listenBrainzListen.updateMany({
        where: sameListenWhere(session.user.id, listen),
        data: { musicMetadataId: metadata.id },
      });
      linked += update.count;
      if (metadata.status === "RESOLVED") resolved += 1;
      else noMatch += 1;
    } catch (error) {
      failed += 1;
      console.error("[POST /api/sources/listenbrainz/enrich]", error);
    }
  }

  const [remaining, coverage] = await Promise.all([
    prisma.listenBrainzListen.count({ where: { userId: session.user.id, musicMetadataId: null } }),
    prisma.listenBrainzListen.count({ where: { userId: session.user.id, musicMetadata: { is: { status: "RESOLVED" } } } }),
  ]);

  return NextResponse.json({
    ok: true,
    data: { attempted: candidates.length, resolved, linked, noMatch, failed, remaining, coverage },
  });
}
