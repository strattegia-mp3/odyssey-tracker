// =============================================================================
// ODYSSEY TRACKER — POST /api/lastfm/connect  |  DELETE /api/lastfm/connect
//
// POST  → User submits their Last.fm username. We verify it exists, then
//         persist it on their User record.
// DELETE → Disconnects Last.fm (clears username + session key).
// =============================================================================

import { NextRequest, NextResponse } from "next/server";
import { auth } from "@/lib/auth";
import { verifyLastFmUser } from "@/lib/services/lastfm";
import prisma from "@/lib/prisma";
import type { ApiResult, LastFmLinkResult } from "@/types";

// ---------------------------------------------------------------------------
// POST — Link Last.fm account
// ---------------------------------------------------------------------------

export async function POST(
  req: NextRequest
): Promise<NextResponse<ApiResult<LastFmLinkResult>>> {
  const session = await auth();
  if (!session?.user?.id) {
    return NextResponse.json({ ok: false, error: "Unauthorized" }, { status: 401 });
  }

  const body = await req.json() as { username?: string };
  const username = body.username?.trim();

  if (!username || username.length < 2 || username.length > 50) {
    return NextResponse.json(
      { ok: false, error: "Invalid username" },
      { status: 400 }
    );
  }

  // Verify the username exists on Last.fm
  const verification = await verifyLastFmUser(username);
  if (verification.status === "unavailable") {
    return NextResponse.json(
      {
        ok: false,
        error: "Não foi possível verificar o Last.fm agora. Seu username pode estar correto; a API do Last.fm recusou esta verificação. Use o ListenBrainz enquanto a integração não estiver disponível.",
      },
      { status: 503 },
    );
  }

  if (verification.status === "not-found") {
    return NextResponse.json(
      { ok: false, error: "Perfil Last.fm não encontrado. Confira o username público e tente novamente." },
      { status: 404 }
    );
  }

  const lfmUser = verification.user;

  // Check if this Last.fm username is already linked to another account
  const existing = await prisma.user.findFirst({
    where: {
      lastFmUsername: { equals: lfmUser.name, mode: "insensitive" },
      NOT: { id: session.user.id },
    },
    select: { id: true },
  });

  if (existing) {
    return NextResponse.json(
      { ok: false, error: "This Last.fm account is already linked to another user." },
      { status: 409 }
    );
  }

  await prisma.user.update({
    where: { id: session.user.id },
    data: {
      lastFmUsername: lfmUser.name, // Use the exact casing from Last.fm
      lastFmConnectedAt: new Date(),
      // Vincular o Last.fm também conclui o onboarding —
      // o usuário não precisa ver a tela de novo.
      onboardingCompletedAt: new Date(),
    },
  });

  return NextResponse.json({ ok: true, data: { success: true, username: lfmUser.name } });
}

// ---------------------------------------------------------------------------
// DELETE — Unlink Last.fm account
// ---------------------------------------------------------------------------

export async function DELETE(): Promise<NextResponse<ApiResult<LastFmLinkResult>>> {
  const session = await auth();
  if (!session?.user?.id) {
    return NextResponse.json({ ok: false, error: "Unauthorized" }, { status: 401 });
  }

  await prisma.user.update({
    where: { id: session.user.id },
    data: {
      lastFmUsername: null,
      lastFmConnectedAt: null,
      lastFmSessionKey: null,
    },
  });

  return NextResponse.json({ ok: true, data: { success: true } });
}
