import { useQuery } from "@tanstack/react-query";
import { relaunch } from "@tauri-apps/plugin-process";
import { check, type Update } from "@tauri-apps/plugin-updater";
import { create } from "zustand";
import { inApp } from "@/lib/host";
import { flush } from "@/stores/persistence";

const FOUR_HOURS = 4 * 60 * 60 * 1000;

/** Sucht beim Start und danach alle vier Stunden nach einer neuen Version. */
export const useUpdateCheck = () =>
  useQuery({
    queryKey: ["update"],
    queryFn: () => check(),
    enabled: inApp && !import.meta.env.DEV,
    staleTime: FOUR_HOURS,
    refetchInterval: FOUR_HOURS,
    retry: 1,
  });

type Install = { running: boolean; progress: number; error: string | null };

/** Gemeinsamer Zustand, weil Seitenleiste und Einstellungen dasselbe Update anbieten. progress: 0-100 */
export const useInstall = create<Install>(() => ({ running: false, progress: 0, error: null }));

/** Lädt das Update, installiert es und startet die App neu. */
export async function installUpdate(update: Update): Promise<void> {
  if (useInstall.getState().running) return;
  useInstall.setState({ running: true, progress: 0, error: null });
  try {
    if (!(await flush())) throw new Error("Deine Daten konnten nicht gespeichert werden.");
    let total = 0;
    let received = 0;
    await update.downloadAndInstall((event) => {
      if (event.event === "Started") total = event.data.contentLength ?? 0;
      if (event.event !== "Progress") return;
      received += event.data.chunkLength;
      if (total)
        useInstall.setState({ progress: Math.min(100, Math.round((received / total) * 100)) });
    });
    await relaunch();
  } catch (error) {
    useInstall.setState({ error: error instanceof Error ? error.message : String(error) });
  } finally {
    useInstall.setState({ running: false });
  }
}
