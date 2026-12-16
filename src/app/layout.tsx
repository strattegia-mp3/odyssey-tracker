// =============================================================================
// ODYSSEY TRACKER — ROOT LAYOUT v2
// Adds: NextAuth SessionProvider, SWR config, fonts, Analytics
// =============================================================================

import type { Metadata, Viewport } from "next";
import { Cinzel, Outfit, Fira_Code } from "next/font/google";
import { GoogleAnalytics } from "@next/third-parties/google";
import { Analytics } from "@vercel/analytics/react";

import { ThemeProvider } from "@/contexts/ThemeContext";
import { LanguageProvider } from "@/contexts/LanguageContext";
import { Providers } from "@/components/Providers";

import "./globals.css";

// ---------------------------------------------------------------------------
// Fonts
// ---------------------------------------------------------------------------

const cinzel = Cinzel({
  subsets: ["latin"],
  weight: ["400", "600", "700", "900"],
  variable: "--font-cinzel",
  display: "swap",
});
const outfit = Outfit({
  subsets: ["latin"],
  weight: ["300", "400", "500", "600"],
  variable: "--font-outfit",
  display: "swap",
});
const firaCode = Fira_Code({
  subsets: ["latin"],
  weight: ["400", "500"],
  variable: "--font-fira-code",
  display: "swap",
});

// ---------------------------------------------------------------------------
// Metadata
// ---------------------------------------------------------------------------

export const metadata: Metadata = {
  title: { default: "Odyssey.fm", template: "%s | Odyssey.fm" },
  applicationName: "Odyssey.fm",
  description:
    "Explore sua jornada musical e faixas épicas com dados públicos do ListenBrainz.",
  metadataBase: new URL(
    process.env.NEXT_PUBLIC_APP_URL ?? "https://odyssey-fm.vercel.app",
  ),
  openGraph: {
    type: "website",
    title: "Odyssey.fm",
    description: "Track your epic music journey.",
    siteName: "Odyssey.fm",
  },
  twitter: {
    card: "summary_large_image",
    title: "Odyssey.fm",
    description: "Sua jornada musical, em contexto.",
  },
  appleWebApp: {
    capable: true,
    title: "Odyssey.fm",
    statusBarStyle: "black-translucent",
  },
  formatDetection: { telephone: false },
  robots: { index: true, follow: true },
};

export const viewport: Viewport = {
  themeColor: [
    { media: "(prefers-color-scheme: dark)", color: "#080b10" },
    { media: "(prefers-color-scheme: light)", color: "#f4f1ee" },
  ],
  width: "device-width",
  initialScale: 1,
};

const GA_ID = process.env.NEXT_PUBLIC_GA_MEASUREMENT_ID ?? "";

// ---------------------------------------------------------------------------
// Layout
// ---------------------------------------------------------------------------

export default function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <html lang="pt-BR" className="dark" suppressHydrationWarning>
      <body
        className={`${cinzel.variable} ${outfit.variable} ${firaCode.variable} font-body antialiased`}
      >
        {/*
          Providers wraps:
          • NextAuth SessionProvider (client component)
          • SWR global config
        */}
        <Providers>
          <ThemeProvider>
            <LanguageProvider>
              <div className="relative z-10">{children}</div>
            </LanguageProvider>
          </ThemeProvider>
        </Providers>

        <Analytics />
        {GA_ID && <GoogleAnalytics gaId={GA_ID} />}
      </body>
    </html>
  );
}
