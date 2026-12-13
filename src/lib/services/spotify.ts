// =============================================================================
// ODYSSEY TRACKER — SPOTIFY SERVICE
// All Spotify API calls go through this module.
// Uses the access token from the session / JWT — never stores keys client-side.
// =============================================================================

import type {
  SpotifyCurrentlyPlaying,
  SpotifyRecentlyPlayed,
  SpotifyTopTracksResponse,
  SpotifyTopArtistsResponse,
  SpotifyUserProfile,
} from "@/types";

const BASE_URL = "https://api.spotify.com/v1";

// ---------------------------------------------------------------------------
// Generic fetch wrapper with auth header
// ---------------------------------------------------------------------------

async function spotifyFetch<T>(
  endpoint: string,
  accessToken: string,
  options?: RequestInit
): Promise<T> {
  const res = await fetch(`${BASE_URL}${endpoint}`, {
    ...options,
    headers: {
      Authorization: `Bearer ${accessToken}`,
      "Content-Type": "application/json",
      ...options?.headers,
    },
    // Ensure we don't cache stale tokens
    cache: "no-store",
  });

  if (res.status === 204) {
    // No content (e.g. nothing currently playing)
    return null as T;
  }

  if (!res.ok) {
    const error = await res.json().catch(() => ({ error: res.statusText })) as { error: string };
    throw new Error(
      `Spotify API error ${res.status}: ${JSON.stringify(error)}`
    );
  }

  return res.json() as Promise<T>;
}

// ---------------------------------------------------------------------------
// Public API surface
// ---------------------------------------------------------------------------

/** Fetch the authenticated user's Spotify profile. */
export async function getSpotifyProfile(
  accessToken: string
): Promise<SpotifyUserProfile> {
  return spotifyFetch<SpotifyUserProfile>("/me", accessToken);
}

/** Get the currently playing track. Returns null if nothing is playing. */
export async function getCurrentlyPlaying(
  accessToken: string
): Promise<SpotifyCurrentlyPlaying | null> {
  return spotifyFetch<SpotifyCurrentlyPlaying | null>(
    "/me/player/currently-playing",
    accessToken
  );
}

/** Get recently played tracks (up to 50). */
export async function getRecentlyPlayed(
  accessToken: string,
  limit = 50
): Promise<SpotifyRecentlyPlayed> {
  return spotifyFetch<SpotifyRecentlyPlayed>(
    `/me/player/recently-played?limit=${limit}`,
    accessToken
  );
}

/** Get user's top tracks for a given time range. */
export async function getTopTracks(
  accessToken: string,
  timeRange: "short_term" | "medium_term" | "long_term" = "medium_term",
  limit = 50
): Promise<SpotifyTopTracksResponse> {
  return spotifyFetch<SpotifyTopTracksResponse>(
    `/me/top/tracks?time_range=${timeRange}&limit=${limit}`,
    accessToken
  );
}

/** Get user's top artists for a given time range. */
export async function getTopArtists(
  accessToken: string,
  timeRange: "short_term" | "medium_term" | "long_term" = "medium_term",
  limit = 20
): Promise<SpotifyTopArtistsResponse> {
  return spotifyFetch<SpotifyTopArtistsResponse>(
    `/me/top/artists?time_range=${timeRange}&limit=${limit}`,
    accessToken
  );
}

// ---------------------------------------------------------------------------
// Data transformation helpers
// ---------------------------------------------------------------------------

/** Formats milliseconds to "MM:SS" or "H:MM:SS". */
export function formatDuration(ms: number): string {
  const totalSeconds = Math.floor(ms / 1000);
  const hours = Math.floor(totalSeconds / 3600);
  const minutes = Math.floor((totalSeconds % 3600) / 60);
  const seconds = totalSeconds % 60;

  if (hours > 0) {
    return `${hours}:${String(minutes).padStart(2, "0")}:${String(seconds).padStart(2, "0")}`;
  }
  return `${minutes}:${String(seconds).padStart(2, "0")}`;
}

/** Returns the best available image URL from a Spotify images array. */
export function getBestImage(
  images: Array<{ url: string; width: number | null; height: number | null }>,
  preferredSize = 300
): string | null {
  if (!images || images.length === 0) return null;

  // Sort by how close the width is to the preferred size
  const sorted = [...images].sort((a, b) => {
    const aDiff = Math.abs((a.width ?? 640) - preferredSize);
    const bDiff = Math.abs((b.width ?? 640) - preferredSize);
    return aDiff - bDiff;
  });

  return sorted[0]?.url ?? null;
}
