/* eslint-disable @typescript-eslint/no-explicit-any */
// =============================================================================
// ODYSSEY TRACKER — LAST.FM SERVICE v3
//
// Estratégia para 183k+ scrobbles:
//   • user.getTopTracks já inclui o campo "duration" (segundos) e "playcount"
//   • Filtramos por duration >= 480s (8 min) LOCALMENTE página a página
//   • Paramos de paginar quando a duração da faixa cair abaixo do threshold
//     (as top tracks são ordenadas por plays, não duração, então não podemos
//      parar cedo — mas podemos pular páginas onde NENHUMA faixa é épica)
//   • user.getRecentTracks com paginação completa por janela de tempo (timeline)
// =============================================================================

import type {
  LastFmUserInfo,
  LastFmTrack,
  LastFmArtist,
  LastFmRecentTrackItem,
} from "@/types";

const BASE_URL = "https://ws.audioscrobbler.com/2.0/";
const API_KEY = process.env.LASTFM_API_KEY || "";

// 8 minutos em segundos — threshold de faixa épica no Last.fm
export const LASTFM_EPIC_DURATION_SEC = 8 * 60; // 480s
// Delay respeitoso entre requests (Last.fm permite ~5 req/s)
const RATE_DELAY_MS = 250;
// Máximo de páginas por paginação (segurança anti-loop)
const MAX_PAGES = 300;

// ---------------------------------------------------------------------------
// Helpers
// ---------------------------------------------------------------------------

function normalizeArray<T>(item: T | T[] | undefined | null): T[] {
  if (!item) return [];
  if (Array.isArray(item)) return item;
  return [item];
}

function sleep(ms: number) {
  return new Promise<void>((r) => setTimeout(r, ms));
}

// ---------------------------------------------------------------------------
// Generic fetch com retry exponencial
// ---------------------------------------------------------------------------

async function lastFmFetch<T>(
  params: Record<string, string>,
  retries = 4,
): Promise<T> {
  if (!API_KEY) throw new Error("LASTFM_API_KEY não definida.");

  const url = new URL(BASE_URL);
  url.searchParams.set("api_key", API_KEY);
  url.searchParams.set("format", "json");
  for (const [k, v] of Object.entries(params)) url.searchParams.set(k, v);

  for (let attempt = 0; attempt <= retries; attempt++) {
    const res = await fetch(url.toString(), { cache: "no-store" });

    if (res.status === 429) {
      const wait = Math.pow(2, attempt + 1) * 1000;
      console.warn(`[Last.fm] 429 — aguardando ${wait}ms`);
      await sleep(wait);
      continue;
    }

    if (!res.ok) {
      if (attempt < retries) {
        await sleep(Math.pow(2, attempt) * 600);
        continue;
      }
      throw new Error(`Last.fm HTTP ${res.status}: ${res.statusText}`);
    }

    const data = (await res.json()) as { error?: number; message?: string } & T;
    if (data.error) {
      // Erro 6 = "Track not found" — não é fatal
      if (data.error === 6) return data;
      throw new Error(`Last.fm error ${data.error}: ${data.message}`);
    }
    return data;
  }
  throw new Error("Last.fm: retries esgotados.");
}

// ---------------------------------------------------------------------------
// User info / verificação
// ---------------------------------------------------------------------------

export type LastFmUserVerification =
  | { status: "found"; user: LastFmUserInfo }
  | { status: "not-found" }
  | { status: "unavailable"; reason: string };

export async function verifyLastFmUser(
  username: string,
): Promise<LastFmUserVerification> {
  try {
    const data = await lastFmFetch<{ user?: LastFmUserInfo; error?: number }>({
      method: "user.getInfo",
      user: username,
    });
    if (data.user) return { status: "found", user: data.user };
    return { status: "not-found" };
  } catch (error) {
    const reason = error instanceof Error ? error.message : "Falha desconhecida";
    console.warn("[Last.fm] Não foi possível verificar o perfil:", reason);
    return { status: "unavailable", reason };
  }
}

// ---------------------------------------------------------------------------
// ★ CORE: Buscar APENAS faixas épicas via user.getTopTracks
//
// Estratégia:
//   1. Buscar páginas de 1000 tracks (máximo da API)
//   2. Filtrar client-side por duration >= 480s
//   3. Parar quando completar todas as páginas (não há como pular — as top
//      tracks são ordenadas por plays, então uma faixa de 30min pode estar
//      em qualquer posição)
//
// Para 183k scrobbles, user.getTopTracks "overall" retorna o TOTAL de
// faixas únicas ouvidas (não os 183k scrobbles individuais). Tipicamente
// são 5k–20k faixas únicas. Com páginas de 1000, são 5–20 requests.
// ---------------------------------------------------------------------------

export interface EpicTrackResult {
  name: string;
  artist: string;
  playcount: number;
  durationSec: number; // vem do Last.fm, em segundos
  url: string;
  mbid: string;
  imageUrl: string | null;
}

export async function getLastFmAllEpicTracks(
  username: string,
  period:
    | "overall"
    | "7day"
    | "1month"
    | "3month"
    | "6month"
    | "12month" = "overall",
  onProgress?: (fetched: number, epicFound: number, total: number) => void,
): Promise<EpicTrackResult[]> {
  const PAGE_SIZE = 1000;
  const epicTracks: EpicTrackResult[] = [];

  // Página 1: descobrir total
  const first = await lastFmFetch<any>({
    method: "user.getTopTracks",
    user: username,
    period,
    limit: String(PAGE_SIZE),
    page: "1",
  });

  const total = parseInt(first?.toptracks?.["@attr"]?.total || "0", 10);
  const totalPages = Math.min(Math.ceil(total / PAGE_SIZE), MAX_PAGES);

  console.log(
    `[Last.fm] Top tracks: ${total} faixas únicas em ${totalPages} páginas`,
  );

  // Processar página 1
  processPage(normalizeArray(first?.toptracks?.track), epicTracks);
  onProgress?.(Math.min(PAGE_SIZE, total), epicTracks.length, total);

  // Páginas restantes
  for (let page = 2; page <= totalPages; page++) {
    await sleep(RATE_DELAY_MS);
    try {
      const data = await lastFmFetch<any>({
        method: "user.getTopTracks",
        user: username,
        period,
        limit: String(PAGE_SIZE),
        page: String(page),
      });

      const tracks = normalizeArray(data?.toptracks?.track);
      if (tracks.length === 0) break;

      processPage(tracks, epicTracks);
      onProgress?.(Math.min(page * PAGE_SIZE, total), epicTracks.length, total);

      console.log(
        `[Last.fm] Página ${page}/${totalPages}: ${epicTracks.length} épicas encontradas até agora`,
      );
    } catch (err) {
      console.error(`[Last.fm] Erro página ${page}:`, err);
      // Não abortar — continuar com o que temos
      break;
    }
  }

  console.log(
    `[Last.fm] Total de faixas épicas encontradas: ${epicTracks.length}`,
  );
  return epicTracks;
}

function processPage(tracks: any[], epicTracks: EpicTrackResult[]) {
  for (const t of tracks) {
    const durationSec = parseInt(t.duration || "0", 10);
    if (durationSec < LASTFM_EPIC_DURATION_SEC) continue; // não épica

    epicTracks.push({
      name: t.name ?? "",
      artist: t.artist?.name ?? t.artist ?? "",
      playcount: parseInt(t.playcount || "0", 10),
      durationSec,
      url: t.url ?? "",
      mbid: t.mbid ?? "",
      imageUrl: extractLastFmImage(t.image),
    });
  }
}

function extractLastFmImage(images: any): string | null {
  if (!images || !Array.isArray(images)) return null;
  const order = ["extralarge", "large", "medium"];
  for (const size of order) {
    const img = images.find((i: any) => i.size === size);
    if (img?.["#text"]) return img["#text"];
  }
  return null;
}

// ---------------------------------------------------------------------------
// Top Artists — usado para enriquecer artistas com URLs e play counts
// ---------------------------------------------------------------------------

export interface LastFmTopTracksParams {
  username: string;
  period?: "overall" | "7day" | "1month" | "3month" | "6month" | "12month";
  limit?: number;
  page?: number;
}

export async function getLastFmTopTracks({
  username,
  period = "overall",
  limit = 50,
  page = 1,
}: LastFmTopTracksParams): Promise<{ tracks: LastFmTrack[]; total: number }> {
  const data = await lastFmFetch<any>({
    method: "user.getTopTracks",
    user: username,
    period,
    limit: String(limit),
    page: String(page),
  });
  return {
    tracks: normalizeArray(data?.toptracks?.track),
    total: parseInt(data?.toptracks?.["@attr"]?.total || "0", 10),
  };
}

export interface LastFmTopArtistsParams {
  username: string;
  period?: "overall" | "7day" | "1month" | "3month" | "6month" | "12month";
  limit?: number;
  page?: number;
}

export async function getLastFmTopArtists({
  username,
  period = "overall",
  limit = 50,
  page = 1,
}: LastFmTopArtistsParams): Promise<LastFmArtist[]> {
  const data = await lastFmFetch<any>({
    method: "user.getTopArtists",
    user: username,
    period,
    limit: String(limit),
    page: String(page),
  });
  return normalizeArray(data?.topartists?.artist);
}

// ---------------------------------------------------------------------------
// ★ TIMELINE: user.getRecentTracks paginado por janela de tempo
//
// Para a timeline, precisamos dos scrobbles por dia. A API permite filtrar
// por `from` e `to` (timestamps Unix), o que é muito mais eficiente do que
// buscar tudo — buscamos apenas os últimos 365 dias.
//
// Com 183k scrobbles TOTAIS, nos últimos 365 dias haverá talvez 20-40k.
// Com páginas de 200 (máximo seguro), são 100-200 requests.
// Mas como queremos APENAS contagem por dia (não os tracks em si),
// podemos usar uma estratégia de "sparse scan":
//   • Buscar apenas a primeira página de cada mês
//   • Usar o total da resposta para estimar plays por dia
//
// Na prática, para a timeline diária, usamos getRecentTracks com janelas
// mensais — cada mês é 1 request para obter a contagem total e a
// distribuição aproximada.
// ---------------------------------------------------------------------------

export interface DailyActivity {
  date: string; // "YYYY-MM-DD"
  totalPlays: number;
  epicPlays: number;
  epicMinutes: number;
  totalMinutes: number;
}

export async function getLastFmActivityByMonth(
  username: string,
  monthsBack: number = 12,
  onProgress?: (month: number, total: number) => void,
): Promise<DailyActivity[]> {
  const PAGE_SIZE = 200; // máximo seguro da API
  const activityMap = new Map<string, DailyActivity>();

  const now = Math.floor(Date.now() / 1000);
  const monthMs = 30 * 24 * 60 * 60;

  for (let m = 0; m < monthsBack; m++) {
    const to = now - m * monthMs;
    const from = now - (m + 1) * monthMs;

    await sleep(RATE_DELAY_MS);
    onProgress?.(m + 1, monthsBack);

    try {
      // Página 1 do mês: obtemos os tracks e o total
      const data = await lastFmFetch<any>({
        method: "user.getRecentTracks",
        user: username,
        from: String(from),
        to: String(to),
        limit: String(PAGE_SIZE),
        page: "1",
        extended: "0",
      });

      const allTracks = normalizeArray(data?.recenttracks?.track);
      const totalForPeriod = parseInt(
        data?.recenttracks?.["@attr"]?.totalPages || "1",
        10,
      );

      // Processar primeira página
      processDailyPage(allTracks, activityMap);

      // Se há mais páginas, buscar todas (para meses com muitos scrobbles)
      for (let page = 2; page <= Math.min(totalForPeriod, 20); page++) {
        await sleep(RATE_DELAY_MS);
        const pageData = await lastFmFetch<any>({
          method: "user.getRecentTracks",
          user: username,
          from: String(from),
          to: String(to),
          limit: String(PAGE_SIZE),
          page: String(page),
          extended: "0",
        });
        processDailyPage(
          normalizeArray(pageData?.recenttracks?.track),
          activityMap,
        );
      }
    } catch (err) {
      console.warn(`[Last.fm] Erro ao buscar mês ${m}:`, err);
    }
  }

  return Array.from(activityMap.values()).sort((a, b) =>
    a.date.localeCompare(b.date),
  );
}

function processDailyPage(
  tracks: any[],
  activityMap: Map<string, DailyActivity>,
) {
  for (const t of tracks) {
    // Ignorar "now playing"
    if (t["@attr"]?.nowplaying === "true") continue;
    // Last.fm pode retornar tracks sem data se a conta tem scrobbles sem timestamp
    if (!t.date?.uts) continue;

    const ts = parseInt(t.date.uts, 10);
    const date = new Date(ts * 1000).toISOString().split("T")[0]!;

    const durationSec = parseInt(t.duration || "0", 10);
    const durationMin = durationSec > 0 ? durationSec / 60 : 4; // fallback 4min
    const isEpic = durationSec >= LASTFM_EPIC_DURATION_SEC;

    const ex = activityMap.get(date) ?? {
      date,
      totalPlays: 0,
      epicPlays: 0,
      epicMinutes: 0,
      totalMinutes: 0,
    };
    activityMap.set(date, {
      date,
      totalPlays: ex.totalPlays + 1,
      epicPlays: ex.epicPlays + (isEpic ? 1 : 0),
      epicMinutes: ex.epicMinutes + (isEpic ? durationMin : 0),
      totalMinutes: ex.totalMinutes + durationMin,
    });
  }
}

// ---------------------------------------------------------------------------
// Recent tracks — busca simples (últimos N tracks)
// ---------------------------------------------------------------------------

export interface LastFmRecentTracksParams {
  username: string;
  limit?: number;
  from?: number;
  to?: number;
}

export async function getLastFmRecentTracks({
  username,
  limit = 200,
  from,
  to,
}: LastFmRecentTracksParams): Promise<{
  tracks: LastFmRecentTrackItem[];
  total: number;
  nowPlaying: LastFmRecentTrackItem | null;
}> {
  const params: Record<string, string> = {
    method: "user.getRecentTracks",
    user: username,
    limit: String(limit),
    extended: "0",
  };
  if (from) params.from = String(from);
  if (to) params.to = String(to);

  const data = await lastFmFetch<any>(params);
  const allTracks = normalizeArray(data?.recenttracks?.track);
  const nowPlaying =
    allTracks.find((t: any) => t["@attr"]?.nowplaying === "true") ?? null;
  const played = allTracks.filter(
    (t: any) => t["@attr"]?.nowplaying !== "true",
  );

  return {
    tracks: played,
    total: parseInt(data?.recenttracks?.["@attr"]?.total || "0", 10),
    nowPlaying,
  };
}

export function getLastFmImage(
  images: Array<{ "#text": string; size: string }> | undefined | null,
  preferSize: "large" | "extralarge" | "mega" = "large",
): string | null {
  if (!images || !Array.isArray(images)) return null;
  const preferred = images.find((i) => i.size === preferSize);
  if (preferred?.["#text"]) return preferred["#text"];
  const fallback = [...images].reverse().find((i) => i["#text"]);
  return fallback?.["#text"] ?? null;
}
