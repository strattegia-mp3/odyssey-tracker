// =============================================================================
// ODYSSEY TRACKER — COMPLETE TYPE DEFINITIONS v2
// =============================================================================

import type { DefaultSession } from "next-auth";

// ---------------------------------------------------------------------------
// NEXTAUTH SESSION / JWT AUGMENTATION
// Extends the default types so TypeScript knows about our custom fields.
// ---------------------------------------------------------------------------

declare module "next-auth" {
  interface Session extends DefaultSession {
    user: {
      id: string;
      spotifyId: string | null;
      lastFmUsername: string | null;
      lastFmConnected: boolean;
      spotifyProduct: string | null;
      /** true se o usuário já passou pela tela de onboarding (vincular/pular Last.fm) */
      onboardingCompleted: boolean;
      /** true quando o usuário escolheu explicitamente como quer ser chamado */
      profileNameCompleted: boolean;
    } & DefaultSession["user"];
    /** Spotify access token — forwarded to client for direct API calls if needed */
    spotifyAccessToken?: string;
    error?: "RefreshAccessTokenError";
  }

  interface User {
    spotifyId?: string | null;
    lastFmUsername?: string | null;
    spotifyProduct?: string | null;
  }
}

declare module "next-auth/jwt" {
  interface JWT {
    spotifyAccessToken?: string;
    spotifyRefreshToken?: string;
    spotifyAccessTokenExpiresAt?: number; // Unix timestamp ms
    spotifyId?: string;
    lastFmUsername: string | null;
    spotifyProduct: string | null;
    /** true se o usuário já passou pela tela de onboarding */
    onboardingCompleted: boolean;
    /** true quando o usuário concluiu a escolha do nome de perfil */
    profileNameCompleted: boolean;
    error?: "RefreshAccessTokenError";
  }
}

// ---------------------------------------------------------------------------
// LANGUAGE & INTERNATIONALISATION
// ---------------------------------------------------------------------------

export type SupportedLocale = "pt-BR" | "en-US";

export interface LanguageDictionary {
  nav: {
    brand: string;
    tagline: string;
    toggleTheme: string;
    toggleLanguage: string;
    dashboard: string;
    profile: string;
    signOut: string;
  };
  auth: {
    loginTitle: string;
    loginSubtitle: string;
    loginButton: string;
    loginFooter: string;
    connecting: string;
    loginError: string;
    lastFmConnect: string;
    lastFmConnected: string;
    lastFmOptional: string;
    lastFmDisconnect: string;
    lastFmUsernameLabel: string;
    lastFmUsernamePlaceholder: string;
    lastFmSave: string;
  };
  hero: {
    greeting: string;
    subheading: string;
    lastSync: string;
    syncNow: string;
    syncing: string;
    syncError: string;
    neverSynced: string;
  };
  stats: {
    totalEpicTime: string;
    totalEpicTimeUnit: string;
    epicTracksPlayed: string;
    longestSession: string;
    longestSessionUnit: string;
    favoriteEpicArtist: string;
    avgTrackLength: string;
    avgTrackLengthUnit: string;
    completionRate: string;
  };
  tracks: {
    sectionTitle: string;
    sectionSubtitle: string;
    columnTitle: string;
    columnArtist: string;
    columnAlbum: string;
    columnDuration: string;
    columnPlays: string;
    emptyState: string;
    loadingState: string;
    viewAll: string;
    noEpicYet: string;
  };
  timeline: {
    sectionTitle: string;
    sectionSubtitle: string;
    filterWeek: string;
    filterMonth: string;
    filterYear: string;
    hoursLabel: string;
    tooltipPlays: string;
    noData: string;
  };
  artists: {
    sectionTitle: string;
    sectionSubtitle: string;
    playsLabel: string;
    hoursLabel: string;
  };
  nowPlaying: {
    label: string;
    notPlaying: string;
    epicBadge: string;
    openSpotify: string;
  };
  shared: {
    loading: string;
    error: string;
    retry: string;
    minutes: string;
    hours: string;
    plays: string;
    rank: string;
    noData: string;
    connectSpotify: string;
    connectLastFm: string;
    optional: string;
  };
}

// ---------------------------------------------------------------------------
// SPOTIFY API TYPES
// ---------------------------------------------------------------------------

export interface SpotifyImage {
  url: string;
  height: number | null;
  width: number | null;
}

export interface SpotifyArtistSimple {
  id: string;
  name: string;
  external_urls: { spotify: string };
}

export interface SpotifyAlbumSimple {
  id: string;
  name: string;
  album_type: "album" | "single" | "compilation";
  release_date: string;
  images: SpotifyImage[];
  external_urls: { spotify: string };
  artists: SpotifyArtistSimple[];
}

export interface SpotifyTrackFull {
  id: string;
  name: string;
  duration_ms: number;
  explicit: boolean;
  popularity: number;
  preview_url: string | null;
  track_number: number;
  disc_number: number;
  artists: SpotifyArtistSimple[];
  album: SpotifyAlbumSimple;
  external_urls: { spotify: string };
  is_playable?: boolean;
  is_local?: boolean;
}

export interface SpotifyCurrentlyPlaying {
  is_playing: boolean;
  progress_ms: number | null;
  item: SpotifyTrackFull | null;
  timestamp: number;
  context: {
    type: "album" | "artist" | "playlist";
    href: string;
    external_urls: { spotify: string };
  } | null;
}

export interface SpotifyRecentlyPlayedItem {
  track: SpotifyTrackFull;
  played_at: string;
  context: SpotifyCurrentlyPlaying["context"];
}

export interface SpotifyRecentlyPlayed {
  items: SpotifyRecentlyPlayedItem[];
  cursors: { after: string; before: string };
  next: string | null;
  limit: number;
}

export interface SpotifyTopArtistFull {
  id: string;
  name: string;
  genres: string[];
  popularity: number;
  followers: { total: number };
  images: SpotifyImage[];
  external_urls: { spotify: string };
}

export interface SpotifyTopTracksResponse {
  items: SpotifyTrackFull[];
  total: number;
  limit: number;
  offset: number;
  next: string | null;
  previous: string | null;
}

export interface SpotifyTopArtistsResponse {
  items: SpotifyTopArtistFull[];
  total: number;
  limit: number;
  offset: number;
  next: string | null;
}

export interface SpotifyUserProfile {
  id: string;
  display_name: string | null;
  email: string;
  country: string;
  product: string;
  images: SpotifyImage[];
  followers: { total: number };
  external_urls: { spotify: string };
}

// ---------------------------------------------------------------------------
// LAST.FM API TYPES
// ---------------------------------------------------------------------------

export interface LastFmImage {
  "#text": string;
  size: "small" | "medium" | "large" | "extralarge" | "mega" | "";
}

export interface LastFmTrack {
  name: string;
  mbid: string;
  url: string;
  duration: string;
  playcount: string;
  listeners: string;
  artist: { name: string; mbid: string; url: string };
  album?: {
    artist: string;
    title: string;
    mbid: string;
    url: string;
    image: LastFmImage[];
  };
  image: LastFmImage[];
  "@attr"?: { rank?: string; nowplaying?: "true" };
}

export interface LastFmArtist {
  name: string;
  mbid: string;
  url: string;
  playcount: string;
  listeners: string;
  image: LastFmImage[];
  "@attr"?: { rank?: string };
}

export interface LastFmRecentTrackItem extends LastFmTrack {
  date?: { uts: string; "#text": string };
  "@attr"?: { nowplaying: "true" };
}

export interface LastFmUserInfo {
  name: string;
  realname: string;
  url: string;
  image: LastFmImage[];
  playcount: string;
  registered: { "#text": string; unixtime: string };
}

// ---------------------------------------------------------------------------
// APPLICATION DOMAIN TYPES
// ---------------------------------------------------------------------------

/** Minimum duration to qualify as "epic". Exported so it's the single source of truth. */
export const EPIC_TRACK_THRESHOLD_MS = 8 * 60 * 1000; // 8 minutes

/** Normalised track enriched with Odyssey stats. */
export interface Track {
  id: string;
  title: string;
  artist: string;
  artistId?: string;
  album: string;
  albumId?: string;
  albumArt: string | null;
  durationMs: number;
  durationFormatted: string;
  isEpic: boolean;
  playCount: number;
  completedPlays: number;
  totalTimeListenedMs: number;
  lastPlayedAt: string | null;
  spotifyUrl?: string;
  lastFmUrl?: string;
  previewUrl?: string | null;
  progressMs?: number;
  progressPercent?: number;
  metadataSource?: "recording_mbid" | "text_search" | null;
  metadataConfidence?: number | null;
  releaseDate?: string | null;
  tags?: string[];
}

/** Artist with aggregated stats. */
export interface Artist {
  id: string;
  name: string;
  imageUrl: string | null;
  genres: string[];
  totalPlayCount: number;
  totalEpicPlayCount: number;
  totalListeningTimeMs: number;
  epicListeningTimeMs: number;
  spotifyUrl?: string;
  lastFmUrl?: string;
  rank?: number;
}

/** Global dashboard stats. */
export interface OdysseyStats {
  totalEpicListeningTimeMs: number;
  totalEpicTracksPlayed: number;
  longestEpicSessionMs: number;
  favoriteEpicArtist: string | null;
  averageEpicTrackLengthMs: number;
  epicCompletionRate: number; // 0–1
  lastSyncedAt: string | null;
  /** Present for ListenBrainz dashboards, where a public listen can lack duration metadata. */
  totalListens?: number;
  knownDurationPlays?: number;
}

/** A single timeline data point. */
export interface TimelineDataPoint {
  date: string; // "YYYY-MM-DD"
  epicMinutes: number;
  totalMinutes: number;
  epicPlays: number;
  /** Number of raw listens, independent of duration metadata. */
  listenCount?: number;
}

/** Contextual metrics derived only from listens already stored in Odyssey. */
export interface LibraryInsights {
  uniqueTracks: number;
  uniqueArtists: number;
  uniqueAlbums: number;
  activeDays: number;
  firstListenAt: string | null;
  latestListenAt: string | null;
  knownDurationRate: number;
  epicUniqueTracks: number;
  epicListenCount: number;
  epicShareOfKnownDuration: number;
  longestEpic: Pick<Track, "title" | "artist" | "durationMs" | "durationFormatted"> | null;
  averagePlaysPerTrack: number;
  longestStreakDays: number;
  mostActiveDay: { date: string; listens: number } | null;
  mostActiveHour: { hour: number; listens: number } | null;
  topAlbum: { name: string; artist: string; listens: number } | null;
  mbidCoverageRate: number;
  metadataResolvedRate: number;
  metadataResolvedTracks: number;
  metadataPendingTracks: number;
  processedListens: number;
  totalListenEstimate: number | null;
  listenBrainzProcessedRate: number | null;
  historyImportComplete: boolean;
}

export type TimelineFilter = "week" | "month" | "year";

/** Filters supported by the full ListenBrainz library explorer. */
export type LibraryTrackScope = "all" | "epic" | "duration" | "enriched" | "unmatched";
export type LibraryTrackSort = "plays" | "recent" | "duration" | "title";

/** A paginated, aggregated recording from the imported ListenBrainz history. */
export interface LibraryTrack {
  key: string;
  identity: {
    musicMetadataId: string | null;
    recordingMbid: string | null;
    trackName: string;
    artistName: string;
    releaseName: string | null;
  };
  title: string;
  artist: string;
  album: string | null;
  recordingMbid: string | null;
  durationMs: number | null;
  durationFormatted: string;
  playCount: number;
  totalListeningTimeMs: number;
  lastPlayedAt: string;
  metadata: {
    status: "resolved" | "unmatched" | "pending";
    releaseDate: string | null;
    tags: string[];
    coverArtUrl: string | null;
    confidence: number | null;
    qualityScore: number | null;
    qualityFlags: string[];
    quality: "verified" | "review" | "pending" | "unmatched";
    source: "recording_mbid" | "text_search" | null;
  };
}

/** A complete, user-scoped view of one aggregated recording. */
export interface LibraryTrackDetail {
  track: LibraryTrack;
  library: {
    rank: number;
    totalTracks: number;
    totalListens: number;
  };
  epic: {
    isEpic: boolean;
    rank: number | null;
    totalTracks: number;
    knownDurationShare: number | null;
  };
  listening: {
    firstListenedAt: string | null;
    lastListenedAt: string | null;
    totalListeningTimeMs: number;
    recent: Array<{ listenedAt: string; durationMs: number | null }>;
    activity: Array<{ date: string; listens: number }>;
    activityTruncated: boolean;
  };
}

export interface LibraryPage {
  items: LibraryTrack[];
  total: number;
  page: number;
  pageSize: number;
  totalPages: number;
  facets: {
    all: number;
    epic: number;
    duration: number;
    enriched: number;
    unmatched: number;
  };
  quality: {
    verified: number;
    review: number;
    pending: number;
    unmatched: number;
  };
}

export type ListeningReportPeriod = "30d" | "90d" | "year" | "all";

/** Behavioural listening report derived only from imported ListenBrainz events. */
export interface ListeningReport {
  period: ListeningReportPeriod;
  periodLabel: string;
  firstListenAt: string | null;
  latestListenAt: string | null;
  listens: number;
  previousPeriodListens: number | null;
  activeDays: number;
  uniqueTracks: number;
  uniqueArtists: number;
  uniqueAlbums: number;
  knownDurationListens: number;
  totalKnownDurationMs: number;
  epicListens: number;
  longestStreakDays: number;
  currentStreakDays: number;
  averageListensPerActiveDay: number;
  peakDay: { date: string; listens: number } | null;
  peakHour: { hour: number; listens: number } | null;
  favoriteTimeOfDay: { label: string; listens: number } | null;
  dailyActivity: Array<{ date: string; listens: number; epicListens: number }>;
  hourlyActivity: Array<{ hour: number; listens: number }>;
  weekdayActivity: Array<{ weekday: number; label: string; listens: number }>;
  topArtists: Array<{ name: string; listens: number; knownDurationMs: number }>;
  topAlbums: Array<{ name: string; artist: string; listens: number }>;
  topTags: Array<{ name: string; listens: number }>;
}

export type AchievementCategory = "journey" | "consistency" | "discovery" | "epic" | "catalog";
export type AchievementIcon = "spark" | "disc" | "flame" | "compass" | "database" | "trophy";

/** A milestone calculated exclusively from the listens already imported by the user. */
export interface OdysseyAchievement {
  id: string;
  title: string;
  description: string;
  category: AchievementCategory;
  icon: AchievementIcon;
  target: number;
  progress: number;
  unlocked: boolean;
  rarity: "common" | "rare" | "epic" | "legendary";
}

export interface AchievementSummary {
  unlockedCount: number;
  totalCount: number;
  epicScore: number;
  nextAchievement: OdysseyAchievement | null;
}

export interface AchievementData {
  achievements: OdysseyAchievement[];
  summary: AchievementSummary;
}

export interface ProfileData {
  name: string | null;
  email: string | null;
  image: string | null;
  profileNameCompleted: boolean;
  importedListens: number;
  source: {
    username: string;
    importedCount: number;
    totalEstimate: number | null;
    lastImportedAt: string | null;
    importComplete: boolean;
  } | null;
}

/** Full dashboard payload returned by /api/dashboard. */
export interface DashboardData {
  stats: OdysseyStats;
  topEpicTracks: Track[];
  topArtists: Artist[];
  recentEpicTracks: Track[];
  timeline: TimelineDataPoint[];
  currentlyPlaying: Track | null;
  /** Identifies whether metrics are built from normalized scrobbles or legacy Spotify data. */
  dataSource?: "listenbrainz" | "legacy";
  /** Extra library metrics are available when the dashboard is built from ListenBrainz. */
  insights?: LibraryInsights;
}

// ---------------------------------------------------------------------------
// LAST.FM LINK — shape returned by /api/lastfm/connect
// ---------------------------------------------------------------------------

export interface LastFmLinkPayload {
  username: string;
}

export interface LastFmLinkResult {
  success: boolean;
  username?: string;
  error?: string;
}

// ---------------------------------------------------------------------------
// API RESPONSE WRAPPERS
// ---------------------------------------------------------------------------

export type ApiSuccess<T> = { ok: true; data: T };
export type ApiError = { ok: false; error: string; status?: number };
export type ApiResult<T> = ApiSuccess<T> | ApiError;

// ---------------------------------------------------------------------------
// UI / STATE TYPES
// ---------------------------------------------------------------------------

export type Theme = "dark" | "light";

export interface ThemeContextValue {
  theme: Theme;
  toggleTheme: () => void;
}

export interface LanguageContextValue {
  locale: SupportedLocale;
  dict: LanguageDictionary;
  toggleLocale: () => void;
}

export type LoadingState = "idle" | "loading" | "success" | "error";

export interface AsyncState<T> {
  data: T | null;
  status: LoadingState;
  error: string | null;
}

// Sync status passed around the dashboard
export interface SyncState {
  isSyncing: boolean;
  lastSyncedAt: string | null;
  error: string | null;
}
