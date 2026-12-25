import { host } from "./host";

/**
 * `fetch` für das AI SDK. Die Oberfläche darf nicht ins Internet und kennt den Schlüssel nicht,
 * deshalb schickt Rust die Anfrage und reicht die Antwort stückweise weiter.
 */
const request = async (_url: unknown, init?: RequestInit): Promise<Response> => {
  const requestId = crypto.randomUUID();
  const { signal } = init ?? {};
  signal?.throwIfAborted();
  const encoder = new TextEncoder();
  let body: ReadableStreamDefaultController<Uint8Array>;
  const stream = new ReadableStream<Uint8Array>({
    start: (controller) => {
      body = controller;
    },
    cancel: () => host.cancelAiRequest(requestId),
  });
  const cancel = () => void host.cancelAiRequest(requestId).catch(() => {});
  signal?.addEventListener("abort", cancel, { once: true });

  return new Promise<Response>((resolve, reject) => {
    const fail = (error: unknown) => {
      signal?.removeEventListener("abort", cancel);
      const reason = signal?.aborted
        ? signal.reason
        : new Error(
            typeof error === "object" && error && "message" in error
              ? String(error.message)
              : String(error),
          );
      reject(reason);
      try {
        body.error(reason);
      } catch {
        // Der Strom war schon zu Ende
      }
    };
    host
      .claudeMessages(
        requestId,
        String(init?.body ?? ""),
        new Headers(init?.headers).get("anthropic-beta"),
        (part) => {
          if (part.type === "head") {
            const headers = new Headers({ "content-type": part.contentType });
            if (part.retryAfter) headers.set("retry-after", part.retryAfter);
            resolve(new Response(stream, { status: part.status, headers }));
          } else if (part.type === "data") body.enqueue(encoder.encode(part.text));
          else {
            signal?.removeEventListener("abort", cancel);
            body.close();
          }
        },
      )
      .catch(fail);
  });
};

// Bun-Typen verlangen zusätzlich `preconnect`
export const claudeFetch: typeof fetch = Object.assign(request, { preconnect: () => {} });
