import { NextRequest, NextResponse } from "next/server";
import { auth } from "@/lib/auth";
import prisma from "@/lib/prisma";
import { getListenBrainzPreview } from "@/lib/services/listenbrainz";

function validUsername(username: string | undefined): username is string {
  return Boolean(username && /^[a-zA-Z0-9_-]{1,64}$/.test(username));
}

export async function GET() {
  const session = await auth();
  if (!session?.user?.id) return NextResponse.json({ ok: false, error: "Unauthorized" }, { status: 401 });
  const [sources, pendingMetadata] = await Promise.all([
    prisma.listenBrainzSource.findMany({ where: { userId: session.user.id }, orderBy: { connectedAt: "desc" } }),
    prisma.listenBrainzListen.groupBy({
      by: ["sourceId"],
      where: { userId: session.user.id, musicMetadataId: null },
      _count: { _all: true },
    }),
  ]);
  const pendingBySource = new Map(pendingMetadata.map((row) => [row.sourceId, row._count._all]));
  return NextResponse.json({
    ok: true,
    data: sources.map((source) => ({
      ...source,
      metadataPendingCount: pendingBySource.get(source.id) ?? 0,
    })),
  });
}

export async function POST(request: NextRequest) {
  const session = await auth();
  if (!session?.user?.id) return NextResponse.json({ ok: false, error: "Faça login para salvar uma fonte." }, { status: 401 });
  const body = await request.json().catch(() => null) as { username?: string } | null;
  const username = body?.username?.trim();
  if (!validUsername(username)) return NextResponse.json({ ok: false, error: "Informe um username válido do ListenBrainz." }, { status: 400 });
  try {
    const preview = await getListenBrainzPreview(username);
    const source = await prisma.listenBrainzSource.upsert({
      where: { userId_username: { userId: session.user.id, username } },
      create: { userId: session.user.id, username, lastPreviewedAt: new Date(), totalListensEstimate: preview.totalListens },
      update: { lastPreviewedAt: new Date(), lastError: null, totalListensEstimate: preview.totalListens },
    });
    return NextResponse.json({ ok: true, data: source }, { status: 201 });
  } catch (error) {
    return NextResponse.json({ ok: false, error: error instanceof Error ? error.message : "Não foi possível conectar a fonte." }, { status: 502 });
  }
}
