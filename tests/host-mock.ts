import { mock } from "bun:test";
import type {
  AgentOutput,
  AgentRequest,
  AgentTool,
  AiChatRequest,
  AiEngineState,
  BuildRequest,
  BuildResult,
  ClaudePart,
  CliEvent,
  CliRequest,
  CliStatus,
  HostInfo,
  LogLine,
  ServerRequest,
} from "@/lib/host";

/**
 * Ersetzt die Tauri-Schicht (Preload in bunfig.toml). Tests überschreiben einzelne
 * Funktionen in `fake`, `resetHost` stellt den Ausgangszustand wieder her.
 */
const defaults = {
  info: async (): Promise<HostInfo> => ({
    toolsReady: true,
    aiInstalled: true,
    pc: { gpu: "Test", vram: 8 * 1024 ** 3, ram: 16 * 1024 ** 3, free: 100 * 1024 ** 3 },
  }),
  loadState: async (): Promise<string | null> => null,
  saveState: async (_json: string): Promise<void> => {},
  saveFile: async () => true,
  wipe: async () => {},
  setCloseGuard: async () => {},
  build: async (_request: BuildRequest): Promise<BuildResult> => ({
    file: "C:/x/Test.jar",
    name: "Test.jar",
    size: 2048,
  }),
  cancelBuild: async () => {},
  openOutputFolder: async () => {},
  startServer: async (_request: ServerRequest): Promise<void> => {},
  stopServer: async () => {},
  sendServerCommand: async (_text: string): Promise<void> => {},
  resetServerWorld: async () => {},
  deleteProjectData: async (_id: string): Promise<void> => {},
  startAi: async (_install: boolean): Promise<AiEngineState> => ({
    state: "on",
    installed: true,
    text: "",
    pct: -1,
  }),
  cancelAiStart: async () => {},
  removeAi: async () => {},
  aiModels: async () => [{ name: "mimo-v2.6:9b-q4_K_M", size: 1 }],
  pullModel: async (
    _id: string,
    _target: unknown,
    _model: string,
    _onProgress: (p: { completed: number; total: number }) => void,
  ): Promise<void> => {},
  deleteModel: async () => {},
  unloadModel: async () => {},
  chat: async (_request: AiChatRequest, _onDelta: (text: string) => void): Promise<void> => {},
  cancelAiRequest: async (_id: string): Promise<void> => {},
  hasClaudeKey: async () => true,
  claudeMessages: async (
    _id: string,
    _body: string,
    _beta: string | null,
    _onPart: (part: ClaudePart) => void,
  ): Promise<void> => {},
  claudeCliStatus: async (): Promise<CliStatus> => ({
    installed: true,
    version: "2.1.358",
    outdated: false,
    loggedIn: true,
    auth: "claude.ai",
  }),
  claudeCliChat: async (
    _request: CliRequest,
    _onEvent: (event: CliEvent) => void,
  ): Promise<void> => {},
  agentBegin: async (_request: AgentRequest) => ({ dir: "C:/x" }),
  agentFiles: async (): Promise<Record<string, string>> => ({}),
  agentCancel: async () => {},
  agentEnd: async () => {},
  agentTools: async (): Promise<AgentTool[]> => [],
  agentCall: async (_name: string, _args: unknown): Promise<AgentOutput> => ({ text: "ok" }),
  agentAnswer: async (_id: string, _allow: boolean): Promise<void> => {},
};

export const fake = { ...defaults };
export const resetHost = () => Object.assign(fake, defaults);

const buildListeners = new Set<(line: LogLine) => void>();
export const emitBuildLog = (line: string, kind: LogLine["kind"] = "") => {
  for (const listener of buildListeners) listener({ line, kind });
};

const forward = Object.fromEntries(
  Object.keys(defaults).map((name) => [
    name,
    (...args: unknown[]) => Reflect.apply(Reflect.get(fake, name), fake, args),
  ]),
);

mock.module("@/lib/host", () => ({
  inApp: true,
  toHostError: (error: unknown) =>
    typeof error === "object" && error && "message" in error
      ? {
          cancelled: "cancelled" in error && error.cancelled === true,
          message: String(error.message),
        }
      : { cancelled: false, message: String(error) },
  host: {
    ...forward,
    onBuildLog: (listener: (line: LogLine) => void) => {
      buildListeners.add(listener);
      return () => buildListeners.delete(listener);
    },
    onServerState: () => () => {},
    onServerLog: () => () => {},
    onAiState: () => () => {},
    onAgentAsk: () => () => {},
    onMinecraftLog: () => () => {},
  },
}));
