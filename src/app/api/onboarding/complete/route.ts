export const runtime = "nodejs";
// =============================================================================
// ODYSSEY TRACKER — POST /api/onboarding/complete
//
// Marca o onboarding como concluído para o usuário atual. Chamado em dois
// cenários:
//   1. Usuário clica em "Pular" na tela de vinculação do Last.fm
//   2. Usuário vincula o Last.fm com sucesso (o próprio /api/lastfm/connect
//      também marca isso, mas esta rota cobre o caso de pular)
//
// Depois disso, o middleware/dashboard nunca mais redireciona para
// /onboarding para este usuário.
// =============================================================================

import { NextResponse } from "next/server";
import { auth } from "@/lib/auth";
import prisma from "@/lib/prisma";
import type { ApiResult } from "@/types";

export async function POST(): Promise<NextResponse<ApiResult<{ success: boolean }>>> {
  const session = await auth();
  if (!session?.user?.id) {
    return NextResponse.json({ ok: false, error: "Unauthorized" }, { status: 401 });
  }

  await prisma.user.update({
    where: { id: session.user.id },
    data: { onboardingCompletedAt: new Date() },
  });

  return NextResponse.json({ ok: true, data: { success: true } });
}
