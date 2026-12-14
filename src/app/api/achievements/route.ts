import { NextResponse } from "next/server";

import { auth } from "@/lib/auth";
import { buildAchievementData } from "@/lib/services/achievements";
import type { AchievementData, ApiResult } from "@/types";

export const runtime = "nodejs";

export async function GET(): Promise<NextResponse<ApiResult<AchievementData>>> {
  const session = await auth();
  if (!session?.user?.id) return NextResponse.json({ ok: false, error: "Unauthorized" }, { status: 401 });
  try {
    return NextResponse.json({ ok: true, data: await buildAchievementData(session.user.id) });
  } catch (error) {
    console.error("[GET /api/achievements]", error);
    return NextResponse.json({ ok: false, error: "Não foi possível calcular suas conquistas." }, { status: 500 });
  }
}
