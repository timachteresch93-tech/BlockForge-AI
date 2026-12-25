import { toast } from "sonner";
import { bytesToBase64 } from "@/domain/project";
import { host, inApp, toHostError } from "@/lib/host";

/** Speichert eine Datei über den Windows-Dialog, im Browser als Download. */
export async function saveFile(name: string, data: Uint8Array | string): Promise<boolean> {
  const bytes = typeof data === "string" ? new TextEncoder().encode(data) : data;
  try {
    if (inApp) return await host.saveFile(name, bytesToBase64(bytes));
    const url = URL.createObjectURL(new Blob([Uint8Array.from(bytes)]));
    const link = document.createElement("a");
    link.href = url;
    link.download = name;
    link.click();
    setTimeout(() => URL.revokeObjectURL(url), 4000);
    return true;
  } catch (error) {
    toast.error(`Speichern fehlgeschlagen: ${toHostError(error).message}`);
    return false;
  }
}
