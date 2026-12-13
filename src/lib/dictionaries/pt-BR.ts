// =============================================================================
// ODYSSEY TRACKER — DICTIONARY: PT-BR
// =============================================================================

import type { LanguageDictionary } from "@/types";

export const ptBR: LanguageDictionary = {
  nav: {
    brand: "Odyssey Tracker",
    tagline: "Sua jornada épica em dados",
    toggleTheme: "Alternar tema",
    toggleLanguage: "Switch to English",
    dashboard: "Dashboard",
    profile: "Perfil",
    signOut: "Sair",
  },

  auth: {
    loginTitle: "Entre na sua Odisseia",
    loginSubtitle:
      "Conecte seu Spotify para analisar suas jornadas musicais mais longas e épicas.",
    loginButton: "Entrar com Spotify",
    loginFooter: "Nós não modificamos suas playlists ou dados do Spotify.",
    connecting: "Conectando...",
    loginError: "Erro ao conectar. Tente novamente.",
    lastFmConnect: "Vincular Last.fm",
    lastFmConnected: "Last.fm conectado",
    lastFmOptional:
      "Vincule sua conta do Last.fm para métricas de reprodução mais precisas.",
    lastFmDisconnect: "Desconectar",
    lastFmUsernameLabel: "Usuário do Last.fm",
    lastFmUsernamePlaceholder: "Digite seu usuário...",
    lastFmSave: "Salvar",
  },

  hero: {
    greeting: "Bem-vindo de volta,",
    subheading:
      "Você investiu tempo real em faixas que poucos têm coragem de ouvir até o fim.",
    lastSync: "Última sincronização",
    syncNow: "Sincronizar agora",
    syncing: "Sincronizando as estrelas...",
    syncError: "A sincronização falhou",
    neverSynced: "Ainda não sincronizado",
  },

  stats: {
    totalEpicTime: "Tempo Épico Total",
    totalEpicTimeUnit: "horas",
    epicTracksPlayed: "Faixas Épicas Reproduzidas",
    longestSession: "Sessão Mais Longa",
    longestSessionUnit: "minutos",
    favoriteEpicArtist: "Artista Épico Favorito",
    avgTrackLength: "Duração Média das Épicas",
    avgTrackLengthUnit: "minutos",
    completionRate: "Taxa de Conclusão",
  },

  tracks: {
    sectionTitle: "Suas Odisseias",
    sectionSubtitle: "Faixas com mais de 8 minutos que você ouviu até o fim.",
    columnTitle: "Faixa",
    columnArtist: "Artista",
    columnAlbum: "Álbum",
    columnDuration: "Duração",
    columnPlays: "Plays",
    emptyState:
      "Nenhuma faixa épica encontrada. Hora de explorar o progressivo!",
    loadingState: "Buscando suas odisseias...",
    viewAll: "Ver todas as faixas",
    noEpicYet: "Nenhuma faixa épica (8+ min) encontrada ainda.",
  },

  timeline: {
    sectionTitle: "Linha do Tempo",
    sectionSubtitle: "Seu consumo de música épica ao longo do tempo.",
    filterWeek: "Semana",
    filterMonth: "Mês",
    filterYear: "Ano",
    hoursLabel: "Horas",
    tooltipPlays: "plays épicos",
    noData: "Sem dados suficientes para este período.",
  },

  artists: {
    sectionTitle: "Mestres do Épico",
    sectionSubtitle: "Os artistas que dominam sua biblioteca de longa duração.",
    playsLabel: "plays",
    hoursLabel: "horas",
  },

  nowPlaying: {
    label: "Tocando agora",
    notPlaying: "Nenhuma música tocando no momento",
    epicBadge: "ÉPICA",
    openSpotify: "Abrir no Spotify",
  },

  shared: {
    loading: "Carregando...",
    error: "Algo deu errado na sua jornada.",
    retry: "Tentar novamente",
    minutes: "min",
    hours: "h",
    plays: "plays",
    rank: "Rank",
    noData: "Sem dados disponíveis",
    connectSpotify: "Conectar Spotify",
    connectLastFm: "Conectar Last.fm",
    optional: "opcional",
  },
};
