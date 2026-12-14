import { NextRequest, NextResponse } from "next/server";
import { auth } from "@/lib/auth";
import prisma from "@/lib/prisma";
import {
  getListenBrainzListenPage,
  type ListenBrainzListenPage,
} from "@/lib/services/listenbrainz";
import { enrichPendingMusicMetadata } from "@/lib/services/music-metadata";

export const runtime = "nodejs";

type ImportMode = "recent" | "history";
type ImportAction = "pause" | "resume";

const INCREMENTAL_PAGE_SIZE = 1_000;
const INCREMENTAL_MAX_PAGES = 12;

/**
 * Pull only listening events newer than this source's most recent local event.
 * The first request uses ListenBrainz `min_ts`; when a user produced over one
 * page of new listens, following pages move backwards from the oldest newly
 * seen timestamp and stop immediately at the local watermark. The database
 * unique key remains the final race-safe guard if two syncs overlap.
 */
async function importIncrementalListens(source: { id: string; userId: string; username: string }) {
  const latest = await prisma.listenBrainzListen.findFirst({
    where: { sourceId: source.id },
    orderBy: { listenedAt: "desc" },
    select: { listenedAt: true },
  });
  const watermark = latest ? Math.floor(latest.listenedAt.getTime() / 1_000) : null;
  let scanned = 0;
  let imported = 0;
  let pageCount = 0;
  let cursor: number | null = null;
  let reachedWatermark = watermark === null;
  let newestListenTimestamp: number | null = null;

  while (pageCount < INCREMENTAL_MAX_PAGES) {
    const page: ListenBrainzListenPage = cursor === null
      // Include the watermark second: ListenBrainz timestamps have one-second
      // precision, so two different listens can legitimately share it. The
      // database key discards the already-known overlap safely.
      ? await getListenBrainzListenPage(source.username, { count: INCREMENTAL_PAGE_SIZE, minTimestamp: watermark === null ? undefined : Math.max(0, watermark - 1) })
      : await getListenBrainzListenPage(source.username, { count: INCREMENTAL_PAGE_SIZE, maxTimestamp: cursor });
    pageCount += 1;
    scanned += page.scanned;
    const newListens = watermark === null
      ? page.listens
      : page.listens.filter((listen) => Math.floor(listen.listenedAt.getTime() / 1_000) >= watermark);
    if (newListens.length) {
      const newestPageTimestamp = Math.max(...newListens.map((listen) => listen.listenedAt.getTime()));
      newestListenTimestamp = Math.max(newestListenTimestamp ?? 0, newestPageTimestamp);
      const created = await prisma.listenBrainzListen.createMany({
        data: newListens.map((listen) => ({ ...listen, userId: source.userId, sourceId: source.id })),
        skipDuplicates: true,
      });
      imported += created.count;
    }

    const crossedWatermark = watermark !== null && newListens.length !== page.listens.length;
    reachedWatermark ||= crossedWatermark || page.scanned < INCREMENTAL_PAGE_SIZE;
    if (reachedWatermark || page.oldestTimestamp === null) break;
    cursor = page.oldestTimestamp;
  }

  return {
    imported,
    scanned,
    pageCount,
    since: latest?.listenedAt.toISOString() ?? null,
    newestListenAt: newestListenTimestamp ? new Date(newestListenTimestamp).toISOString() : null,
    hasMore: !reachedWatermark,
  };
}

export async function POST(request: NextRequest) {
  const session = await auth();
  if (!session?.user?.id) {
    return NextResponse.json({ ok: false, error: "Faça login para importar escutas." }, { status: 401 });
  }

  const body = await request.json().catch(() => null) as {
    sourceId?: string;
    mode?: ImportMode;
    action?: ImportAction;
  } | null;
  if (!body?.sourceId) {
    return NextResponse.json({ ok: false, error: "Escolha uma fonte para importar." }, { status: 400 });
  }
  const mode: ImportMode = body.mode === "history" ? "history" : "recent";
  const source = await prisma.listenBrainzSource.findFirst({
    where: { id: body.sourceId, userId: session.user.id },
  });
  if (!source) {
    return NextResponse.json({ ok: false, error: "Fonte não encontrada." }, { status: 404 });
  }

  if (body.action === "pause" || body.action === "resume") {
    const paused = body.action === "pause";
    const updated = await prisma.listenBrainzSource.update({
      where: { id: source.id },
      data: {
        autoImportEnabled: !paused,
        autoImportPausedAt: paused ? new Date() : null,
        ...(paused ? {} : { lastAutomaticImportAt: new Date(), lastError: null }),
      },
      select: { autoImportEnabled: true, autoImportPausedAt: true },
    });
    return NextResponse.json({ ok: true, data: { action: body.action, ...updated } });
  }

  try {
    if (mode === "recent") {
      const result = await importIncrementalListens(source);
      await prisma.listenBrainzSource.update({
        where: { id: source.id },
        // Keep the source-facing total aligned with the exact createMany
        // result; skipped overlap rows never inflate the imported count.
        data: {
          lastImportedAt: new Date(),
          lastAutomaticImportAt: new Date(),
          lastError: null,
          historyImportedCount: { increment: result.imported },
        },
      });
      const enrichment = await enrichPendingMusicMetadata(session.user.id, 3).catch((error) => {
        console.error("[ListenBrainz import enrichment]", error);
        return null;
      });
      return NextResponse.json({
        ok: true,
        data: { mode, ...result, enrichment, syncedAt: new Date().toISOString() },
      });
    }

    if (source.historyImportComplete) {
      const enrichment = await enrichPendingMusicMetadata(session.user.id, 8).catch((error) => {
        console.error("[ListenBrainz final enrichment]", error);
        return null;
      });
      const metadataPending = enrichment?.remaining ?? 0;
      if (metadataPending === 0) {
        await prisma.listenBrainzSource.update({
          where: { id: source.id },
          data: { autoImportEnabled: false, autoImportPausedAt: null },
        });
      }
      return NextResponse.json({
        ok: true,
        data: {
          mode,
          imported: 0,
          scanned: 0,
          hasMore: metadataPending > 0,
          completed: metadataPending === 0,
          totalImported: source.historyImportedCount,
          totalScanned: source.historyScannedCount,
          estimatedTotal: source.totalListensEstimate,
          enrichment,
        },
      });
    }

    const cursor = source.historyImportCursor ?? Math.floor(Date.now() / 1000) + 1;
    const page = await getListenBrainzListenPage(source.username, {
      count: 1000,
      maxTimestamp: cursor,
    });
    const result = await prisma.listenBrainzListen.createMany({
      data: page.listens.map((listen) => ({ ...listen, userId: session.user.id, sourceId: source.id })),
      skipDuplicates: true,
    });
    const hasMoreHistory = page.scanned === 1000 && page.oldestTimestamp !== null;
    const updated = await prisma.listenBrainzSource.update({
      where: { id: source.id },
      data: {
        lastImportedAt: new Date(),
        lastAutomaticImportAt: new Date(),
        lastError: null,
        historyImportCursor: hasMoreHistory ? page.oldestTimestamp : null,
        historyImportComplete: !hasMoreHistory,
        historyImportedCount: { increment: result.count },
        historyScannedCount: { increment: page.scanned },
      },
      select: {
        historyImportComplete: true,
        historyImportedCount: true,
        historyScannedCount: true,
        totalListensEstimate: true,
      },
    });
    // Import is the primary journey. A small metadata batch follows each page
    // automatically, so longer histories improve progressively with no second
    // action or a large request that could time out on Vercel.
    const enrichment = await enrichPendingMusicMetadata(session.user.id, 3).catch((error) => {
      console.error("[ListenBrainz import enrichment]", error);
      return null;
    });
    const hasMore = hasMoreHistory || (enrichment?.remaining ?? 0) > 0;
    if (!hasMore) {
      await prisma.listenBrainzSource.update({
        where: { id: source.id },
        data: { autoImportEnabled: false, autoImportPausedAt: null },
      });
    }
    return NextResponse.json({
      ok: true,
      data: {
        mode,
        imported: result.count,
        scanned: page.scanned,
        hasMore,
        completed: updated.historyImportComplete && (enrichment?.remaining ?? 0) === 0,
        totalImported: updated.historyImportedCount,
        totalScanned: updated.historyScannedCount,
        estimatedTotal: updated.totalListensEstimate,
        enrichment,
      },
    });
  } catch (error) {
    const message = error instanceof Error ? error.message : "Não foi possível importar escutas.";
    await prisma.listenBrainzSource.update({
      where: { id: source.id },
      data: { lastError: message, autoImportEnabled: false, autoImportPausedAt: new Date() },
    });
    return NextResponse.json({ ok: false, error: message }, { status: 502 });
  }
}
