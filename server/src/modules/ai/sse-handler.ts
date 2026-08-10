import type { FastifyReply } from "fastify";
import type { SSEEvent } from "@character/shared";

/**
 * Sets up SSE headers and returns a send function for streaming events.
 * The send function is passed to the LangGraph state so nodes can emit events.
 *
 * SSE format per W3C spec:
 *   data: <json>\n\n
 *   data: [DONE]\n\n
 */
export function createSSEStream(reply: FastifyReply): {
  send: (event: SSEEvent) => void;
  close: () => void;
} {
  // Take the reply out of Fastify's response pipeline:
  // this route writes the raw stream itself (chunked SSE), and a plain
  // `return reply` would otherwise re-run serialization/onSend hooks.
  reply.hijack();

  // Set SSE headers
  reply.raw.writeHead(200, {
    "Content-Type": "text/event-stream",
    "Cache-Control": "no-cache",
    "Connection": "keep-alive",
    "X-Accel-Buffering": "no", // Disable nginx buffering
  });

  const send = (event: SSEEvent): void => {
    const data = JSON.stringify(event);
    reply.raw.write(`data: ${data}\n\n`);
  };

  const close = (): void => {
    reply.raw.write("data: [DONE]\n\n");
    reply.raw.end();
  };

  return { send, close };
}

/**
 * Simple SSE send function for non-HTTP contexts (testing).
 */
export function createBufferSSEStream(): {
  send: (event: SSEEvent) => void;
  events: SSEEvent[];
  close: () => SSEEvent[];
} {
  const events: SSEEvent[] = [];

  const send = (event: SSEEvent): void => {
    events.push(event);
  };

  const close = (): SSEEvent[] => {
    return events;
  };

  return { send, events, close };
}
