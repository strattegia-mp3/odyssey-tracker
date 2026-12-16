// =============================================================================
// ODYSSEY TRACKER — MIDDLEWARE
//
// Fluxo de roteamento baseado em autenticação + onboarding:
//
//   não autenticado          → /login
//   autenticado, sem          → /onboarding (oferece Last.fm, pode pular)
//     onboarding completo
//   autenticado, com          → /dashboard (acesso normal)
//     onboarding completo
//
// O campo `onboardingCompleted` vem direto do JWT (populado no login e
// atualizado via trigger "update" quando o usuário vincula/pula o Last.fm),
// então o middleware nunca precisa consultar o banco — mantém o Edge runtime
// rápido sem round-trip ao Postgres em toda request.
// =============================================================================

import { NextResponse } from "next/server";
import type { NextRequest } from "next/server";
import { getToken } from "next-auth/jwt";

function usesSecureAuthCookie() {
  const authUrl = process.env.AUTH_URL ?? process.env.NEXTAUTH_URL;
  if (!authUrl) return process.env.NODE_ENV === "production";

  try {
    return new URL(authUrl).protocol === "https:";
  } catch {
    return process.env.NODE_ENV === "production";
  }
}

// Rotas que exigem sessão válida (com onboarding completo)
const PROTECTED_PREFIXES = [
  "/dashboard",
  "/library",
  "/reports",
  "/recap",
  "/achievements",
  "/profile",
  "/sources",
  "/welcome",
  "/api/dashboard",
  "/api/sync", // cobre tanto /api/sync (POST legado) quanto /api/sync/stream (SSE)
  "/api/spotify",
  "/api/lastfm",
  "/api/tracks",
  "/api/library",
  "/api/sources",
  "/api/listenbrainz",
  "/api/profile",
  "/api/achievements",
];

// Rotas que exigem apenas sessão válida (onboarding pode estar pendente)
const ONBOARDING_EXEMPT_PREFIXES = [
  "/onboarding",
  "/welcome",
  "/api/onboarding",
  "/api/profile",
  "/api/lastfm", // precisa funcionar DURANTE o onboarding também
];

export default async function proxy(req: NextRequest) {
  // The internal Caddy → Next hop is often HTTP even when the public app is
  // HTTPS. Match the cookie selected by Auth.js from AUTH_URL rather than the
  // reverse-proxy request protocol, otherwise a valid OAuth session looks
  // anonymous to the proxy.
  const cookieName = usesSecureAuthCookie()
    ? "__Secure-authjs.session-token"
    : "authjs.session-token";

  const token = await getToken({
    req,
    secret: process.env.AUTH_SECRET,
    cookieName,
    salt: cookieName,
  });

  const isAuthenticated = !!token;
  const onboardingCompleted = !!token?.onboardingCompleted;
  const profileNameCompleted = !!token?.profileNameCompleted;
  const { pathname } = req.nextUrl;

  const isProtected = PROTECTED_PREFIXES.some((p) => pathname.startsWith(p));
  const isOnboardingExempt = ONBOARDING_EXEMPT_PREFIXES.some((p) => pathname.startsWith(p));

  // ── Não autenticado tentando acessar rota protegida ──────────────────────
  if (isProtected && !isAuthenticated) {
    if (pathname.startsWith("/api/")) {
      const response = NextResponse.json({ ok: false, error: "Unauthorized" }, { status: 401 });
      if (req.cookies.has(cookieName)) response.cookies.delete(cookieName);
      return response;
    }
    const loginUrl = new URL("/login", req.url);
    loginUrl.searchParams.set("callbackUrl", pathname);
    const response = NextResponse.redirect(loginUrl);
    // An invalid/expired JWT cannot be repaired by revisiting a protected
    // route. Clear it once before redirecting so the login page is stable.
    if (req.cookies.has(cookieName)) response.cookies.delete(cookieName);
    return response;
  }

  // ── Autenticado mas com onboarding pendente, tentando rota protegida ────
  // Redireciona para /onboarding ANTES de liberar acesso ao dashboard/API
  // de dados — garante que o usuário vê a oferta do Last.fm uma vez.
  if (isProtected && isAuthenticated && !onboardingCompleted && !isOnboardingExempt) {
    if (pathname.startsWith("/api/")) {
      // APIs de dados retornam 403 com um código que o cliente pode
      // interpretar para redirecionar (em vez de JSON de erro genérico)
      return NextResponse.json(
        { ok: false, error: "Onboarding pending", code: "ONBOARDING_REQUIRED" },
        { status: 403 },
      );
    }
    return NextResponse.redirect(new URL("/onboarding", req.url));
  }

  // ── Perfil: a primeira entrada pede um nome escolhido pelo próprio usuário ──
  if (isProtected && isAuthenticated && onboardingCompleted && !profileNameCompleted && pathname !== "/welcome" && !pathname.startsWith("/api/profile")) {
    if (pathname.startsWith("/api/")) {
      return NextResponse.json(
        { ok: false, error: "Profile name required", code: "PROFILE_NAME_REQUIRED" },
        { status: 403 },
      );
    }
    const welcomeUrl = new URL("/welcome", req.url);
    if (["/sources", "/dashboard", "/library", "/reports", "/recap", "/achievements", "/profile"].includes(pathname)) {
      welcomeUrl.searchParams.set("next", pathname);
    }
    return NextResponse.redirect(welcomeUrl);
  }

  // ── Já logado e com onboarding completo tentando ver /login ou /onboarding ──
  if ((pathname === "/login" || pathname === "/onboarding") && isAuthenticated && onboardingCompleted) {
    return NextResponse.redirect(new URL(profileNameCompleted ? "/dashboard" : "/welcome", req.url));
  }

  if (pathname === "/welcome" && isAuthenticated && profileNameCompleted) {
    // Preserve a safe destination sent by the OAuth flow. This lets a returning
    // ListenBrainz member review their already-linked source instead of being
    // silently sent to the dashboard.
    const next = req.nextUrl.searchParams.get("next");
    const allowedDestinations = new Set([
      "/sources",
      "/dashboard",
      "/library",
      "/reports",
      "/recap",
      "/achievements",
      "/profile",
    ]);
    return NextResponse.redirect(new URL(next && allowedDestinations.has(next) ? next : "/dashboard", req.url));
  }

  // ── Logado mas sem onboarding, tentando ver /login direto ────────────────
  if (pathname === "/login" && isAuthenticated && !onboardingCompleted) {
    return NextResponse.redirect(new URL("/onboarding", req.url));
  }

  return NextResponse.next();
}

export const config = {
  matcher: ["/((?!_next/static|_next/image|favicon.ico|public/).*)"],
};
