// =============================================================================
// ODYSSEY TRACKER — PRISMA CLIENT SINGLETON
//
// FIX: Removido "server-only" — esse módulo é importado por auth.ts, que por
// sua vez é importado pelo middleware. O Edge runtime do middleware não aceita
// o marcador server-only e rejeita a importação, quebrando toda a auth.
//
// O Prisma Client com adapter pg roda apenas no Node.js runtime (não Edge),
// portanto as rotas de API e Server Components o usam corretamente.
// O middleware usa getToken() diretamente, sem instanciar o Prisma.
// =============================================================================

import { PrismaClient } from "@/generated/prisma/client";
import { PrismaPg } from "@prisma/adapter-pg";
import { Pool } from "pg";

const prismaClientSingleton = () => {
  const pool = new Pool({ connectionString: process.env.DATABASE_URL });
  const adapter = new PrismaPg(pool);
  return new PrismaClient({ adapter });
};

declare const globalThis: {
  prismaGlobal: ReturnType<typeof prismaClientSingleton>;
} & typeof global;

const prisma = globalThis.prismaGlobal ?? prismaClientSingleton();

export default prisma;

if (process.env.NODE_ENV !== "production") globalThis.prismaGlobal = prisma;
