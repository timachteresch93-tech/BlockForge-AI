import { toast } from "sonner";
import { create } from "zustand";
import { CTX } from "@/domain/ai-protocol";
import { isClaudeEngine } from "@/domain/claude";
import { claudeName } from "@/domain/claude-models";
import { formatEta, formatGb, formatSize, GIB, uid } from "@/domain/format";
import { findModel, modelName, neededDiskGb } from "@/domain/models";
import type { Settings } from "@/domain/settings";
import {
  type AiEngineState,
  type AiMessage,
  type AiModel,
  type AiTarget,
  type CliStatus,
  type HostInfo,
  host,
  inApp,
  toHostError,
} from "@/lib/host";
import { abortError, cancellable, isAbort, sleep } from "./abort";
import { hideBanner, showBanner } from "./banner";
import { confirm } from "./dialogs";
import { BUSY_MESSAGE, isRunning } from "./run";
import { getSettings, setSetting, useSettings } from "./settings";

export type SetupJob = {
  model: string;
  /** 1: KI-Programm, 2: Modell laden, 3: erster Start */
  step: 1 | 2 | 3;
  text: string;
  /** 0-100 oder -1, wenn unbekannt */
  pct: number;
  /** Restzeit in Worten, kann leer sein */
  eta: string;
};
export type AiStore = {
  /** PC-Daten und Stand der Werkzeuge, null bis die App geantwortet hat */
  info: HostInfo | null;
  /** Zustand der eingebauten KI */
  engine: AiEngineState;
  /** Antwortet die gewählte KI? */
  reachable: boolean;
  /** Verständlicher Verbindungsstatus */
  message: string;
  /** Auf dem PC vorhandene Modelle */
  models: AiModel[];
  setup: SetupJob | null;
  setupError: string;
  /** Liegt ein API-Schlüssel für Claude in Windows? */
  hasClaudeKey: boolean;
  /** Installiertes Claude Code, null solange nicht geprüft */
  cli: CliStatus | null;
};

export const useAi = create<AiStore>()(() => ({
  info: null,
  engine: { state: "off", installed: false, text: "", pct: -1 },
  reachable: false,
  message: "Nicht verbunden",
  models: [],
  setup: null,
  setupError: "",
  hasClaudeKey: false,
  cli: null,
}));

const usesBuiltin = () => getSettings().engine === "eigen";
const target = (): AiTarget => {
  const { engine, url } = getSettings();
  return { engine: engine === "eigen" ? "builtin" : "external", url };
};
const hasModel = ({ models }: Pick<AiStore, "models">, id: string) =>
  models.some((m) => m.name === id);

/** Verbunden und das gewählte Modell ist geladen. Bei Claude ist nichts zu laden. */
const isReady = (
  ai: Pick<AiStore, "reachable" | "models">,
  { engine, model }: Pick<Settings, "engine" | "model">,
) => ai.reachable && (isClaudeEngine(engine) || hasModel(ai, model));
export const isAiReady = () => isReady(useAi.getState(), getSettings());
export function useAiReady(): boolean {
  const engine = useSettings((s) => s.engine);
  const model = useSettings((s) => s.model);
  return useAi((s) => isReady(s, { engine, model }));
}

export type AiStatus = { label: string; tone: "ready" | "busy" | "off" | "missing" };
export function describeAi(
  ai: AiStore,
  { aiMode, model, engine, claudeModel }: Settings,
): AiStatus {
  if (ai.setup) {
    const pct = ai.setup.pct >= 0 ? ` • ${ai.setup.pct} %` : "";
    return { label: `KI wird eingerichtet${pct}`, tone: "busy" };
  }
  if (aiMode === "demo") return { label: "Nur Vorlagen, ohne KI", tone: "off" };
  if (isClaudeEngine(engine))
    return ai.reachable
      ? { label: `KI bereit • ${claudeName(claudeModel)}`, tone: "ready" }
      : { label: "Claude noch nicht eingerichtet", tone: "missing" };
  if (ai.reachable && hasModel(ai, model))
    return { label: `KI bereit • ${modelName(model)}`, tone: "ready" };
  if (ai.engine.state === "work") return { label: "KI startet", tone: "busy" };
  if (engine === "eigen" && ai.engine.installed && ai.engine.state !== "on")
    return { label: "KI läuft gerade nicht", tone: "missing" };
  return { label: "KI noch nicht eingerichtet", tone: "missing" };
}

// ---------------------------------------------------------------- Verbindung

let latestCheck: Promise<boolean> | null = null;

/** Prüft die Verbindung und lädt die Modell-Liste. Liefert true, wenn die KI bereit ist. */
export function checkAi(): Promise<boolean> {
  const check: Promise<boolean> = probe().then((result) => {
    // Inzwischen kann die Quelle gewechselt haben, dann zählt nur die neuere Prüfung
    if (latestCheck && latestCheck !== check) return latestCheck;
    useAi.setState(result);
    return isAiReady();
  });
  latestCheck = check;
  return check;
}

type Connection = Pick<AiStore, "reachable" | "message" | "models">;

async function probeClaude(): Promise<Connection> {
  const result = (problem: string): Connection => ({
    reachable: !problem,
    models: [],
    message: problem || "Verbunden",
  });
  const { engine, claudeConsent } = getSettings();
  if (engine === "claude-api") {
    const hasClaudeKey = await host.hasClaudeKey();
    useAi.setState({ hasClaudeKey });
    if (!hasClaudeKey) return result("Es ist noch kein API-Schlüssel gespeichert.");
  } else {
    const cli = await host.claudeCliStatus();
    useAi.setState({ cli });
    if (!cli.installed) return result("Claude Code ist noch nicht installiert.");
    if (cli.outdated) return result("Dein Claude Code ist zu alt. Installiere es noch einmal.");
    if (!cli.loggedIn) return result("Claude Code ist noch nicht angemeldet.");
  }
  return result(claudeConsent ? "" : "Claude braucht noch deine Zustimmung.");
}

async function probe(): Promise<Connection> {
  const { engine } = useAi.getState();
  try {
    if (!inApp) throw new Error("Die KI gibt es nur in der Windows-App.");
    if (isClaudeEngine(getSettings().engine)) return await probeClaude();
    if (usesBuiltin() && engine.state !== "on")
      throw new Error(
        engine.state === "work" ? "Die KI startet gerade." : "Die KI ist noch nicht eingerichtet.",
      );
    const all = await host.aiModels(target());
    const models = all.filter((m) => !/cloud/i.test(m.name));
    const { model } = getSettings();
    const missing = models.length
      ? `Das Modell ${modelName(model)} ist noch nicht geladen.`
      : "Es ist noch kein KI-Modell geladen.";
    return {
      reachable: true,
      models,
      message: hasModel({ models }, model) ? "Verbunden" : missing,
    };
  } catch (error) {
    const external = inApp && getSettings().engine === "extern";
    return {
      reachable: false,
      models: [],
      message: external ? "Es wurde keine laufende KI gefunden." : toHostError(error).message,
    };
  }
}

/** Prüfen auf Knopfdruck, mit Rückmeldung. */
export async function testAi(): Promise<void> {
  const ready = await checkAi();
  const { message } = useAi.getState();
  if (ready) toast.success(message);
  else toast.info(message);
}

export async function refreshHostInfo(): Promise<void> {
  if (!inApp) return;
  try {
    const info = await host.info();
    useAi.setState((s) => ({ info, engine: { ...s.engine, installed: info.aiInstalled } }));
  } catch (error) {
    toast.error(toHostError(error).message);
  }
}

// -------------------------------------------------------------- Eingebaute KI

export async function handleEngineState(engine: AiEngineState): Promise<void> {
  const { engine: before, reachable } = useAi.getState();
  useAi.setState({ engine });
  if (useAi.getState().setup) {
    if (engine.state === "work") setupProgress(1, engine.text, engine.pct);
    return;
  }
  // Ereignis und Rückgabewert melden denselben Zustand, einmal reagieren genügt
  const known = engine.state === before.state && (engine.state !== "on" || reachable);
  if (!usesBuiltin() || engine.state === "work" || known) return;
  const ready = await checkAi();
  if (getSettings().aiMode !== "ollama") return;
  if (engine.state === "error")
    showBanner({
      type: "error",
      text: engine.text || "Die KI wurde unerwartet beendet.",
      action: { id: "restart-ai", label: "KI neu starten" },
    });
  else if (engine.state === "on" && !ready)
    showBanner({
      type: "warn",
      text: "Es ist noch kein KI-Modell geladen.",
      action: { id: "setup", label: "KI auswählen" },
    });
}

/** Startet die schon installierte eingebaute KI. */
export async function startEngine(): Promise<void> {
  hideBanner();
  try {
    await handleEngineState(await host.startAi(false));
  } catch (error) {
    const { cancelled, message } = toHostError(error);
    if (cancelled) return;
    const { installed } = useAi.getState().engine;
    await handleEngineState({ state: "error", installed, text: message, pct: -1 });
  }
}

export async function removeEngine(): Promise<void> {
  try {
    await host.removeAi();
    setSetting("setupModel", "");
    useAi.setState({ engine: { state: "off", installed: false, text: "", pct: -1 } });
    toast.success("Die KI wurde entfernt");
  } catch (error) {
    toast.error(`Entfernen fehlgeschlagen: ${toHostError(error).message}`);
  }
  await checkAi();
}

// ---------------------------------------------------------------- Einrichtung

let setupController: AbortController | null = null;
/** Beginn des aktuellen Abschnitts, für die Restzeit */
let phase = { key: "", startedAt: 0, startPct: 0 };

function setupProgress(step: SetupJob["step"], text: string, pct = -1) {
  const key = `${step}${text.split(":")[0]}`;
  if (phase.key !== key) phase = { key, startedAt: Date.now(), startPct: Math.max(0, pct) };
  const seconds = (Date.now() - phase.startedAt) / 1000;
  const done = pct - phase.startPct;
  const eta = done > 0 && seconds > 8 ? formatEta(((100 - pct) * seconds) / done) : "";
  useAi.setState((s) => ({ setup: s.setup && { ...s.setup, step, text, pct, eta } }));
}

const pullProgress = (id: string, completed: number, total: number) => {
  if (!total) return setupProgress(2, "KI-Modell wird vorbereitet");
  // Ollama meldet die Gesamtgröße erst nach und nach, daher zählt mindestens die bekannte Größe
  const all = Math.max(total, (findModel(id)?.gb ?? 0) * 0.99e9);
  const text = `${modelName(id)}: ${formatSize(completed)} von ${formatSize(all)}`;
  setupProgress(2, text, Math.min(99, Math.floor((completed / all) * 100)));
};

const PULL_TRIES = 4;
async function pullModel(id: string, signal: AbortSignal) {
  for (let attempt = 1; ; attempt++) {
    const requestId = uid();
    try {
      return await cancellable(
        signal,
        () =>
          host.pullModel(requestId, target(), id, (p) => pullProgress(id, p.completed, p.total)),
        () => host.cancelAiRequest(requestId),
      );
    } catch (error) {
      if (isAbort(error) || attempt === PULL_TRIES) throw error;
      setupProgress(2, "Verbindung unterbrochen, neuer Versuch");
      await sleep(3000);
    }
  }
}

async function installModel(id: string, signal: AbortSignal) {
  if (usesBuiltin() && useAi.getState().engine.state !== "on") {
    const engine = await cancellable(signal, () => host.startAi(true), host.cancelAiStart);
    useAi.setState({ engine });
    if (engine.state !== "on") throw new Error(engine.text || "Die KI ließ sich nicht starten.");
  }
  await checkAi();
  if (signal.aborted) throw abortError();
  if (!useAi.getState().reachable) throw new Error(useAi.getState().message);
  if (!hasModel(useAi.getState(), id)) await pullModel(id, signal);
  setupProgress(3, "KI startet zum ersten Mal, das dauert kurz");
  await streamChat({
    model: id,
    messages: [{ role: "user", content: "Antworte nur mit: Bereit" }],
    signal,
    numPredict: 20,
  });
}

function missingSpace(id: string): string {
  const { info, models, engine } = useAi.getState();
  const free = (info?.pc.free ?? 0) / GIB;
  const needed = neededDiskGb(id, hasModel({ models }, id), usesBuiltin() && !engine.installed);
  return free && free < needed
    ? `Dafür brauchst du etwa ${Math.ceil(needed)} GB freien Speicherplatz, frei sind ${formatGb(free)}.`
    : "";
}

/** Ein Klick: KI-Programm laden und starten, Modell laden, kurz testen, einschalten. */
export async function setupAi(id: string): Promise<void> {
  if (useAi.getState().setup) return;
  const setupError = inApp ? missingSpace(id) : "Die KI gibt es nur in der Windows-App.";
  useAi.setState({ setupError });
  if (setupError) return;
  const controller = new AbortController();
  setupController = controller;
  hideBanner();
  setSetting("setupModel", id);
  phase = { key: "", startedAt: 0, startPct: 0 };
  useAi.setState({ setup: { model: id, step: 1, text: "Wird vorbereitet", pct: -1, eta: "" } });
  let ready = false;
  try {
    await installModel(id, controller.signal);
    setSetting("model", id);
    setSetting("aiMode", "ollama");
    setSetting("setupModel", "");
    ready = true;
  } catch (error) {
    if (isAbort(error))
      toast.info("Angehalten. Beim nächsten Mal geht es an dieser Stelle weiter.");
    else useAi.setState({ setupError: `Das hat nicht geklappt: ${toHostError(error).message}` });
  }
  setupController = null;
  useAi.setState({ setup: null });
  await refreshHostInfo();
  await checkAi();
  if (!ready) return;
  hideBanner();
  toast.success(`${modelName(id)} ist bereit`);
}

/** Hält die Einrichtung an. Ein neuer Start setzt den Download fort. */
export const cancelSetup = () => setupController?.abort();

// -------------------------------------------------------------------- Auswahl

/** false und ein Hinweis, solange KI, Build oder Einrichtung laufen. */
export function canChangeAi(): boolean {
  const busy = isRunning() || useAi.getState().setup !== null;
  if (busy) toast.info(BUSY_MESSAGE);
  return !busy;
}

export function activateModel(id: string) {
  if (!canChangeAi()) return;
  setSetting("model", id);
  setSetting("aiMode", "ollama");
  hideBanner();
  toast.success(`${modelName(id)} wird jetzt benutzt`);
  void checkAi();
}

const askClaudeConsent = () =>
  confirm({
    title: "Claude benutzen?",
    body: "Claude läuft nicht auf deinem PC, sondern bei Anthropic. Deine Nachrichten, Anhänge und Projektdateien, Bilder aus Minecraft und alles, was Claude mit seinen Werkzeugen liest, werden dorthin gesendet, auch in die USA. Das kann Geld kosten oder dein Claude-Abo belasten.\n\nMit der Zustimmung bestätigst du auch, dass du mindestens 18 Jahre alt bist. Das verlangt Anthropic.",
    confirmLabel: "Verstanden, zustimmen",
    link: { label: "Datenschutz bei Anthropic", url: "https://www.anthropic.com/legal/privacy" },
  });

/** Wechselt die Quelle der KI und schaltet sie ein. Claude braucht vorher eine Zustimmung. */
export async function setEngine(engine: Settings["engine"]): Promise<void> {
  if (!canChangeAi()) return;
  if (isClaudeEngine(engine) && !getSettings().claudeConsent) {
    if (!(await askClaudeConsent()) || !canChangeAi()) return;
    setSetting("claudeConsent", true);
  }
  const same = engine === getSettings().engine;
  setSetting("aiMode", "ollama");
  setSetting("engine", engine);
  hideBanner();
  // Einen Wechsel der Quelle prüft schon das Abo auf die Einstellungen
  if (same) await connectAi();
}

/** Prüft und speichert den API-Schlüssel. Liefert eine Fehlermeldung oder null. */
export async function saveClaudeKey(key: string): Promise<string | null> {
  try {
    await host.saveClaudeKey(key);
  } catch (error) {
    return toHostError(error).message;
  }
  await checkAi();
  toast.success("Der Schlüssel funktioniert und ist gespeichert");
  return null;
}

export async function deleteClaudeKey(): Promise<void> {
  if (!canChangeAi()) return;
  try {
    await host.deleteClaudeKey();
    toast.success("Der Schlüssel wurde gelöscht");
  } catch (error) {
    toast.error(`Löschen fehlgeschlagen: ${toHostError(error).message}`);
  }
  await checkAi();
}

/** Öffnet das Fenster zum Installieren oder Anmelden und prüft nach der Rückkehr in die App. */
export async function openClaudeWindow(step: "install" | "login"): Promise<void> {
  try {
    await (step === "install" ? host.installClaudeCli() : host.loginClaudeCli());
    window.addEventListener("focus", () => void checkAi(), { once: true });
  } catch (error) {
    toast.error(toHostError(error).message);
  }
}

/** Ohne KI weiterarbeiten, nur mit festen Vorlagen. */
export function disableAi() {
  if (!canChangeAi()) return;
  setSetting("aiMode", "demo");
  hideBanner();
}

export async function deleteModel(id: string): Promise<void> {
  try {
    await host.deleteModel(target(), id);
    toast.success("Gelöscht");
  } catch (error) {
    toast.error(`Löschen fehlgeschlagen: ${toHostError(error).message}`);
  }
  await checkAi();
}

/** Gibt den Grafikspeicher für Minecraft frei. */
export async function unloadModel(): Promise<void> {
  if (!isClaudeEngine(getSettings().engine) && isAiReady() && !isRunning())
    await host.unloadModel(target(), getSettings().model).catch(() => {});
}

useSettings.subscribe((settings, before) => {
  if (settings.engine !== before.engine) {
    useAi.setState({ reachable: false, models: [], message: "" });
    const { engine } = useAi.getState();
    if (settings.engine === "eigen" && engine.installed && engine.state === "off")
      return void startEngine();
  }
  if (settings.engine !== before.engine || settings.url !== before.url) void checkAi();
});

// ----------------------------------------------------------------------- Chat

type ChatOptions = {
  messages: AiMessage[];
  signal: AbortSignal;
  model?: string;
  numPredict?: number;
  /** Bisherige Antwort nach jedem neuen Stück */
  onText?: (answer: string) => void;
};

/** Schickt Nachrichten an die gewählte KI und liefert die ganze Antwort. */
export async function streamChat(options: ChatOptions): Promise<string> {
  const { profile, temp, model } = getSettings();
  const requestId = uid();
  let answer = "";
  await cancellable(
    options.signal,
    () =>
      host.chat(
        {
          requestId,
          target: target(),
          model: options.model ?? model,
          messages: options.messages,
          numCtx: CTX[profile],
          temperature: temp,
          // Obergrenze, falls sich die KI endlos wiederholt
          numPredict: options.numPredict ?? CTX[profile] / 2,
        },
        (delta) => {
          answer += delta;
          options.onText?.(answer);
        },
      ),
    () => host.cancelAiRequest(requestId),
  );
  // Tauri liefert die letzten Textstücke auf einem anderen Weg als das Ende des Befehls
  await sleep(30);
  return answer;
}

/** Beim Start der App: PC-Daten holen und die gewählte KI verbinden. */
export async function connectAi(): Promise<void> {
  await refreshHostInfo();
  if (getSettings().aiMode === "ollama" && usesBuiltin() && useAi.getState().engine.installed)
    await startEngine();
  else await checkAi();
}
