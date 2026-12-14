// =============================================================================
// ODYSSEY TRACKER — NEXTAUTH v5 CONFIG
// =============================================================================

import NextAuth from "next-auth";
import SpotifyProvider from "next-auth/providers/spotify";
import Nodemailer from "next-auth/providers/nodemailer";
import { PrismaAdapter } from "@auth/prisma-adapter";
import { createHash } from "node:crypto";
import prisma from "@/lib/prisma";

const SPOTIFY_SCOPES = [
  "user-read-email",
  "user-read-private",
  "user-read-currently-playing",
  "user-read-recently-played",
  "user-top-read",
].join(" ");

const MAGIC_LINK_WINDOW_MS = 15 * 60 * 1_000;
const MAGIC_LINK_MAX_ATTEMPTS = 5;

function normalizeEmailAddress(value: string) {
  const normalized = value.trim().toLocaleLowerCase("en-US");
  const at = normalized.lastIndexOf("@");
  if (at <= 0 || at === normalized.length - 1 || normalized.indexOf("@") !== at) {
    throw new Error("E-mail inválido");
  }
  return normalized;
}

function emailIdentifierHash(email: string) {
  const secret = process.env.AUTH_SECRET;
  if (!secret) throw new Error("AUTH_SECRET ausente");
  return createHash("sha256").update(`${secret}:${normalizeEmailAddress(email)}`).digest("hex");
}

/** Atomically reserves a magic-link delivery slot without storing raw email. */
async function reserveMagicLinkDelivery(email: string) {
  const now = new Date();
  const windowStart = new Date(now.getTime() - MAGIC_LINK_WINDOW_MS);
  const identifierHash = emailIdentifierHash(email);

  await prisma.authRateLimit.upsert({
    where: { identifierHash },
    create: { identifierHash, windowStartedAt: now, attempts: 0 },
    update: {},
  });
  await prisma.authRateLimit.updateMany({
    where: { identifierHash, windowStartedAt: { lt: windowStart } },
    data: { windowStartedAt: now, attempts: 0 },
  });
  const reserved = await prisma.authRateLimit.updateMany({
    where: { identifierHash, attempts: { lt: MAGIC_LINK_MAX_ATTEMPTS } },
    data: { attempts: { increment: 1 } },
  });
  return reserved.count === 1;
}

const magicLinkProvider =
  process.env.EMAIL_SERVER && process.env.EMAIL_FROM
    ? Nodemailer({
        server: process.env.EMAIL_SERVER,
        from: process.env.EMAIL_FROM,
        // One use and a short lifetime reduce exposure from stale e-mails.
        maxAge: 10 * 60,
        normalizeIdentifier: normalizeEmailAddress,
      })
    : null;

/**
 * Resolves Spotify credentials only inside server-side route handlers. This
 * prevents the provider access token from ever being exposed by /api/auth/session.
 */
export async function getSpotifyAccessTokenForUser(userId: string): Promise<string | null> {
  const account = await prisma.account.findFirst({
    where: { userId, provider: "spotify" },
    orderBy: { id: "asc" },
    select: { id: true, access_token: true, refresh_token: true, expires_at: true },
  });
  if (!account?.access_token) return null;

  const expiresAtMs = (account.expires_at ?? 0) * 1_000;
  if (!account.refresh_token || Date.now() < expiresAtMs - 120_000) {
    return account.access_token;
  }

  try {
    const response = await fetch("https://accounts.spotify.com/api/token", {
      method: "POST",
      headers: {
        "Content-Type": "application/x-www-form-urlencoded",
        Authorization: `Basic ${Buffer.from(`${process.env.SPOTIFY_CLIENT_ID}:${process.env.SPOTIFY_CLIENT_SECRET}`).toString("base64")}`,
      },
      body: new URLSearchParams({ grant_type: "refresh_token", refresh_token: account.refresh_token }),
      cache: "no-store",
    });
    const refreshed = await response.json() as { access_token?: string; expires_in?: number; refresh_token?: string };
    if (!response.ok || !refreshed.access_token || !refreshed.expires_in) return null;

    await prisma.account.update({
      where: { id: account.id },
      data: {
        access_token: refreshed.access_token,
        refresh_token: refreshed.refresh_token ?? account.refresh_token,
        expires_at: Math.floor(Date.now() / 1_000) + refreshed.expires_in,
      },
    });
    return refreshed.access_token;
  } catch (error) {
    console.error("[Auth] Server-side Spotify refresh failed", error);
    return null;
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
    // Persistente o bastante para uso cotidiano, mas limitada caso um
    // dispositivo seja perdido. E-mail/OAuth continuam sendo a prova de posse.
    maxAge: 30 * 24 * 60 * 60,
    updateAge: 12 * 60 * 60,
  },

  // Vercel protege o Host antes de encaminhar a requisição. Fora dela, uma
  // aplicação em produção precisa declarar explicitamente um host confiável.
  trustHost: process.env.NODE_ENV !== "production" || process.env.VERCEL === "1" || process.env.AUTH_TRUST_HOST === "true",
  useSecureCookies: process.env.NODE_ENV === "production",
  debug: process.env.NODE_ENV === "development",

  providers: [
    ...(magicLinkProvider ? [magicLinkProvider] : []),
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

        return {
          ...token,
          sub: userId,
          spotifyId: account.providerAccountId,
          lastFmUsername: dbUser?.lastFmUsername ?? null,
          spotifyProduct: dbUser?.spotifyProduct ?? null,
          onboardingCompleted: !!dbUser?.onboardingCompletedAt,
          profileNameCompleted: !!dbUser?.profileNameSetAt,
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

      return token;
    },

    // ------------------------------------------------------------------
    // session — formata o que o cliente recebe via useSession()
    // ------------------------------------------------------------------
    async session({ session, token }) {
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
    async signIn({ user, account, profile, email }) {
      if (email?.verificationRequest) {
        try {
          if (!user.email || !(await reserveMagicLinkDelivery(user.email))) {
            return "/login?error=EmailRateLimit";
          }
        } catch (error) {
          // Fail closed: never issue an unthrottled ownership link if the
          // database or signing secret is unavailable.
          console.error("[Auth] Magic-link throttle unavailable", error);
          return false;
        }
      }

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
