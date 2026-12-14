// =============================================================================
// ODYSSEY TRACKER — GET /api/spotify/now-playing
// Returns the currently playing track directly from Spotify (real-time).
// Short cache: 10s to avoid hammering the API on every poll.
// =============================================================================

import { NextResponse } from "next/server";
import { auth, getSpotifyAccessTokenForUser } from "@/lib/auth";
import {
  getCurrentlyPlaying,
  formatDuration,
  getBestImage,
} from "@/lib/services/spotify";
import { EPIC_TRACK_THRESHOLD_MS } from "@/types";
import type { Track, ApiResult } from "@/types";

export async function GET(): Promise<NextResponse<ApiResult<Track | null>>> {
  const session = await auth();

  if (!session?.user?.id) {
    return NextResponse.json({ ok: false, error: "Unauthorized" }, { status: 401 });
  }
  const spotifyAccessToken = await getSpotifyAccessTokenForUser(session.user.id);
  if (!spotifyAccessToken) {
    return NextResponse.json({ ok: true, data: null });
  }

  try {
    const playing = await getCurrentlyPlaying(spotifyAccessToken);

    if (!playing?.item || !playing.is_playing) {
      return NextResponse.json({ ok: true, data: null });
    }

    const track = playing.item;
    const durationMs = track.duration_ms;
    const progressMs = playing.progress_ms ?? 0;

    const result: Track = {
      id: track.id,
      title: track.name,
      artist: track.artists.map((a) => a.name).join(", "),
      artistId: track.artists[0]?.id,
      album: track.album.name,
      albumArt: getBestImage(track.album.images, 300),
      durationMs,
      durationFormatted: formatDuration(durationMs),
      isEpic: durationMs >= EPIC_TRACK_THRESHOLD_MS,
      playCount: 0,
      completedPlays: 0,
      totalTimeListenedMs: 0,
      lastPlayedAt: null,
      spotifyUrl: track.external_urls.spotify,
      previewUrl: track.preview_url,
      progressMs,
      progressPercent: Math.round((progressMs / durationMs) * 100),
    };

    return NextResponse.json(
      { ok: true, data: result },
      {
        headers: {
          // Light caching so frequent polls don't hammer Spotify
          "Cache-Control": "private, no-store, max-age=0",
        },
      }
    );
  } catch (err) {
    console.error("[GET /api/spotify/now-playing]", err);
    return NextResponse.json({ ok: true, data: null }); // Graceful fallback
  }
}
