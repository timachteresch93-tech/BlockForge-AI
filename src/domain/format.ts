export const uid = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 7);

export const GIB = 1024 ** 3;
const decimal = (n: number) => n.toFixed(1).replace(".", ",");
export const formatGb = (gigabytes: number) => `${decimal(gigabytes)} GB`;

export function formatSize(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 ** 2) return `${decimal(bytes / 1024)} KB`;
  if (bytes < GIB) return `${decimal(bytes / 1024 ** 2)} MB`;
  return formatGb(bytes / GIB);
}

export const formatDateTime = (ts: number) =>
  new Date(ts).toLocaleString("de-DE", { dateStyle: "medium", timeStyle: "short" });
export const formatClock = (ts: number) => new Date(ts).toLocaleTimeString("de-DE");

/** Restzeit in Worten, leer wenn sie noch nicht sinnvoll schätzbar ist. */
export function formatEta(seconds: number): string {
  if (seconds > 90) return `noch etwa ${Math.round(seconds / 60)} Minuten`;
  return seconds > 5 ? "noch etwa eine Minute" : "";
}
