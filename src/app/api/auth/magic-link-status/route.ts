import { NextResponse } from "next/server";

/** Exposes only whether email login is configured; no SMTP detail is public. */
export function GET() {
  return NextResponse.json({
    ok: true,
    data: {
      enabled: Boolean(process.env.EMAIL_SERVER && process.env.EMAIL_FROM),
    },
  });
}
