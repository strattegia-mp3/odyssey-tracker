import { normalizeMusicBrainzId, normalizeMusicText, sanitizeMusicText } from "@/lib/services/music-normalization";

const BASE_URL = "https://api.listenbrainz.org/1";
const USER_AGENT = "OdysseyTracker/0.1 (https://odyssey-tracker.vercel.app)";

type RawListen = { listened_at?: number; track_metadata?: { track_name?: string; artist_name?: string; release_name?: string; additional_info?: { recording_mbid?: string; duration_ms?: number | string; duration?: number | string } } };

export type ListenBrainzPreview = { username: string; totalListens: number; firstListenAt: string | null; lastListenAt: string | null; topArtists: Array<{ name: string; listens: number }>; dataReady: boolean };

async function request<T>(path: string): Promise<T | null> {
  const response = await fetch(`${BASE_URL}${path}`, { headers: { "User-Agent": USER_AGENT, Accept: "application/json" }, cache: "no-store" });
  if (response.status === 204) return null;
  if (response.status === 404) throw new Error("Usuário não encontrado no ListenBrainz.");
  if (response.status === 429) throw new Error("O ListenBrainz pediu uma pausa. Tente novamente em instantes.");
  if (!response.ok) throw new Error("Não foi possível consultar o ListenBrainz agora.");
  return response.json() as Promise<T>;
}

export async function getListenBrainzPreview(username: string): Promise<ListenBrainzPreview> {
  const encodedUsername = encodeURIComponent(username);
  // The stats aggregation endpoints can legitimately return an empty all-time
  // bucket for an otherwise public profile. The listen-count and listens
  // endpoints are the canonical source for the data this app imports.
  const [countResponse, recent] = await Promise.all([
    request<{ payload?: { count?: number | string } }>(`/user/${encodedUsername}/listen-count`),
    getListenBrainzListenPage(username, { count: 100 }),
  ]);
  const artists = new Map<string, number>();
  for (const listen of recent.listens) {
    artists.set(listen.artistName, (artists.get(listen.artistName) ?? 0) + 1);
  }
  const count = Number(countResponse?.payload?.count ?? 0);
  const newest = recent.listens.reduce<Date | null>((latest, listen) => !latest || listen.listenedAt > latest ? listen.listenedAt : latest, null);
  return {
    username,
    totalListens: Number.isFinite(count) ? count : 0,
    firstListenAt: null,
    lastListenAt: newest?.toISOString() ?? null,
    topArtists: [...artists.entries()].sort(([, a], [, b]) => b - a).slice(0, 3).map(([name, listens]) => ({ name, listens })),
    dataReady: recent.scanned > 0 || Number.isFinite(count),
  };
}

export type NormalizedListen = { listenedAt: Date; trackName: string; artistName: string; releaseName: string | null; recordingMbid: string | null; durationMs: number | null; dedupeKey: string };

export type ListenBrainzListenPage = {
  listens: NormalizedListen[];
  scanned: number;
  oldestTimestamp: number | null;
};

/**
 * Fetch one descending page of public listens. `maxTimestamp` is exclusive,
 * which makes the oldest event in a page a durable cursor for the next one.
 */
export async function getListenBrainzListenPage(
  username: string,
  { count = 100, maxTimestamp, minTimestamp }: { count?: number; maxTimestamp?: number; minTimestamp?: number } = {},
): Promise<ListenBrainzListenPage> {
  if (maxTimestamp && minTimestamp) throw new Error("Use apenas um limite de tempo por consulta ao ListenBrainz.");
  const params = new URLSearchParams({ count: String(Math.min(Math.max(count, 1), 1000)) });
  if (maxTimestamp) params.set("max_ts", String(Math.floor(maxTimestamp)));
  if (minTimestamp) params.set("min_ts", String(Math.floor(minTimestamp)));
  const response = await fetch(`${BASE_URL}/user/${encodeURIComponent(username)}/listens?${params}`, { headers: { "User-Agent": USER_AGENT, Accept: "application/json" }, cache: "no-store" });
  if (response.status === 404) throw new Error("Usuário não encontrado no ListenBrainz.");
  if (response.status === 429) throw new Error("O ListenBrainz pediu uma pausa. Tente novamente em instantes.");
  if (!response.ok) throw new Error("Não foi possível importar as escutas do ListenBrainz agora.");
  const data = await response.json() as { payload?: { listens?: RawListen[] } };
  const rawListens = data.payload?.listens ?? [];
  const timestamps = rawListens.flatMap((listen) => typeof listen.listened_at === "number" ? [listen.listened_at] : []);
  const listens = rawListens.flatMap((listen) => {
    const metadata = listen.track_metadata;
    if (!listen.listened_at || !metadata?.track_name || !metadata.artist_name) return [];
    const trackName = sanitizeMusicText(metadata.track_name);
    const artistName = sanitizeMusicText(metadata.artist_name);
    const releaseName = sanitizeMusicText(metadata.release_name);
    if (!trackName || !artistName) return [];
    const recordingMbid = normalizeMusicBrainzId(metadata.additional_info?.recording_mbid);
    const rawDuration = metadata.additional_info?.duration_ms ?? metadata.additional_info?.duration;
    const duration = typeof rawDuration === "string" ? Number(rawDuration) : rawDuration;
    // A duration beyond two hours almost always represents malformed source
    // metadata rather than a recording length. Keep the listen, not the value.
    const durationMs = typeof duration === "number" && Number.isFinite(duration) && duration > 0 && duration <= 7_200_000 ? Math.round(duration) : null;
    const listenedAt = new Date(listen.listened_at * 1000);
    const identity = recordingMbid ?? `${normalizeMusicText(trackName)}:${normalizeMusicText(artistName)}`;
    return [{ listenedAt, trackName, artistName, releaseName, recordingMbid, durationMs, dedupeKey: `${listen.listened_at}:${identity}` }];
  });
  return { listens, scanned: rawListens.length, oldestTimestamp: timestamps.length ? Math.min(...timestamps) : null };
}

export async function getRecentListenBrainzListens(username: string): Promise<NormalizedListen[]> {
  const page = await getListenBrainzListenPage(username, { count: 100 });
  return page.listens;
}
