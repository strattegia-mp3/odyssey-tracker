export const runtime = "nodejs";
// =============================================================================
// ODYSSEY TRACKER — GET /api/sync/stream  (Server-Sent Events)
//
// Por que SSE em vez de um único POST bloqueante:
//
//   O sync completo (Spotify + Last.fm com 100k+ scrobbles) pode levar
//   30–120 segundos. Um POST tradicional deixa o usuário olhando para um
//   spinner sem nenhuma informação até o fim — e em conexões lentas, o
//   navegador pode até cortar a requisição antes do servidor terminar.
//
//   Com SSE, o servidor empurra eventos de progresso em tempo real:
//   "Conectando ao Last.fm...", "1.240/8.500 faixas escaneadas, 47 épicas
//   encontradas...", etc. Isso transforma uma espera às escuras em uma
//   barra de progresso real, e a conexão fica aberta (sem timeout de
//   requisição única), o que é mais robusto para o sync de contas com
//   históricos enormes.
//
// O cliente consome isso via EventSource (ver useOdyssey.ts → useSync).
// =============================================================================

import { auth } from "@/lib/auth";
import { syncUserData, type SyncProgressEvent } from "@/lib/services/sync";

export const maxDuration = 300; // 5 minutos — mesmo limite do POST tradicional

function sseEncode(event: string, data: unknown): Uint8Array {
  return new TextEncoder().encode(`event: ${event}\ndata: ${JSON.stringify(data)}\n\n`);
}

export async function GET(): Promise<Response> {
  const session = await auth();

  if (!session?.user?.id) {
    return new Response("Unauthorized", { status: 401 });
  }

  if (session.error === "RefreshAccessTokenError") {
    return new Response("Spotify session expired", { status: 401 });
  }
  if (!session.spotifyAccessToken) {
    return new Response("Spotify is not connected", { status: 400 });
  }

  const userId = session.user.id;
  const spotifyAccessToken = session.spotifyAccessToken;
  const lastFmUsername = session.user.lastFmUsername ?? null;

  const stream = new ReadableStream({
    async start(controller) {
      // Heartbeat para manter a conexão viva em proxies que fecham
      // conexões ociosas (ex: alguns load balancers cortam após 30-60s
      // sem dados). Enviamos um comentário SSE (`: ping`) a cada 15s.
      const heartbeat = setInterval(() => {
        try {
          controller.enqueue(new TextEncoder().encode(": ping\n\n"));
        } catch {
          clearInterval(heartbeat);
        }
      }, 15_000);

      const onProgress = (event: SyncProgressEvent) => {
        try {
          controller.enqueue(sseEncode("progress", event));
        } catch {
          // Stream já fechado (cliente desconectou) — ignorar
        }
      };

      try {
        const result = await syncUserData(userId, spotifyAccessToken, lastFmUsername, onProgress);

        if (result.error) {
          controller.enqueue(sseEncode("error", { message: result.error }));
        } else {
          controller.enqueue(
            sseEncode("complete", { tracksProcessed: result.tracksProcessed }),
          );
        }
      } catch (err) {
        const message = err instanceof Error ? err.message : "Erro desconhecido no sync";
        controller.enqueue(sseEncode("error", { message }));
      } finally {
        clearInterval(heartbeat);
        controller.close();
      }
    },

    cancel() {
      // Cliente desconectou (fechou a aba, navegou para outra página).
      // O syncUserData em si continua rodando até terminar — ele já
      // persiste tudo no banco progressivamente via upserts, então não
      // há trabalho perdido mesmo se o stream for cancelado no meio.
      console.log("[Sync SSE] Cliente desconectou do stream.");
    },
  });

  return new Response(stream, {
    headers: {
      "Content-Type": "text/event-stream",
      "Cache-Control": "no-cache, no-transform",
      Connection: "keep-alive",
      // Evita buffering em proxies reverse (nginx etc.)
      "X-Accel-Buffering": "no",
    },
  });
}
