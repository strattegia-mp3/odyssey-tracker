// =============================================================================
// ODYSSEY TRACKER — NEXTAUTH v5 CONFIG
// =============================================================================

import NextAuth from "next-auth";
import SpotifyProvider from "next-auth/providers/spotify";
import Credentials from "next-auth/providers/credentials";
import Nodemailer from "next-auth/providers/nodemailer";
import { PrismaAdapter } from "@auth/prisma-adapter";
import prisma from "@/lib/prisma";
import type { JWT } from "next-auth/jwt";

const SPOTIFY_SCOPES = [
  "user-read-email",
  "user-read-private",
  "user-read-currently-playing",
  "user-read-recently-played",
  "user-top-read",
].join(" ");

const magicLinkProvider =
  process.env.EMAIL_SERVER && process.env.EMAIL_FROM
    ? Nodemailer({
        server: process.env.EMAIL_SERVER,
        from: process.env.EMAIL_FROM,
        maxAge: 24 * 60 * 60,
      })
    : null;

// ---------------------------------------------------------------------------
// Token refresh helper
// ---------------------------------------------------------------------------

async function refreshSpotifyToken(token: JWT): Promise<JWT> {
  if (!token.spotifyRefreshToken) {
    return { ...token, error: "RefreshAccessTokenError" };
  }

  try {
    const response = await fetch("https://accounts.spotify.com/api/token", {
      method: "POST",
      headers: {
        "Content-Type": "application/x-www-form-urlencoded",
        Authorization: `Basic ${Buffer.from(
          `${process.env.SPOTIFY_CLIENT_ID}:${process.env.SPOTIFY_CLIENT_SECRET}`,
        ).toString("base64")}`,
      },
      body: new URLSearchParams({
        grant_type: "refresh_token",
        refresh_token: token.spotifyRefreshToken,
      }),
      cache: "no-store",
    });

    const refreshed = (await response.json()) as {
      access_token: string;
      expires_in: number;
      refresh_token?: string;
      error?: string;
    };

    if (!response.ok || refreshed.error) {
      console.error("[Auth] Spotify refresh failed:", refreshed);
      throw new Error(refreshed.error ?? `HTTP ${response.status}`);
    }

    console.log(
      "[Auth] Token refreshed successfully. Expires in:",
      refreshed.expires_in,
      "s",
    );

    return {
      ...token,
      spotifyAccessToken: refreshed.access_token,
      // Spotify só emite novo refresh_token quando o antigo está próximo de expirar
      spotifyRefreshToken: refreshed.refresh_token ?? token.spotifyRefreshToken,
      // FIX: garantir que o tempo de expiração seja setado em ms a partir de AGORA
      spotifyAccessTokenExpiresAt: Date.now() + refreshed.expires_in * 1000,
      error: undefined,
    };
  } catch (error) {
    console.error("[Auth] Failed to refresh Spotify token:", error);
    // Sinaliza erro para que o cliente possa forçar novo login
    return { ...token, error: "RefreshAccessTokenError" };
  }
}

// ---------------------------------------------------------------------------
// NextAuth config
// ---------------------------------------------------------------------------

export const { handlers, auth, signIn, signOut } = NextAuth({
  adapter: PrismaAdapter(prisma),

  // JWT strategy: o access token do Spotify vive no JWT, não na sessão do DB.
  // Isso permite que o refresh aconteça no edge sem tocar no banco.
  session: {
    strategy: "jwt",
    // FIX DA DURAÇÃO: 60 dias de sessão.
    // O problema de "login muito curto" vinha do maxAge padrão (30 dias)
    // combinado com o fato de que o token JWT expirava após 1h e o refresh
    // não estava sendo persistido corretamente no cookie.
    // Com maxAge: 60 dias e updateAge: 24h, o NextAuth só reescreve o cookie
    // uma vez por dia, não a cada request — menos overhead e sessão mais estável.
    maxAge: 60 * 24 * 60 * 60, // 60 dias em segundos
    updateAge: 24 * 60 * 60, // Reescreve o cookie JWT apenas 1x/dia
  },

  trustHost: true,
  debug: process.env.NODE_ENV === "development",

  providers: [
    ...(magicLinkProvider ? [magicLinkProvider] : []),
    // A lightweight local identity for public ListenBrainz profiles. The client
    // sends a random UUID; it is not a password and never identifies a person.
    // The resulting session remains usable in this browser without Spotify.
    Credentials({
      id: "listenbrainz-guest",
      name: "ListenBrainz",
      credentials: {
        guestId: { label: "Guest ID", type: "text" },
      },
      async authorize(credentials) {
        const guestId = credentials?.guestId;
        if (
          typeof guestId !== "string" ||
          !/^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(guestId)
        ) {
          return null;
        }

        const id = `listenbrainz-${guestId}`;
        return prisma.user.upsert({
          where: { id },
          create: {
            id,
            name: "Viajante ListenBrainz",
            // This journey begins on /sources, so the Spotify/Last.fm
            // onboarding must not block the dashboard APIs.
            onboardingCompletedAt: new Date(),
          },
          update: {},
        });
      },
    }),
    SpotifyProvider({
      clientId: process.env.SPOTIFY_CLIENT_ID!,
      clientSecret: process.env.SPOTIFY_CLIENT_SECRET!,
      authorization: {
        url: "https://accounts.spotify.com/authorize",
        params: {
          scope: SPOTIFY_SCOPES,
          // show_dialog: false  — não forçar re-consentimento em cada login
        },
      },
    }),
  ],

  callbacks: {
    // ------------------------------------------------------------------
    // jwt — chamado a cada request que verifica a sessão
    // ------------------------------------------------------------------
    async jwt({ token, account, user, trigger }) {
      // Primeiro login: popular o token com os dados do Spotify
      if (account?.provider === "spotify" && user) {
        const userId = (user.id ?? token.sub) as string;

        let dbUser = null;
        if (userId) {
          dbUser = await prisma.user
            .findUnique({
              where: { id: userId },
              select: {
                lastFmUsername: true,
                spotifyId: true,
                spotifyProduct: true,
                onboardingCompletedAt: true,
                profileNameSetAt: true,
              },
            })
            .catch(() => null);
        }

        const expiresAt = (account.expires_at ?? 0) * 1000;
        console.log(
          `[Auth] First login. Token expires at: ${new Date(expiresAt).toISOString()}`,
        );

        return {
          ...token,
          sub: userId,
          spotifyAccessToken: account.access_token!,
          spotifyRefreshToken: account.refresh_token!,
          spotifyAccessTokenExpiresAt: expiresAt,
          spotifyId: account.providerAccountId,
          lastFmUsername: dbUser?.lastFmUsername ?? null,
          spotifyProduct: dbUser?.spotifyProduct ?? null,
          onboardingCompleted: !!dbUser?.onboardingCompletedAt,
          profileNameCompleted: !!dbUser?.profileNameSetAt,
        };
      }

      if (account?.provider === "listenbrainz-guest" && user) {
        return {
          ...token,
          sub: user.id,
          onboardingCompleted: true,
          profileNameCompleted: false,
        };
      }

      if (account?.provider === "nodemailer" && user) {
        const dbUser = await prisma.user.update({
          where: { id: user.id },
          data: { onboardingCompletedAt: new Date() },
          select: { lastFmUsername: true, spotifyId: true, spotifyProduct: true, profileNameSetAt: true },
        });
        return {
          ...token,
          sub: user.id,
          lastFmUsername: dbUser.lastFmUsername ?? null,
          spotifyId: dbUser.spotifyId ?? undefined,
          spotifyProduct: dbUser.spotifyProduct ?? null,
          onboardingCompleted: true,
          profileNameCompleted: !!dbUser.profileNameSetAt,
        };
      }

      // FIX: quando o cliente chama useSession().update() (após vincular o
      // Last.fm ou pular o onboarding), o NextAuth dispara o callback jwt
      // com trigger === "update". Buscamos o estado mais recente do DB para
      // que o token reflita onboardingCompleted/lastFmUsername imediatamente
      // — sem isso, o middleware continuaria redirecionando para /onboarding
      // até o token expirar naturalmente.
      if (trigger === "update" && token.sub) {
        const dbUser = await prisma.user
          .findUnique({
            where: { id: token.sub },
            select: { lastFmUsername: true, onboardingCompletedAt: true, profileNameSetAt: true },
          })
          .catch(() => null);

        if (dbUser) {
          token.lastFmUsername = dbUser.lastFmUsername ?? null;
          token.onboardingCompleted = !!dbUser.onboardingCompletedAt;
          token.profileNameCompleted = !!dbUser.profileNameSetAt;
        }
      }

      // Token do Spotify ainda válido (com margem de 2 minutos)
      if (!token.spotifyAccessToken || !token.spotifyRefreshToken) {
        return token;
      }

      if (Date.now() < (token.spotifyAccessTokenExpiresAt ?? 0) - 120_000) {
        return token;
      }

      // Token expirado → tentar refresh
      console.log("[Auth] Access token expired, refreshing...");
      return refreshSpotifyToken(token);
    },

    // ------------------------------------------------------------------
    // session — formata o que o cliente recebe via useSession()
    // ------------------------------------------------------------------
    async session({ session, token }) {
      session.spotifyAccessToken = token.spotifyAccessToken;
      session.error = token.error;

      if (session.user) {
        // FIX: buscar lastFmUsername atualizado do DB (pode ter sido vinculado
        // após o login sem que o JWT seja reemitido)
        const dbUser = await prisma.user
          .findUnique({
            where: { id: token.sub },
            select: {
              id: true,
              spotifyId: true,
              lastFmUsername: true,
              spotifyProduct: true,
              onboardingCompletedAt: true,
              profileNameSetAt: true,
              name: true,
            },
          })
          .catch(() => null);

        session.user.id = token.sub!;
        session.user.spotifyId = dbUser?.spotifyId ?? null;
        session.user.lastFmUsername = dbUser?.lastFmUsername ?? null;
        session.user.lastFmConnected = !!dbUser?.lastFmUsername;
        session.user.spotifyProduct = dbUser?.spotifyProduct ?? null;
        session.user.onboardingCompleted = !!dbUser?.onboardingCompletedAt;
        session.user.profileNameCompleted = !!dbUser?.profileNameSetAt;
        session.user.name = dbUser?.name ?? session.user.name;
      }

      return session;
    },

    // ------------------------------------------------------------------
    // signIn — persiste dados extras do perfil Spotify
    // ------------------------------------------------------------------
    async signIn({ user, account, profile }) {
      if (account?.provider === "spotify" && profile && user.id) {
        const spotifyProfile = profile as {
          id: string;
          display_name?: string;
          country?: string;
          product?: string;
        };

        await prisma.user
          .update({
            where: { id: user.id },
            data: {
              spotifyId: spotifyProfile.id,
              spotifyDisplayName: spotifyProfile.display_name ?? null,
              spotifyCountry: spotifyProfile.country ?? null,
              spotifyProduct: spotifyProfile.product ?? null,
            },
          })
          .catch((err: unknown) => {
            console.warn("[Auth] signIn profile update failed:", err);
          });
      }
      return true;
    },
  },

  pages: {
    signIn: "/login",
    error: "/login",
  },
});
