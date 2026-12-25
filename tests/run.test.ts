import { beforeEach, expect, test } from "bun:test";
import type { AiChatRequest } from "@/lib/host";
import { cancelSetup, connectAi, handleEngineState, setupAi, useAi } from "@/stores/ai";
import { getBanner, hideBanner } from "@/stores/banner";
import { getDraft, setDraftText } from "@/stores/composer";
import { useDialogs } from "@/stores/dialogs";
import { buildCurrentProject } from "@/stores/flows/build";
import { attachLog, requestFeature, sendMessage } from "@/stores/flows/chat";
import { askDeleteProject, startFromIdea, startTemplate } from "@/stores/flows/project";
import { testPlugin } from "@/stores/flows/test-server";
import { wipeData } from "@/stores/persistence";
import {
  addSnapshot,
  createProject,
  getCurrentProject,
  getProject,
  openProject,
  renameFile,
  restoreSnapshot,
  setFile,
  useProjects,
  writeFiles,
} from "@/stores/projects";
import { isRunning, stopRun, useRun } from "@/stores/run";
import { handleServerLog, serverProblem, useServer } from "@/stores/server";
import { getSettings, setSetting } from "@/stores/settings";
import { emitBuildLog, fake, resetHost } from "./host-mock";

const FIX = (path: string, content: string) =>
  `Erledigt\n===DATEI: ${path}===\n${content}\n===ENDE===`;
const view = () => useRun.getState().view;
const until = async (ready: () => unknown) => {
  for (let i = 0; i < 400 && !ready(); i++) await Bun.sleep(5);
  if (!ready()) throw new Error("Zeit abgelaufen");
};
/** KI, die nacheinander die gegebenen Antworten liefert */
const answers = (...texts: string[]) => {
  const requests: AiChatRequest[] = [];
  fake.chat = async (request, onDelta) => {
    requests.push(request);
    onDelta(texts[requests.length - 1] ?? "Geprüft, keine Änderungen nötig.");
  };
  return requests;
};
/** KI, die erst beim Abbruch endet */
const hangingChat = () => {
  let reject: (error: unknown) => void = () => {};
  fake.chat = (_request, onDelta) => {
    onDelta(FIX("neu.txt", "x"));
    return new Promise((_, fail) => {
      reject = fail;
    });
  };
  fake.cancelAiRequest = async () => reject({ cancelled: true, message: "abgebrochen" });
};

beforeEach(async () => {
  resetHost();
  await stopRun();
  await wipeData();
  useDialogs.setState({ queue: [] });
  await connectAi();
});

const project = (name = "Test") => createProject({ name, sw: "Paper", ver: "26.3" });
const send = (id: string, text: string) => {
  setDraftText(id, text);
  return sendMessage();
};

test("KI schreibt Dateien, prüft sich selbst und legt einen Stand an", async () => {
  const { id } = project();
  const requests = answers(FIX("src/main/resources/neu.txt", "Hallo"));
  await send(id, "Mach etwas");
  const result = getProject(id);
  expect(result?.files["src/main/resources/neu.txt"]).toBe("Hallo\n");
  expect(requests).toHaveLength(2);
  expect(requests[1]?.messages[0]?.role).toBe("system");
  // Die Selbstprüfung sieht den neuen Stand
  expect(requests[1]?.messages.some((m) => m.content.includes("neu.txt===\nHallo"))).toBe(true);
  expect(result?.chat.map((m) => m.role)).toEqual(["user", "ai", "ai"]);
  expect(result?.history[0]?.label).toBe("KI: Mach etwas");
  expect(useProjects.getState().activeFile).toBe("src/main/resources/neu.txt");
  expect(view().live).toBeNull();
  expect(isRunning()).toBe(false);
  expect(getDraft(id).text).toBe("");
});

test("Projektwechsel während der KI-Antwort: Ergebnis landet beim ursprünglichen Projekt", async () => {
  const a = project("A");
  const b = project("B");
  openProject(a.id);
  let release = () => {};
  fake.chat = async (_request, onDelta) => {
    await new Promise<void>((resolve) => {
      release = resolve;
    });
    onDelta(FIX("neu.txt", "x"));
  };
  setSetting("selfReview", false);
  const running = send(a.id, "los");
  openProject(b.id);
  const opened = useProjects.getState().activeFile;
  await Bun.sleep(5);
  release();
  await running;
  expect(getProject(a.id)?.files["neu.txt"]).toBe("x\n");
  expect(getProject(b.id)?.files["neu.txt"]).toBeUndefined();
  expect(getProject(b.id)?.chat).toEqual([]);
  expect(useProjects.getState().activeFile).toBe(opened);
});

test("Projekt während der Antwort gelöscht: Ergebnis wird verworfen", async () => {
  const a = project("A");
  const b = project("B");
  openProject(a.id);
  hangingChat();
  setSetting("confirmDelete", false);
  const running = send(a.id, "los");
  await until(() => view().live);
  expect(await askDeleteProject(a.id)).toBe(true);
  await running;
  expect(useProjects.getState().projects.map((p) => p.id)).toEqual([b.id]);
  expect(getProject(b.id)?.chat).toEqual([]);
  expect(isRunning()).toBe(false);
});

test("Stoppen verwirft halbe Dateien und meldet es im Chat", async () => {
  const { id } = project();
  hangingChat();
  const running = send(id, "los");
  await until(() => view().live);
  await stopRun();
  await running;
  expect(getProject(id)?.files["neu.txt"]).toBeUndefined();
  expect(getProject(id)?.chat.at(-1)?.text).toBe("Gestoppt.");
  expect(Object.values(view().steps)).not.toContain("active");
});

test("nur ein Vorgang gleichzeitig", async () => {
  const { id } = project();
  hangingChat();
  const running = send(id, "los");
  await until(() => view().live);
  await buildCurrentProject();
  expect(useRun.getState().active?.kind).toBe("chat");
  await stopRun();
  await running;
});

test("ohne bereite KI bleibt der Text stehen", async () => {
  useAi.setState({ reachable: false });
  const { id } = project();
  await send(id, "Wunsch");
  expect(getDraft(id).text).toBe("Wunsch");
  expect(getProject(id)?.chat).toEqual([]);
});

test("feste Vorlagen ohne KI", async () => {
  setSetting("aiMode", "demo");
  const { id } = project();
  await requestFeature("shop");
  const names = Object.keys(getProject(id)?.files ?? {}).join();
  expect(names).toContain("ShopMenu.java");
  expect(names).toContain("Economy.java");
  expect(getProject(id)?.chat.at(-1)?.text).toContain("Strukturprüfung ist bestanden");
  await send(id, "Bau mir ein Raumschiff");
  expect(getProject(id)?.chat.at(-1)?.text).toContain("keine Vorlage");
});

test("Idee und Vorlage legen passende Projekte an", async () => {
  answers("Hallo");
  expect(startFromIdea("Homes für Folia 1.21.4")).toBe(true);
  expect(getCurrentProject()).toMatchObject({ name: "Homes-System", sw: "Folia", ver: "1.21.4" });
  await until(() => !isRunning());
  startTemplate("economy");
  expect(getCurrentProject()?.chat[0]?.changed.join()).toContain("Economy.java");
});

test("Build gelingt mit eigener Vorlage ohne Rückfrage, auch nach dem Umbenennen", async () => {
  const { id } = project();
  setSetting("pkg", "de.anders");
  useProjects.setState((s) => ({ projects: s.projects.map((p) => ({ ...p, name: "Neu" })) }));
  await buildCurrentProject();
  expect(useDialogs.getState().queue).toEqual([]);
  expect(view().artifact).toMatchObject({ native: true, name: "Test.jar" });
  expect(view().steps).toMatchObject({ build: "done", fix: "skip", done: "done" });
  expect(getProject(id)?.chat).toEqual([]);
});

test("fremdes Build-Skript nur nach Zustimmung", async () => {
  const { id } = project();
  let builds = 0;
  fake.build = async () => {
    builds++;
    return { file: "x", name: "x.jar", size: 1 };
  };
  writeFiles(id, { ...getProject(id)?.files, "build.gradle": "println 'fremd'" });
  const answer = async (value: boolean) => {
    const running = buildCurrentProject();
    await until(() => useDialogs.getState().queue.length);
    const [dialog] = useDialogs.getState().queue;
    if (dialog?.kind === "confirm") dialog.answer(value);
    await running;
  };
  await answer(false);
  expect(builds).toBe(0);
  await answer(true);
  expect(builds).toBe(1);
  await buildCurrentProject();
  expect(builds).toBe(2);
});

test("Compilerfehler: KI korrigiert und der zweite Versuch gelingt", async () => {
  const { id } = project();
  const requests = answers(FIX("neu.txt", "korrigiert"));
  let builds = 0;
  fake.build = async () => {
    if (builds++) return { file: "x", name: "x.jar", size: 1 };
    emitBuildLog("A.java:3: error: cannot find symbol", "err");
    throw { cancelled: false, message: "Build fehlgeschlagen" };
  };
  await buildCurrentProject();
  expect(builds).toBe(2);
  expect(requests[0]?.messages.at(-1)?.content).toContain("cannot find symbol");
  expect(view().steps).toMatchObject({ build: "done", fix: "done", done: "done" });
  expect(getProject(id)?.files["neu.txt"]).toBe("korrigiert\n");
});

test("Korrekturschleife endet nach maxFix Versuchen", async () => {
  project();
  setSetting("maxFix", 2);
  setSetting("selfReview", false);
  answers(FIX("a.txt", "1"), FIX("a.txt", "2"), FIX("a.txt", "3"));
  let builds = 0;
  fake.build = async () => {
    builds++;
    emitBuildLog("e: Fehler", "err");
    throw { cancelled: false, message: "kaputt" };
  };
  await buildCurrentProject();
  expect(builds).toBe(3);
  expect(view().steps.build).toBe("error");
  expect(view().consoleState).toBe("error");
});

test("Korrekturschleife versucht es weiter, wenn die KI nichts ändert", async () => {
  const { id } = project();
  setSetting("maxFix", 3);
  setSetting("selfReview", false);
  const same = FIX("build.gradle", getProject(id)?.files["build.gradle"] ?? "");
  const requests = answers(same, FIX("a.txt", "neu"), same);
  let builds = 0;
  fake.build = async () => {
    builds++;
    emitBuildLog("e: Fehler", "err");
    throw { cancelled: false, message: "kaputt" };
  };
  await buildCurrentProject();
  expect(requests).toHaveLength(3);
  expect(builds).toBe(2);
  expect(getProject(id)?.chat.at(-1)?.text).toContain("konnte die Fehler nicht beheben");
  expect(view().steps).toMatchObject({ build: "error", fix: "error" });
});

test("KI, die sich endlos wiederholt, wird angehalten und zählt als Versuch", async () => {
  const { id } = project();
  setSetting("maxFix", 2);
  setSetting("selfReview", false);
  let requests = 0;
  let stop: (error: unknown) => void = () => {};
  fake.chat = (_request, onDelta) => {
    if (requests++) {
      onDelta(FIX("a.txt", "neu"));
      return Promise.resolve();
    }
    return new Promise((_, fail) => {
      stop = fail;
      for (let i = 0; i < 40; i++) onDelta("Ich korrigiere jetzt den Import in der Klasse. ");
    });
  };
  fake.cancelAiRequest = async () => stop({ cancelled: true, message: "abgebrochen" });
  let builds = 0;
  fake.build = async () => {
    if (builds++) return { file: "x", name: "x.jar", size: 1 };
    emitBuildLog("e: Fehler", "err");
    throw { cancelled: false, message: "kaputt" };
  };
  await buildCurrentProject();
  expect(requests).toBe(2);
  expect(view().steps.build).toBe("done");
  const chat = JSON.stringify(getProject(id)?.chat);
  expect(chat).toContain("ständig wiederholt");
  expect(chat).not.toContain("Ich korrigiere jetzt");
});

test("Zu lange Nachricht wird nicht gesendet und bleibt stehen", async () => {
  const { id } = project();
  const requests = answers("ok");
  const text = "x".repeat(54_000);
  await send(id, text);
  expect(requests).toEqual([]);
  expect(getDraft(id).text).toBe(text);
});

test("Schon Getipptes bleibt bei Log und Schnellauswahl erhalten", async () => {
  const { id } = project();
  answers("ok");
  setDraftText(id, "Mein Text");
  attachLog(id, "log");
  expect(getDraft(id).text).toStartWith("Mein Text\n\nFinde");
  await requestFeature("shop");
  expect(getDraft(id).text).toStartWith("Mein Text");
});

test("Doppelte Startmeldung der KI löst keinen falschen Hinweis aus", async () => {
  hideBanner();
  const engine = { state: "on", installed: true, text: "", pct: -1 } as const;
  useAi.setState({ engine: { ...engine, state: "off" }, reachable: false, models: [] });
  await Promise.all([handleEngineState(engine), handleEngineState(engine)]);
  expect(getBanner()).toBeNull();
  expect(useAi.getState().reachable).toBe(true);
});

test("Strukturfehler stoppen den Build, wenn die Autokorrektur aus ist", async () => {
  const { id } = project();
  setSetting("autoFix", false);
  writeFiles(id, { ...getProject(id)?.files, "a.json": "{" });
  await buildCurrentProject();
  expect(view().steps.build).toBe("error");
  expect(view().artifact).toBeNull();
});

test("Testserver startet nach EULA mit den richtigen Werten", async () => {
  const { id } = project();
  const started: unknown[] = [];
  fake.startServer = async (request) => void started.push(request);
  const running = testPlugin();
  await until(() => useDialogs.getState().queue.length);
  const [dialog] = useDialogs.getState().queue;
  if (dialog?.kind === "confirm") dialog.answer(true);
  await running;
  expect(started).toEqual([
    expect.objectContaining({ id, kind: "paper", ver: "26.3", java: 25, eula: true, files: {} }),
  ]);
  expect(getSettings().eula).toBe(true);
  expect(useServer.getState()).toMatchObject({ state: "work", projectId: id });
});

test("Testserver startet nicht, wenn der Build scheitert", async () => {
  project();
  setSetting("eula", true);
  setSetting("maxFix", 0);
  fake.build = async () => {
    throw { cancelled: false, message: "kaputt" };
  };
  let started = false;
  fake.startServer = async () => {
    started = true;
  };
  useServer.setState({ state: "off", projectId: null });
  await testPlugin();
  expect(started).toBe(false);
  expect(useServer.getState()).toMatchObject({ state: "off", crashed: true });

  let stopped = false;
  fake.stopServer = async () => {
    stopped = true;
  };
  useServer.setState({ state: "on", crashed: false });
  await testPlugin();
  expect(stopped).toBe(false);
  expect(useServer.getState()).toMatchObject({ state: "on", crashed: false });
});

test("Server-Log ist begrenzt, zählt Fehler und liefert den richtigen Ausschnitt", async () => {
  useServer.setState({ log: [], errors: 0 });
  for (let i = 0; i < 3100; i++) handleServerLog({ line: `Zeile ${i}`, kind: "" });
  handleServerLog({ line: "java.lang.Exception: Ups", kind: "err" });
  expect(serverProblem()).toStartWith("Zeile 3095\n");
  expect(useServer.getState().log).toHaveLength(3000);
  expect(useServer.getState().errors).toBe(1);
});

test("KI-Einrichtung in drei Schritten, anhalten und fortsetzen", async () => {
  const model = "qwen3.5:4b-q4_K_M";
  const { models } = useAi.getState();
  let fail: (error: unknown) => void = () => {};
  fake.pullModel = (_id, _target, _model, onProgress) => {
    onProgress({ completed: 1e9, total: 3.3e9 });
    return new Promise((_, reject) => {
      fail = reject;
    });
  };
  fake.cancelAiRequest = async () => fail({ cancelled: true, message: "" });
  const first = setupAi(model);
  await until(() => useAi.getState().setup?.step === 2);
  expect(useAi.getState().setup?.pct).toBe(30);
  cancelSetup();
  await first;
  expect(useAi.getState()).toMatchObject({ setup: null, setupError: "" });
  expect(getSettings().setupModel).toBe(model);

  fake.pullModel = async () => {
    fake.aiModels = async () => [...models, { name: model, size: 1 }];
  };
  await setupAi(model);
  expect(getSettings().model).toBe(model);
  expect(getSettings().setupModel).toBe("");
  expect(useAi.getState().reachable).toBe(true);
});

test("Dateien: Umbenennen, doppelte Namen und Stände", () => {
  const { id } = project();
  expect(setFile(id, "readme.MD", "")).toBe("Diese Datei gibt es schon");
  expect(setFile(id, "constructor", "x")).toBeNull();
  expect(setFile(id, "src", "x")).toContain("nicht gleich");
  expect(setFile(id, "build.gradle/x.txt", "x")).toContain("nicht gleich");
  expect(renameFile(id, "constructor", "../x")).toBe("Ungültiger Dateipfad");
  expect(renameFile(id, "constructor", "Constructor")).toBeNull();
  expect(useProjects.getState().activeFile).toBe("Constructor");
  const first = getProject(id)?.history[0]?.id ?? "";
  restoreSnapshot(id, first);
  expect(getProject(id)?.files.Constructor).toBeUndefined();
  expect(getProject(id)?.history.map((h) => h.n)).toEqual([3, 2, 1]);
  expect(addSnapshot(id, "x")?.created).toBe(false);
});
