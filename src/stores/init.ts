import { host, inApp } from "@/lib/host";
import { connectAi, handleEngineState, unloadModel, useAi } from "./ai";
import { flush, hasSaveProblem, loadState, usePersistence } from "./persistence";
import { getCurrentProject, useProjects } from "./projects";
import { useRun } from "./run";
import { handleServerLog, handleServerState, useServer } from "./server";
import { getSettings } from "./settings";

/** Warum das Fenster nicht ohne Nachfrage schließen soll, null = nichts dagegen. */
export function closeGuardReason(): string | null {
  if (hasSaveProblem(usePersistence.getState()))
    return "Deine letzten Änderungen konnten nicht gespeichert werden.";
  if (useRun.getState().active) return "Es läuft gerade noch ein Vorgang.";
  if (useAi.getState().setup) return "Die KI wird gerade eingerichtet.";
  if (useServer.getState().state !== "off") return "Der Testserver läuft noch.";
  if (Object.keys(useProjects.getState().unsaved).length)
    return "Du hast ungespeicherte Änderungen im Editor.";
  return null;
}

function watchCloseGuard() {
  let last: string | null = null;
  const update = () => {
    const reason = closeGuardReason();
    if (reason === last) return;
    last = reason;
    void host.setCloseGuard(reason).catch(() => {});
  };
  for (const store of [usePersistence, useRun, useAi, useServer, useProjects])
    store.subscribe(update);
}

let started: Promise<void> | null = null;

/** Lädt die Daten und verbindet alle Stores mit der Windows-App. Mehrfacher Aufruf ist harmlos. */
export function initStores(): Promise<void> {
  started ??= start();
  return started;
}

async function start() {
  await loadState();
  window.addEventListener("pagehide", () => void flush());
  if (inApp) {
    host.onAiState((state) => void handleEngineState(state));
    host.onServerLog(handleServerLog);
    host.onServerState((state) => {
      const wasOn = useServer.getState().state === "on";
      handleServerState(state);
      if (state.state === "on" && !wasOn) void unloadModel();
    });
    watchCloseGuard();
    host.onBeforeClose(flush);
  }
  // Die KI darf den Start der Oberfläche nicht aufhalten
  void connectAi();
}

/** Seite beim Öffnen, nach `initStores`. */
export const startPage = (): "home" | "workspace" =>
  getSettings().start === "workspace" && getCurrentProject() ? "workspace" : "home";
