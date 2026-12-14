import "server-only";

const MUSICBRAINZ_BASE_URL = "https://musicbrainz.org/ws/2";
const COVER_ART_BASE_URL = "https://coverartarchive.org";
const USER_AGENT = "OdysseyTracker/0.1 (https://odyssey-tracker.vercel.app)";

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

function clean(value: string): string {
  return value
    .normalize("NFKD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/\s+/g, " ")
    .trim();
}

export function createMusicLookupKey(input: {
  recordingMbid?: string | null;
  trackName: string;
  artistName: string;
  releaseName?: string | null;
}) {
  if (input.recordingMbid) return `mbid:${input.recordingMbid.toLowerCase()}`;
  // PostgreSQL text cannot contain NUL (\u0000). JSON keeps boundaries between
  // normalized fields without risking ambiguous concatenation or invalid bytes.
  return `text:${JSON.stringify([clean(input.artistName), clean(input.trackName), clean(input.releaseName ?? "")])}`;
}

async function musicBrainzRequest<T>(path: string): Promise<T> {
  const response = await fetch(`${MUSICBRAINZ_BASE_URL}${path}`, {
    headers: { Accept: "application/json", "User-Agent": USER_AGENT },
    cache: "no-store",
  });
  if (response.status === 404) throw new Error("METADATA_NOT_FOUND");
  if (response.status === 503 || response.status === 429) throw new Error("MUSICBRAINZ_RATE_LIMIT");
  if (!response.ok) throw new Error("MUSICBRAINZ_UNAVAILABLE");
  return response.json() as Promise<T>;
}

function chooseRelease(releases: MusicBrainzRelease[] | undefined, wantedAlbum: string | null) {
  if (!releases?.length) return null;
  const wanted = clean(wantedAlbum ?? "");
  return releases.find((release) => wanted && clean(release.title ?? "") === wanted)
    ?? releases.find((release) => release["release-group"]?.["primary-type"] === "Album")
    ?? releases[0]
    ?? null;
}

function toCandidate(recording: MusicBrainzRecording, source: MusicMetadataCandidate["source"], confidence: number, wantedAlbum: string | null): MusicMetadataCandidate | null {
  if (!recording.id || !recording.title) return null;
  const release = chooseRelease(recording.releases, wantedAlbum);
  const credits = recording["artist-credit"] ?? [];
  const artistName = credits.map((credit) => credit.name ?? credit.artist?.name ?? "").filter(Boolean).join(", ");
  return {
    recordingMbid: recording.id,
    releaseMbid: release?.id ?? null,
    releaseGroupMbid: release?.["release-group"]?.id ?? null,
    artistMbids: credits.flatMap((credit) => credit.artist?.id ? [credit.artist.id] : []),
    title: recording.title,
    artistName: artistName || "Artista desconhecido",
    albumName: release?.title ?? wantedAlbum,
    releaseDate: release?.date ?? null,
    durationMs: typeof recording.length === "number" && recording.length > 0 ? recording.length : null,
    tags: (recording.tags ?? []).filter((tag) => (tag.count ?? 0) > 0 && tag.name).sort((a, b) => (b.count ?? 0) - (a.count ?? 0)).slice(0, 6).flatMap((tag) => tag.name ? [tag.name] : []),
    coverArtUrl: release?.id ? `${COVER_ART_BASE_URL}/release/${release.id}/front-250` : null,
    source,
    confidence,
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
  if (input.recordingMbid) {
    const recording = await musicBrainzRequest<MusicBrainzRecording>(
      `/recording/${encodeURIComponent(input.recordingMbid)}?inc=artists+releases+tags&fmt=json`,
    );
    return toCandidate(recording, "RECORDING_MBID", 100, input.releaseName);
  }

  const result = await musicBrainzRequest<{ recordings?: MusicBrainzRecording[] }>(
    `/recording?query=${searchQuery(input.trackName, input.artistName, input.releaseName)}&limit=5&inc=artists+releases+tags&fmt=json`,
  );
  const candidate = result.recordings?.[0];
  const score = Number(candidate?.score ?? 0);
  // MusicBrainz scores 0–100. Text matches need a stricter threshold because
  // imported plays can contain remasters, covers and similarly named tracks.
  if (!candidate || score < 90) return null;
  return toCandidate(candidate, "TEXT_SEARCH", score, input.releaseName);
}

/** Keeps calls below MusicBrainz's public one-request-per-second guidance. */
export const waitForMusicBrainzSlot = () => new Promise<void>((resolve) => setTimeout(resolve, 1_100));
