import { Suspense } from "react";

import { TrackDetailClient } from "./track-detail-client";

export default function TrackDetailPage() {
  return <Suspense fallback={<main className="min-h-dvh bg-[var(--bg-base)]" />}><TrackDetailClient /></Suspense>;
}
