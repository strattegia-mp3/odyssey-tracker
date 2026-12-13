import { NextRequest, NextResponse } from "next/server";
import { auth } from "@/lib/auth";
import prisma from "@/lib/prisma";
import {
  getListenBrainzListenPage,
  getRecentListenBrainzListens,
} from "@/lib/services/listenbrainz";

export const runtime = "nodejs";

type ImportMode = "recent" | "history";

export async function POST(request: NextRequest) {
  const session = await auth();
  if (!session?.user?.id) {
    return NextResponse.json({ ok: false, error: "Faça login para importar escutas." }, { status: 401 });
  }

  const body = await request.json().catch(() => null) as {
    sourceId?: string;
    mode?: ImportMode;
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

  try {
    if (mode === "recent") {
      const listens = await getRecentListenBrainzListens(source.username);
      const result = await prisma.listenBrainzListen.createMany({
        data: listens.map((listen) => ({ ...listen, userId: session.user.id, sourceId: source.id })),
        skipDuplicates: true,
      });
      await prisma.listenBrainzSource.update({
        where: { id: source.id },
        data: { lastImportedAt: new Date(), lastError: null },
      });
      return NextResponse.json({
        ok: true,
        data: { mode, imported: result.count, scanned: listens.length, hasMore: false },
      });
    }

    if (source.historyImportComplete) {
      return NextResponse.json({
        ok: true,
        data: {
          mode,
          imported: 0,
          scanned: 0,
          hasMore: false,
          completed: true,
          totalImported: source.historyImportedCount,
          totalScanned: source.historyScannedCount,
          estimatedTotal: source.totalListensEstimate,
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
    const hasMore = page.scanned === 1000 && page.oldestTimestamp !== null;
    const updated = await prisma.listenBrainzSource.update({
      where: { id: source.id },
      data: {
        lastImportedAt: new Date(),
        lastError: null,
        historyImportCursor: hasMore ? page.oldestTimestamp : null,
        historyImportComplete: !hasMore,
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
    return NextResponse.json({
      ok: true,
      data: {
        mode,
        imported: result.count,
        scanned: page.scanned,
        hasMore,
        completed: updated.historyImportComplete,
        totalImported: updated.historyImportedCount,
        totalScanned: updated.historyScannedCount,
        estimatedTotal: updated.totalListensEstimate,
      },
    });
  } catch (error) {
    const message = error instanceof Error ? error.message : "Não foi possível importar escutas.";
    await prisma.listenBrainzSource.update({
      where: { id: source.id },
      data: { lastError: message },
    });
    return NextResponse.json({ ok: false, error: message }, { status: 502 });
  }
}
