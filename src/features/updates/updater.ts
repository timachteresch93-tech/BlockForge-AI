import { relaunch } from "@tauri-apps/plugin-process";
import { check, type Update } from "@tauri-apps/plugin-updater";
import { create } from "zustand";
import { inApp } from "@/lib/host";

const CHECK_INTERVAL = 4 * 60 * 60 * 1000;

type UpdaterState = {
  status: "idle" | "checking" | "available" | "installing" | "error";
  update: Update | null;
  /** 0-100 während des Downloads */
  progress: number;
  error: string;
  checkForUpdate: () => Promise<void>;
  install: () => Promise<void>;
};

export const useUpdater = create<UpdaterState>((set, get) => ({
  status: "idle",
  update: null,
  progress: 0,
  error: "",

  checkForUpdate: async () => {
    const { status } = get();
    if (!inApp || status === "checking" || status === "installing") return;
    set({ status: "checking", error: "" });
    try {
      const update = await check();
      set({ update, status: update ? "available" : "idle" });
    } catch {
      set({ status: "error", error: "Die Suche nach Updates hat nicht geklappt." });
    }
  },

  install: async () => {
    const { update, status } = get();
    if (!update || status === "installing") return;
    set({ status: "installing", progress: 0, error: "" });
    let total = 0;
    let received = 0;
    try {
      await update.downloadAndInstall((event) => {
        if (event.event === "Started") total = event.data.contentLength ?? 0;
        if (event.event === "Progress") {
          received += event.data.chunkLength;
          if (total) set({ progress: Math.min(100, Math.round((received / total) * 100)) });
        }
      });
      await relaunch();
    } catch {
      set({
        status: "available",
        error: "Das Update konnte nicht installiert werden. Bitte versuche es erneut.",
      });
    }
  },
}));

/** Sucht beim Start und danach alle vier Stunden. */
export function startUpdateChecks(): () => void {
  if (!inApp || import.meta.env.DEV) return () => {};
  const run = () => void useUpdater.getState().checkForUpdate();
  const first = setTimeout(run, 3000);
  const timer = setInterval(run, CHECK_INTERVAL);
  return () => {
    clearTimeout(first);
    clearInterval(timer);
  };
}
