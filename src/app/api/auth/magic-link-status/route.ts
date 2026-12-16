import { NextResponse } from "next/server";
import { isMagicLinkConfigured } from "@/lib/magic-link";

/** Exposes only whether email login is configured; no SMTP detail is public. */
export function GET() {
  return NextResponse.json({
    ok: true,
    data: {
      enabled: isMagicLinkConfigured(),
      listenBrainzOAuthEnabled: Boolean(
        process.env.LISTENBRAINZ_CLIENT_ID && process.env.LISTENBRAINZ_CLIENT_SECRET,
      ),
    },
  });
}
