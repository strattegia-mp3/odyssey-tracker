"use client";

// =============================================================================
// ODYSSEY TRACKER — CLIENT PROVIDERS
// Wraps the app with NextAuth SessionProvider and SWR config.
// Must be a Client Component because SessionProvider uses React context.
// =============================================================================

import { SessionProvider } from "next-auth/react";
import { SWRConfig } from "swr";
import type { ReactNode } from "react";

interface ProvidersProps {
  children: ReactNode;
}

export function Providers({ children }: ProvidersProps) {
  return (
    <SessionProvider>
      <SWRConfig
        value={{
          // Global error handler
          onError: (error: Error) => {
            if (process.env.NODE_ENV === "development") {
              console.error("[SWR Error]", error);
            }
          },
          // Don't revalidate on window focus by default — let each hook decide
          revalidateOnFocus: false,
        }}
      >
        {children}
      </SWRConfig>
    </SessionProvider>
  );
}
