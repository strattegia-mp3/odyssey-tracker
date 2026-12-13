// =============================================================================
// ODYSSEY TRACKER — NEXTAUTH ROUTE HANDLER
//
// FIX: Declarar explicitamente o runtime como "nodejs".
// O Prisma Client com driver pg NÃO funciona no Edge runtime do Next.js.
// Sem essa declaração, o Next.js pode tentar compilar a rota com o Edge
// bundler, resultando em erros como "PrismaClient is not defined" ou
// "crypto is not defined".
// =============================================================================

export const runtime = "nodejs";

import { handlers } from "@/lib/auth";

export const { GET, POST } = handlers;
