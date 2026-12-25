import { useMutation, useQuery } from "@tanstack/react-query";
import { relaunch } from "@tauri-apps/plugin-process";
import { check, type Update } from "@tauri-apps/plugin-updater";
import { useState } from "react";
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

/** Lädt das Update, installiert es und startet die App neu. progress: 0-100 */
export function useInstallUpdate() {
  const [progress, setProgress] = useState(0);
  const mutation = useMutation({
    mutationFn: async (update: Update) => {
      setProgress(0);
      if (!(await flush())) throw new Error("Deine Daten konnten nicht gespeichert werden.");
      let total = 0;
      let received = 0;
      await update.downloadAndInstall((event) => {
        if (event.event === "Started") total = event.data.contentLength ?? 0;
        if (event.event !== "Progress") return;
        received += event.data.chunkLength;
        if (total) setProgress(Math.min(100, Math.round((received / total) * 100)));
      });
      await relaunch();
    },
  });
  return { ...mutation, progress };
}
