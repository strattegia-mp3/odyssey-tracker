import "server-only";

import {
  createCanonicalMusicKey,
  normalizeMusicBrainzId,
  normalizeMusicText,
  normalizeTags,
  normalizedSimilarity,
} from "@/lib/services/music-normalization";

const MUSICBRAINZ_BASE_URL = "https://musicbrainz.org/ws/2";
const COVER_ART_BASE_URL = "https://coverartarchive.org";
const USER_AGENT = "OdysseyTracker/0.1 (https://odyssey-tracker.vercel.app)";
const MIN_REQUEST_INTERVAL_MS = 1_500;
const MAX_RETRIES = 2;
let nextMusicBrainzRequestAt = 0;

export class MusicBrainzRateLimitError extends Error {
  constructor(public readonly retryAfterMs: number) {
    super("MUSICBRAINZ_RATE_LIMIT");
  }
}

export type MusicMetadataCandidate = {
  recordingMbid: string | null;
  releaseMbid: string | null;
  releaseGroupMbid: string | null;
  artistMbids: string[];
  title: string;
  artistName: string;
  albumName: string | null;
  releaseDate: string | null;
  durationMs: number | null;
  tags: string[];
  coverArtUrl: string | null;
  source: "RECORDING_MBID" | "TEXT_SEARCH";
  confidence: number;
  canonicalKey: string;
  qualityScore: number;
  qualityFlags: string[];
};

type MusicBrainzArtist = { id?: string; name?: string };
type MusicBrainzRelease = {
  id?: string;
  title?: string;
  date?: string;
  "release-group"?: { id?: string; "primary-type"?: string };
};
type MusicBrainzRecording = {
  id?: string;
  title?: string;
  length?: number;
  score?: number;
  "artist-credit"?: Array<{ name?: string; artist?: MusicBrainzArtist }>;
  releases?: MusicBrainzRelease[];
  tags?: Array<{ name?: string; count?: number }>;
};

export function createMusicLookupKey(input: {
  recordingMbid?: string | null;
  trackName: string;
  artistName: string;
  releaseName?: string | null;
}) {
  const recordingMbid = normalizeMusicBrainzId(input.recordingMbid);
  if (recordingMbid) return `mbid:${recordingMbid}`;
  // PostgreSQL text cannot contain NUL (\u0000). JSON keeps boundaries between
  // normalized fields without risking ambiguous concatenation or invalid bytes.
  return `text:${JSON.stringify([normalizeMusicText(input.artistName), normalizeMusicText(input.trackName), normalizeMusicText(input.releaseName)])}`;
}

const sleep = (milliseconds: number) => new Promise<void>((resolve) => setTimeout(resolve, milliseconds));

function retryAfterMs(response: Response, attempt: number) {
  const value = response.headers.get("retry-after");
  const seconds = value ? Number(value) : Number.NaN;
  return Number.isFinite(seconds) && seconds > 0
    ? Math.ceil(seconds * 1_000)
    : 3_000 * (attempt + 1);
}

async function waitForGlobalMusicBrainzSlot() {
  const wait = Math.max(0, nextMusicBrainzRequestAt - Date.now());
  if (wait) await sleep(wait);
  nextMusicBrainzRequestAt = Date.now() + MIN_REQUEST_INTERVAL_MS;
}

async function musicBrainzRequest<T>(path: string): Promise<T> {
  for (let attempt = 0; attempt <= MAX_RETRIES; attempt += 1) {
    await waitForGlobalMusicBrainzSlot();
    const response = await fetch(`${MUSICBRAINZ_BASE_URL}${path}`, {
      headers: { Accept: "application/json", "User-Agent": USER_AGENT },
      cache: "no-store",
    });
    if (response.status === 404) throw new Error("METADATA_NOT_FOUND");
    if (response.status === 503 || response.status === 429) {
      const delay = retryAfterMs(response, attempt);
      nextMusicBrainzRequestAt = Math.max(nextMusicBrainzRequestAt, Date.now() + delay);
      if (attempt < MAX_RETRIES) continue;
      throw new MusicBrainzRateLimitError(delay);
    }
    if (!response.ok) throw new Error("MUSICBRAINZ_UNAVAILABLE");
    return response.json() as Promise<T>;
  }
  throw new MusicBrainzRateLimitError(3_000);
}

function chooseRelease(releases: MusicBrainzRelease[] | undefined, wantedAlbum: string | null) {
  if (!releases?.length) return null;
  const wanted = normalizeMusicText(wantedAlbum);
  return releases.find((release) => wanted && normalizeMusicText(release.title) === wanted)
    ?? releases.find((release) => release["release-group"]?.["primary-type"] === "Album")
    ?? releases[0]
    ?? null;
}

function toCandidate(
  recording: MusicBrainzRecording,
  source: MusicMetadataCandidate["source"],
  confidence: number,
  input: { trackName: string; artistName: string; releaseName: string | null },
): MusicMetadataCandidate | null {
  if (!recording.id || !recording.title) return null;
  const release = chooseRelease(recording.releases, input.releaseName);
  const credits = recording["artist-credit"] ?? [];
  const artistName = credits.map((credit) => credit.name ?? credit.artist?.name ?? "").filter(Boolean).join(", ");
  if (!artistName) return null;
  const titleSimilarity = normalizedSimilarity(input.trackName, recording.title);
  const artistSimilarity = normalizedSimilarity(input.artistName, artistName);
  const releaseSimilarity = input.releaseName && release?.title
    ? normalizedSimilarity(input.releaseName, release.title)
    : 1;
  // A text hit must independently resemble both the title and artist. This
  // prevents a high MusicBrainz search score from attaching a cover/remaster
  // or a completely different artist to a user's history.
  if (source === "TEXT_SEARCH" && (titleSimilarity < 0.84 || artistSimilarity < 0.8)) return null;
  const qualityFlags = [
    ...(source === "TEXT_SEARCH" ? ["text_verified"] : ["recording_id_verified"]),
    ...(titleSimilarity < 0.999 ? ["title_variant"] : []),
    ...(artistSimilarity < 0.999 ? ["artist_variant"] : []),
    ...(releaseSimilarity < 0.7 ? ["release_variant"] : []),
    ...(typeof recording.length !== "number" || recording.length <= 0 ? ["duration_missing"] : []),
  ];
  const qualityScore = source === "RECORDING_MBID"
    ? 100
    : Math.min(99, Math.max(0, Math.round(confidence * 0.45 + titleSimilarity * 30 + artistSimilarity * 25)));
  if (source === "TEXT_SEARCH" && qualityScore < 90) return null;
  return {
    recordingMbid: normalizeMusicBrainzId(recording.id),
    releaseMbid: release?.id ?? null,
    releaseGroupMbid: release?.["release-group"]?.id ?? null,
    artistMbids: credits.flatMap((credit) => credit.artist?.id ? [credit.artist.id] : []),
    title: recording.title,
    artistName: artistName || "Artista desconhecido",
    albumName: release?.title ?? input.releaseName,
    releaseDate: release?.date ?? null,
    durationMs: typeof recording.length === "number" && recording.length > 0 ? recording.length : null,
    tags: normalizeTags((recording.tags ?? []).filter((tag) => (tag.count ?? 0) > 0).sort((a, b) => (b.count ?? 0) - (a.count ?? 0)).map((tag) => tag.name)),
    coverArtUrl: release?.id ? `${COVER_ART_BASE_URL}/release/${release.id}/front-250` : null,
    source,
    confidence,
    canonicalKey: createCanonicalMusicKey(input),
    qualityScore,
    qualityFlags,
  };
}

function searchQuery(trackName: string, artistName: string, releaseName: string | null) {
  const terms = [`recording:${JSON.stringify(trackName)}`, `artist:${JSON.stringify(artistName)}`];
  if (releaseName) terms.push(`release:${JSON.stringify(releaseName)}`);
  return encodeURIComponent(terms.join(" AND "));
}

/** Resolve canonical public metadata. An MBID is always preferred; a text
 * search is only accepted for high-score matches, avoiding silent mismatches. */
export async function resolveMusicMetadata(input: {
  recordingMbid: string | null;
  trackName: string;
  artistName: string;
  releaseName: string | null;
}): Promise<MusicMetadataCandidate | null> {
  try {
    if (input.recordingMbid) {
      const recording = await musicBrainzRequest<MusicBrainzRecording>(
        `/recording/${encodeURIComponent(input.recordingMbid)}?inc=artists+releases+tags&fmt=json`,
      );
      return toCandidate(recording, "RECORDING_MBID", 100, input);
    }

    const result = await musicBrainzRequest<{ recordings?: MusicBrainzRecording[] }>(
      `/recording?query=${searchQuery(input.trackName, input.artistName, input.releaseName)}&limit=5&inc=artists+releases+tags&fmt=json`,
    );
    const candidate = result.recordings?.[0];
    const score = Number(candidate?.score ?? 0);
    // MusicBrainz scores 0–100. Text matches need a stricter threshold because
    // imported plays can contain remasters, covers and similarly named tracks.
    if (!candidate || score < 90) return null;
    return toCandidate(candidate, "TEXT_SEARCH", score, input);
  } catch (error) {
    if (error instanceof Error && error.message === "METADATA_NOT_FOUND") return null;
    throw error;
  }
}
