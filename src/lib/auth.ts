// =============================================================================
// ODYSSEY TRACKER — NEXTAUTH v5 CONFIG
// =============================================================================

import NextAuth from "next-auth";
import Nodemailer from "next-auth/providers/nodemailer";
import type { OAuthConfig } from "next-auth/providers";
import { createTransport } from "nodemailer";
import { PrismaAdapter } from "@auth/prisma-adapter";
import { createHash } from "node:crypto";
import prisma from "@/lib/prisma";
import { getMagicLinkSmtpTransport } from "@/lib/magic-link";

const MAGIC_LINK_WINDOW_MS = 15 * 60 * 1_000;
const MAGIC_LINK_MAX_ATTEMPTS = 5;

type MusicBrainzProfile = {
  metabrainz_user_id?: string | number;
  sub?: string | number;
  username?: string;
  email?: string;
  profile?: string;
};

function usesHttpsAuthCookies() {
  const authUrl = process.env.AUTH_URL ?? process.env.NEXTAUTH_URL;
  if (!authUrl) return process.env.NODE_ENV === "production";

  try {
    return new URL(authUrl).protocol === "https:";
  } catch {
    // Keep the production-safe fallback if the environment was malformed.
    return process.env.NODE_ENV === "production";
  }
}

function asNonEmptyString(value: unknown) {
  return typeof value === "string" && value.trim() ? value.trim() : null;
}

/**
 * MusicBrainz returns the username as `sub` from /oauth2/userinfo today, but
 * other MetaBrainz endpoints expose a numeric `sub` plus `username`. Keeping
 * this normalization here makes the login resilient to either valid shape.
 */
function getMusicBrainzIdentity(profile: MusicBrainzProfile) {
  const accountId = profile.metabrainz_user_id ?? profile.sub;
  if (accountId === undefined || accountId === null || String(accountId).trim() === "") {
    throw new Error("MUSICBRAINZ_PROFILE_MISSING_ID");
  }

  const username = asNonEmptyString(profile.username)
    ?? asNonEmptyString(profile.sub)
    ?? null;

  return { accountId: String(accountId), username };
}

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

const smtpTransport = getMagicLinkSmtpTransport();

const magicLinkProvider =
  smtpTransport && process.env.EMAIL_FROM
    ? Nodemailer({
        server: smtpTransport,
        from: process.env.EMAIL_FROM,
        // One use and a short lifetime reduce exposure from stale e-mails.
        maxAge: 10 * 60,
        normalizeIdentifier: normalizeEmailAddress,
        async sendVerificationRequest({ identifier, url, provider }) {
          const transport = createTransport(provider.server);
          try {
            const result = await transport.sendMail({
              to: identifier,
              from: provider.from,
              subject: "Seu link para entrar no Odyssey.fm",
              text: `Entre com segurança no Odyssey.fm: ${url}\n\nEste link expira em 10 minutos e só pode ser usado uma vez.`,
              html: `<p>Entre com segurança no <strong>Odyssey.fm</strong>.</p><p><a href="${url}">Abrir meu acesso</a></p><p>Este link expira em 10 minutos e só pode ser usado uma vez.</p><p>Se você não solicitou este acesso, ignore este e-mail.</p>`,
            });
            const failed = [...(result.rejected ?? []), ...(result.pending ?? [])].filter(Boolean);
            if (failed.length) throw new Error("SMTP_RECIPIENT_REJECTED");
          } catch (error) {
            // Do not leak transport credentials or recipients to a response.
            const code = error instanceof Error && error.message === "SMTP_RECIPIENT_REJECTED"
              ? "SMTP_RECIPIENT_REJECTED"
              : "SMTP_DELIVERY_UNAVAILABLE";
            console.error(`[Auth] Magic-link delivery failed for ${new URL(url).host}: ${code}`);
            throw new Error("EMAIL_DELIVERY_UNAVAILABLE");
          } finally {
            transport.close();
          }
        },
      })
    : null;

const listenBrainzProvider =
  process.env.LISTENBRAINZ_CLIENT_ID && process.env.LISTENBRAINZ_CLIENT_SECRET
    ? ({
        id: "listenbrainz",
        name: "ListenBrainz",
        type: "oauth",
        clientId: process.env.LISTENBRAINZ_CLIENT_ID,
        clientSecret: process.env.LISTENBRAINZ_CLIENT_SECRET,
        authorization: {
          url: "https://musicbrainz.org/oauth2/authorize",
          params: { scope: "profile email", access_type: "offline" },
        },
        token: "https://musicbrainz.org/oauth2/token",
        client: { token_endpoint_auth_method: "client_secret_post" },
        checks: ["pkce", "state"],
        userinfo: {
          url: "https://musicbrainz.org/oauth2/userinfo",
          async request({ tokens }: { tokens: { access_token?: string } }) {
            const response = await fetch("https://musicbrainz.org/oauth2/userinfo", {
              headers: {
                Authorization: `Bearer ${tokens.access_token}`,
                Accept: "application/json",
              },
              cache: "no-store",
            });
            if (!response.ok) throw new Error("LISTENBRAINZ_PROFILE_UNAVAILABLE");
            return response.json() as Promise<MusicBrainzProfile>;
          },
        },
        profile(profile) {
          const identity = getMusicBrainzIdentity(profile);
          return {
            id: identity.accountId,
            name: identity.username ?? `MusicBrainz ${identity.accountId}`,
            email: profile.email ?? null,
            image: null,
          };
        },
      } satisfies OAuthConfig<MusicBrainzProfile>)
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
  // Local Caddy is HTTPS too. Derive the cookie policy from the canonical
  // Auth.js URL instead of NODE_ENV so OAuth state/PKCE cookies are protected
  // and consistently returned to https://odyssey.local.
  useSecureCookies: usesHttpsAuthCookies(),
  debug: process.env.NODE_ENV === "development",

  providers: [
    ...(magicLinkProvider ? [magicLinkProvider] : []),
    ...(listenBrainzProvider ? [listenBrainzProvider] : []),
  ],

  callbacks: {
    // ------------------------------------------------------------------
    // jwt — chamado a cada request que verifica a sessão
    // ------------------------------------------------------------------
    async jwt({ token, account, user, trigger }) {
      // The primary account uses the official MetaBrainz OAuth identity used
      // by ListenBrainz. Its public username is linked as a source on sign-in.
      if (account?.provider === "listenbrainz" && user) {
        const dbUser = await prisma.user.findUnique({
          where: { id: user.id },
          select: { lastFmUsername: true, spotifyId: true, spotifyProduct: true, profileNameSetAt: true },
        });
        return {
          ...token,
          sub: user.id,
          lastFmUsername: dbUser?.lastFmUsername ?? null,
          spotifyId: dbUser?.spotifyId ?? undefined,
          spotifyProduct: dbUser?.spotifyProduct ?? null,
          onboardingCompleted: true,
          profileNameCompleted: !!dbUser?.profileNameSetAt,
        };
      }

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

      if (account?.provider === "listenbrainz" && profile && user.id) {
        const listenBrainzProfile = profile as MusicBrainzProfile;
        // Account creation/linking was already verified by OAuth at this
        // point. Source linking is convenience work, never a reason to deny a
        // legitimate user access when a profile field or optional DB write is
        // unavailable.
        try {
          const { username } = getMusicBrainzIdentity(listenBrainzProfile);
          if (username && /^[a-zA-Z0-9_-]{1,64}$/.test(username)) {
            await prisma.listenBrainzSource.upsert({
              where: { userId_username: { userId: user.id, username } },
              create: { userId: user.id, username, lastPreviewedAt: new Date() },
              update: { lastError: null },
            });
          }
          await prisma.user.update({
            where: { id: user.id },
            data: { onboardingCompletedAt: new Date() },
          });
        } catch (error) {
          console.error("[Auth] Post-login ListenBrainz setup failed; allowing authenticated access", error);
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
