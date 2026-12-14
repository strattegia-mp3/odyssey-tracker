import { NextRequest, NextResponse } from "next/server";
import { auth } from "@/lib/auth";
import prisma from "@/lib/prisma";
import {
  getListenBrainzListenPage,
  getRecentListenBrainzListens,
} from "@/lib/services/listenbrainz";
import { enrichPendingMusicMetadata } from "@/lib/services/music-metadata";

export const runtime = "nodejs";

type ImportMode = "recent" | "history";
type ImportAction = "pause" | "resume";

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
      const listens = await getRecentListenBrainzListens(source.username);
      const result = await prisma.listenBrainzListen.createMany({
        data: listens.map((listen) => ({ ...listen, userId: session.user.id, sourceId: source.id })),
        skipDuplicates: true,
      });
      await prisma.listenBrainzSource.update({
        where: { id: source.id },
        data: { lastImportedAt: new Date(), lastAutomaticImportAt: new Date(), lastError: null },
      });
      const enrichment = await enrichPendingMusicMetadata(session.user.id, 3).catch((error) => {
        console.error("[ListenBrainz import enrichment]", error);
        return null;
      });
      return NextResponse.json({
        ok: true,
        data: { mode, imported: result.count, scanned: listens.length, hasMore: false, enrichment },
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
