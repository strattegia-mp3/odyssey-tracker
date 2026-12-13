import { NextRequest, NextResponse } from "next/server";
import { getListenBrainzPreview } from "@/lib/services/listenbrainz";

export const runtime = "nodejs";

export async function GET(request: NextRequest) {
  const username = request.nextUrl.searchParams.get("username")?.trim();
  if (!username || !/^[a-zA-Z0-9_-]{1,64}$/.test(username)) return NextResponse.json({ ok: false, error: "Informe um username válido do ListenBrainz." }, { status: 400 });
  try {
    return NextResponse.json({ ok: true, data: await getListenBrainzPreview(username) }, { headers: { "Cache-Control": "private, max-age=60" } });
  } catch (error) {
    return NextResponse.json({ ok: false, error: error instanceof Error ? error.message : "Não foi possível consultar o ListenBrainz." }, { status: 502 });
  }
}
