// =============================================================================
// ODYSSEY TRACKER — DICTIONARY: EN-US
// =============================================================================

import type { LanguageDictionary } from "@/types";

export const enUS: LanguageDictionary = {
  nav: {
    brand: "Odyssey Tracker",
    tagline: "Your epic journey in data",
    toggleTheme: "Toggle theme",
    toggleLanguage: "Mudar para Português",
    dashboard: "Dashboard",
    profile: "Profile",
    signOut: "Sign Out",
  },

  auth: {
    loginTitle: "Enter Your Odyssey",
    loginSubtitle:
      "Connect your Spotify to analyze your longest and most epic musical journeys.",
    loginButton: "Sign in with Spotify",
    loginFooter: "We do not modify your playlists or Spotify data.",
    connecting: "Connecting...",
    loginError: "Error connecting. Try again.",
    lastFmConnect: "Link Last.fm",
    lastFmConnected: "Last.fm connected",
    lastFmOptional:
      "Link your Last.fm account for more accurate playback metrics.",
    lastFmDisconnect: "Disconnect",
    lastFmUsernameLabel: "Last.fm Username",
    lastFmUsernamePlaceholder: "Enter your username...",
    lastFmSave: "Save",
  },

  hero: {
    greeting: "Welcome back,",
    subheading:
      "You've invested real time in tracks that few have the courage to listen all the way through.",
    lastSync: "Last synced",
    syncNow: "Sync now",
    syncing: "Syncing the stars...",
    syncError: "Sync failed",
    neverSynced: "Never synced",
  },

  stats: {
    totalEpicTime: "Total Epic Time",
    totalEpicTimeUnit: "hours",
    epicTracksPlayed: "Epic Tracks Played",
    longestSession: "Longest Session",
    longestSessionUnit: "minutes",
    favoriteEpicArtist: "Favorite Epic Artist",
    avgTrackLength: "Avg. Epic Duration",
    avgTrackLengthUnit: "minutes",
    completionRate: "Completion Rate",
  },

  tracks: {
    sectionTitle: "Your Odysseys",
    sectionSubtitle:
      "Tracks over 8 minutes that you actually listened to all the way through.",
    columnTitle: "Track",
    columnArtist: "Artist",
    columnAlbum: "Album",
    columnDuration: "Duration",
    columnPlays: "Plays",
    emptyState: "No epic tracks found. Time to explore some prog!",
    loadingState: "Fetching your odysseys...",
    viewAll: "View all tracks",
    noEpicYet: "No epic tracks (8+ min) found yet.",
  },

  timeline: {
    sectionTitle: "Timeline",
    sectionSubtitle: "Your epic music consumption over time.",
    filterWeek: "Week",
    filterMonth: "Month",
    filterYear: "Year",
    hoursLabel: "Hours",
    tooltipPlays: "epic plays",
    noData: "Not enough data for this period.",
  },

  artists: {
    sectionTitle: "Masters of Epic",
    sectionSubtitle: "The artists dominating your long-form library.",
    playsLabel: "plays",
    hoursLabel: "hours",
  },

  nowPlaying: {
    label: "Now Playing",
    notPlaying: "Nothing playing right now",
    epicBadge: "EPIC",
    openSpotify: "Open in Spotify",
  },

  shared: {
    loading: "Loading...",
    error: "Something went wrong on your journey.",
    retry: "Try again",
    minutes: "min",
    hours: "h",
    plays: "plays",
    rank: "Rank",
    noData: "No data available",
    connectSpotify: "Connect Spotify",
    connectLastFm: "Connect Last.fm",
    optional: "optional",
  },
};
