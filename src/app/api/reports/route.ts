import { NextRequest, NextResponse } from "next/server";

import { auth } from "@/lib/auth";
import { buildListeningReport } from "@/lib/services/listening-report";
import type { ApiResult, ListeningReport, ListeningReportPeriod } from "@/types";

const validPeriods = new Set<ListeningReportPeriod>(["30d", "90d", "year", "all"]);

export const runtime = "nodejs";

export async function GET(request: NextRequest): Promise<NextResponse<ApiResult<ListeningReport>>> {
  const session = await auth();
  if (!session?.user?.id) return NextResponse.json({ ok: false, error: "Unauthorized" }, { status: 401 });
  const value = request.nextUrl.searchParams.get("period") as ListeningReportPeriod | null;
  const period = value && validPeriods.has(value) ? value : "90d";
  try {
    return NextResponse.json({ ok: true, data: await buildListeningReport(session.user.id, period) });
  } catch (error) {
    console.error("[GET /api/reports]", error);
    return NextResponse.json({ ok: false, error: "Não foi possível calcular os seus hábitos musicais." }, { status: 500 });
  }
}
