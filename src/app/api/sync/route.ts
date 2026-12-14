export const runtime = "nodejs";
// =============================================================================
// ODYSSEY TRACKER — POST /api/sync
// Adicionado: timeout de 5 minutos (sync completo do Last.fm pode demorar)
// =============================================================================

import { NextResponse } from "next/server";
import { auth, getSpotifyAccessTokenForUser } from "@/lib/auth";
import { syncUserData } from "@/lib/services/sync";
import type { ApiResult } from "@/types";

export const maxDuration = 300; // 5 minutos — Vercel Pro/hobby permite até 300s

export async function POST(): Promise<
  NextResponse<ApiResult<{ tracksProcessed: number }>>
> {
  const session = await auth();

  if (!session?.user?.id) {
    return NextResponse.json(
      { ok: false, error: "Unauthorized" },
      { status: 401 },
    );
  }

  const spotifyAccessToken = await getSpotifyAccessTokenForUser(session.user.id);
  if (!spotifyAccessToken) {
    return NextResponse.json(
      { ok: false, error: "Conecte o Spotify para usar esta sincronização." },
      { status: 400 },
    );
  }

  const result = await syncUserData(
    session.user.id,
    spotifyAccessToken,
    session.user.lastFmUsername ?? null,
  );

  if (result.error) {
    console.error("[Sync API Error]:", result.error);
    return NextResponse.json(
      { ok: false, error: result.error },
      { status: 500 },
    );
  }

  return NextResponse.json({
    ok: true,
    data: { tracksProcessed: result.tracksProcessed },
  });
}
