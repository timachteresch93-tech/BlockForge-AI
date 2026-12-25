/**
 * Vertrag zwischen Oberfläche und Rust. Nur diese Datei ruft Tauri-Befehle auf.
 * Fehler kommen als `HostError` an, abgebrochene Vorgänge mit `cancelled: true`.
 */
import { Channel, invoke, isTauri } from "@tauri-apps/api/core";
import { listen } from "@tauri-apps/api/event";

export type LogKind = "" | "info" | "ok" | "warn" | "err";
export type LogLine = { line: string; kind: LogKind };
/** pct: 0-100 oder -1, wenn der Fortschritt unbekannt ist */
export type Progress = { text: string; pct: number };

export type PcInfo = { gpu: string; vram: number; ram: number; free: number };
export type HostInfo = { toolsReady: boolean; aiInstalled: boolean; pc: PcInfo };

export type BuildRequest = { id: string; files: Record<string, string>; dist: boolean };
export type BuildResult = { file: string; name: string; size: number };

export type ServerKind =
  "paper" | "folia" | "purpur" | "velocity" | "vanilla" | "fabric" | "forge" | "neoforge";
export type ServerRequest = {
  id: string;
  name: string;
  kind: ServerKind;
  ver: string;
  loader: string;
  java: number;
  port: number;
  ram: number;
  online: boolean;
  flat: boolean;
  eula: boolean;
  /** Nur für Datapacks (kind "vanilla") gefüllt */
  files: Record<string, string>;
};
export type ServerState = Progress & { state: "off" | "work" | "on" | "stop"; crashed: boolean };

/** builtin: von BlockForge verwaltetes Ollama, external: eigenes Ollama unter `url` */
export type AiTarget = { engine: "builtin" | "external"; url: string };
export type AiEngineState = Progress & {
  state: "off" | "work" | "on" | "error";
  installed: boolean;
};
export type AiModel = { name: string; size: number };
export type AiMessage = {
  role: "system" | "user" | "assistant";
  content: string;
  /** base64 ohne data:-Präfix */
  images?: string[];
};
export type AiChatRequest = {
  requestId: string;
  target: AiTarget;
  model: string;
  messages: AiMessage[];
  numCtx: number;
  temperature: number;
  numPredict?: number;
};

export type CliStatus = {
  installed: boolean;
  version: string;
  outdated: boolean;
  loggedIn: boolean;
  /** Art der Anmeldung laut Claude Code, zum Beispiel „claude.ai“ oder „api_key“ */
  auth: string;
};
/** Eine Zeile von Claude Code im Format „stream-json“ */
export type CliEvent = { type: string } & Record<string, unknown>;
export type CliRequest = {
  /** Inhaltsblöcke im Format der Messages-Schnittstelle */
  content: unknown[];
  system: string;
  model: string;
  session: string | null;
};
export type ClaudePart =
  | { type: "head"; status: number; contentType: string; retryAfter: string | null }
  | { type: "data"; text: string }
  | { type: "end" };
/** files: eigenes Gradle-Projekt für den Client, null: das Projekt selbst starten */
export type ClientPlan = { ver: string; files: Record<string, string> | null };
export type AgentRequest = {
  id: string;
  files: Record<string, string>;
  dist: boolean;
  fullAccess: boolean;
  server: ServerRequest | null;
  serverError: string;
  client: ClientPlan;
};
export type AgentTool = { name: string; description: string; inputSchema: object };
/** image: PNG als base64 */
export type AgentOutput = { text: string; image?: string };
export type AgentAsk = { id: string; tool: string; detail: string };

export type HostError = { cancelled: boolean; message: string };

export const inApp = isTauri();

export function toHostError(error: unknown): HostError {
  if (typeof error === "object" && error && "message" in error) {
    return {
      cancelled: "cancelled" in error && error.cancelled === true,
      message: String(error.message),
    };
  }
  return { cancelled: false, message: String(error) };
}

function channel<T>(onMessage: (message: T) => void) {
  const result = new Channel<T>();
  result.onmessage = onMessage;
  return result;
}

function on<T>(event: string, handler: (payload: T) => void): () => void {
  if (!inApp) return () => {};
  const unlisten = listen<T>(event, (e) => handler(e.payload));
  return () => void unlisten.then((stop) => stop());
}

export const host = {
  info: () => invoke<HostInfo>("host_info"),

  loadState: () => invoke<string | null>("load_state"),
  /** Als Bytes, weil Tauri große Texte sonst noch einmal als JSON verpackt */
  saveState: (json: string) => invoke<void>("save_state", new TextEncoder().encode(json)),
  /** Öffnet einen Speichern-Dialog. Liefert false, wenn abgebrochen wurde. */
  saveFile: (name: string, base64: string) => invoke<boolean>("save_file", { name, base64 }),
  /** Löscht Projekte und Testserver-Daten auf der Platte. KI und fertige JARs bleiben. */
  wipe: () => invoke<void>("wipe"),
  /** Teilt Rust mit, warum das Fenster nicht ohne Nachfrage schließen soll (null = frei). */
  setCloseGuard: (reason: string | null) => invoke<void>("set_close_guard", { reason }),

  /** Vor dem Schließen: `save` abwarten, dann fragt Rust bei Bedarf nach und beendet die App. */
  onBeforeClose: (save: () => Promise<unknown>) =>
    on("save-before-close", () => void save().finally(() => invoke<void>("saved_before_close"))),

  build: (request: BuildRequest) => invoke<BuildResult>("build_project", { request }),
  cancelBuild: () => invoke<void>("cancel_build"),
  openOutputFolder: () => invoke<void>("open_output_folder"),
  onBuildLog: (handler: (line: LogLine) => void) => on("build-log", handler),

  /** Kehrt zurück, sobald der Prozess läuft. Danach melden Ereignisse den Zustand. */
  startServer: (request: ServerRequest) => invoke<void>("server_start", { request }),
  /** Kehrt zurück, sobald der Server beendet ist. */
  stopServer: () => invoke<void>("server_stop"),
  sendServerCommand: (text: string) => invoke<void>("server_command", { text }),
  openServerFolder: (id: string) => invoke<void>("server_open_folder", { id }),
  resetServerWorld: (id: string) => invoke<void>("server_reset_world", { id }),
  /** Löscht Testserver und Arbeitskopie eines Projekts. Fertige JARs bleiben. */
  deleteProjectData: (id: string) => invoke<void>("delete_project_data", { id }),
  onServerState: (handler: (state: ServerState) => void) => on("server-state", handler),
  onServerLog: (handler: (line: LogLine) => void) => on("server-log", handler),

  /** Startet die eingebaute KI und lädt sie bei `install` vorher herunter. */
  startAi: (install: boolean) => invoke<AiEngineState>("ai_start", { install }),
  cancelAiStart: () => invoke<void>("ai_cancel_start"),
  removeAi: () => invoke<void>("ai_remove"),
  onAiState: (handler: (state: AiEngineState) => void) => on("ai-state", handler),
  aiModels: (target: AiTarget) => invoke<AiModel[]>("ai_models", { target }),
  pullModel: (
    requestId: string,
    target: AiTarget,
    model: string,
    onProgress: (progress: { completed: number; total: number }) => void,
  ) => invoke<void>("ai_pull", { requestId, target, model, onProgress: channel(onProgress) }),
  deleteModel: (target: AiTarget, model: string) =>
    invoke<void>("ai_delete_model", { target, model }),
  /** Gibt den Grafikspeicher frei. */
  unloadModel: (target: AiTarget, model: string) =>
    invoke<void>("ai_unload_model", { target, model }),
  chat: (request: AiChatRequest, onDelta: (text: string) => void) =>
    invoke<void>("ai_chat", { request, onDelta: channel(onDelta) }),
  /** Bricht `chat` oder `pullModel` mit dieser requestId ab. */
  cancelAiRequest: (requestId: string) => invoke<void>("ai_cancel_request", { requestId }),

  hasClaudeKey: () => invoke<boolean>("claude_has_key"),
  /** Prüft den Schlüssel bei Anthropic und legt ihn in der Windows-Anmeldeinformationsverwaltung ab. */
  saveClaudeKey: (key: string) => invoke<void>("claude_save_key", { key }),
  deleteClaudeKey: () => invoke<void>("claude_delete_key"),
  /** Anfrage an die Claude API. Rust ergänzt den Schlüssel. Abbruch mit `cancelAiRequest`. */
  claudeMessages: (
    requestId: string,
    body: string,
    beta: string | null,
    onPart: (part: ClaudePart) => void,
  ) => invoke<void>("claude_messages", { requestId, body, beta, onPart: channel(onPart) }),
  claudeCliStatus: () => invoke<CliStatus>("claude_cli_status"),
  /** Installation und Anmeldung laufen in einem eigenen sichtbaren Fenster. */
  installClaudeCli: () => invoke<void>("claude_cli_install"),
  loginClaudeCli: () => invoke<void>("claude_cli_login"),
  claudeCliChat: (request: CliRequest, onEvent: (event: CliEvent) => void) =>
    invoke<void>("claude_cli_chat", { request, onEvent: channel(onEvent) }),

  /** Legt das Projekt als Ordner an und schaltet die Werkzeuge frei, bis `agentEnd` kommt. */
  agentBegin: (request: AgentRequest) => invoke<{ dir: string }>("agent_begin", { request }),
  agentFiles: () => invoke<Record<string, string>>("agent_files"),
  agentCancel: () => invoke<void>("agent_cancel"),
  agentEnd: () => invoke<void>("agent_end"),
  agentTools: () => invoke<AgentTool[]>("agent_tools"),
  agentCall: (name: string, args: unknown) => invoke<AgentOutput>("agent_call", { name, args }),
  agentAnswer: (id: string, allow: boolean) => invoke<void>("agent_answer", { id, allow }),
  onAgentAsk: (handler: (ask: AgentAsk) => void) => on("agent-ask", handler),
  onMinecraftLog: (handler: (line: LogLine) => void) => on("minecraft-log", handler),
};
