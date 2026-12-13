// =============================================================================
// ODYSSEY TRACKER — GET /api/dashboard
// Returns the full dashboard payload for the authenticated user.
// Data is read from the database (populated by the sync process).
// =============================================================================

import { NextResponse } from "next/server";
import { auth } from "@/lib/auth";
import { buildDashboardData } from "@/lib/services/sync";
import type { ApiResult, DashboardData } from "@/types";

export async function GET(): Promise<NextResponse<ApiResult<DashboardData>>> {
  const session = await auth();

  if (!session?.user?.id) {
    return NextResponse.json(
      { ok: false, error: "Unauthorized", status: 401 },
      { status: 401 }
    );
  }

  try {
    const data = await buildDashboardData(session.user.id);
    return NextResponse.json({ ok: true, data });
  } catch (err) {
    console.error("[GET /api/dashboard]", err);
    return NextResponse.json(
      { ok: false, error: "Failed to load dashboard data" },
      { status: 500 }
    );
  }
}
