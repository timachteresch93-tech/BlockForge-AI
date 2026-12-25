import { toHostError } from "@/lib/host";

export const abortError = () => new DOMException("Abgebrochen", "AbortError");
export const isAbort = (error: unknown) =>
  error instanceof DOMException && error.name === "AbortError";

export const sleep = (ms: number) => new Promise<void>((resolve) => setTimeout(resolve, ms));

/**
 * Führt einen Tauri-Befehl aus und bricht ihn über `cancel` ab, sobald das Signal auslöst.
 * Abgebrochene Vorgänge enden als AbortError, alles andere als normaler Fehler.
 */
export async function cancellable<T>(
  signal: AbortSignal,
  start: () => Promise<T>,
  cancel: () => Promise<void>,
): Promise<T> {
  if (signal.aborted) throw abortError();
  const stop = () => void cancel().catch(() => {});
  signal.addEventListener("abort", stop);
  try {
    const result = await start();
    if (signal.aborted) throw abortError();
    return result;
  } catch (error) {
    const { cancelled, message } = toHostError(error);
    throw cancelled || signal.aborted || isAbort(error) ? abortError() : new Error(message);
  } finally {
    signal.removeEventListener("abort", stop);
  }
}
