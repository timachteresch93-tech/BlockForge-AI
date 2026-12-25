import { afterEach, beforeEach, expect, test } from "bun:test";
import { normalizeDb, parseBackup, serializeDb } from "@/domain/db";
import {
  backupFile,
  browserStorage,
  flush,
  hasSaveProblem,
  loadState,
  restoreBackup,
  saveNow,
  startFresh,
  usePersistence,
  wipeData,
} from "@/stores/persistence";
import { createProject, editFile, getProject, useProjects } from "@/stores/projects";
import { getSettings, resetSettings, setSetting } from "@/stores/settings";
import { fake, resetHost } from "./host-mock";

let saved: string[] = [];
beforeEach(async () => {
  resetHost();
  saved = [];
  fake.saveState = async (json) => void saved.push(json);
  await wipeData();
});
afterEach(resetHost);

test("Beim Tippen ohne Autosave taucht nie wieder der alte Text auf", () => {
  const { id } = createProject({ name: "Tippen", sw: "Paper", ver: "1.21.4" });
  setSetting("autosave", false);
  const seen: (string | undefined)[] = [];
  const stop = useProjects.subscribe(() => seen.push(getProject(id)?.files["README.md"]));
  editFile(id, "README.md", "A");
  editFile(id, "README.md", "AB");
  stop();
  setSetting("autosave", true);
  expect(seen).toEqual(["A", "AB"]);
});

/** Sicherung, wie sie Version 0.3 geschrieben hat */
const OLD = {
  settings: {
    aiMode: "demo",
    srvRam: 4,
    eula: true,
    profile: "quatsch",
    pkg: "de.alt",
    scale: 500,
  },
  projects: [
    {
      id: "abc",
      name: "Alt",
      sw: "Paper",
      ver: "1.21.4",
      created: 1,
      updated: 2,
      trusted: "böse",
      files: { "a.txt": "x", "../b": "y", c: 5 },
      chat: [
        { role: "user", text: "hi", atts: [{ name: "b", type: "image", thumb: "javascript:x" }] },
        { text: 5 },
        null,
      ],
      history: [{ id: "h1", n: 3, label: "L", ts: 4, files: { "a.txt": "w" } }, null],
    },
    { id: "abc", name: "Doppelt", sw: "Paper", ver: "26.3" },
    { id: "weg", sw: "Unbekannt" },
  ],
  current: "abc",
};

test("alte Sicherung wird umgewandelt", () => {
  const db = parseBackup(JSON.stringify(OLD));
  expect(db.settings).toMatchObject({
    aiMode: "ollama",
    engine: "eigen",
    srvRam: 2,
    eula: false,
    profile: "ausgewogen",
    pkg: "de.alt",
    scale: 125,
    theme: "dark",
  });
  expect(db.projects).toHaveLength(2);
  expect(new Set(db.projects.map((p) => p.id)).size).toBe(2);
  const [project] = db.projects;
  expect(project?.files).toEqual({ "a.txt": "x" });
  expect(project?.trusted).toBeUndefined();
  expect(project?.chat).toHaveLength(1);
  expect(project?.chat[0]?.atts[0]?.thumb).toBe("");
  expect(project?.history[0]).toEqual({
    id: "h1",
    n: 3,
    label: "L",
    ts: 4,
    files: { "a.txt": "w" },
  });
  expect(db.current).toBe("abc");
});

test("kaputte Eingaben ergeben leere Daten oder eine Meldung", () => {
  expect(normalizeDb(null).projects).toEqual([]);
  expect(() => parseBackup("{")).toThrow("JSON");
  expect(() => parseBackup("{}")).toThrow("Keine BlockForge-Sicherung");
});

test("speichert gebündelt und lädt dasselbe wieder", async () => {
  const project = createProject({ name: "A", sw: "Paper", ver: "26.3" });
  setSetting("author", "Tim");
  await Bun.sleep(400);
  expect(saved).toHaveLength(1);
  const before = getProject(project.id);
  fake.loadState = async () => saved[0] ?? null;
  await loadState();
  expect(getProject(project.id)).toEqual(before);
  expect(before?.history).toHaveLength(1);
  expect(getSettings().author).toBe("Tim");
  expect(serializeDb(normalizeDb(JSON.parse(saved[0] ?? ""), { keepTrust: true }))).toBe(
    saved[0] ?? "",
  );
});

test("nie zwei Schreibvorgänge gleichzeitig, der letzte Stand gewinnt", async () => {
  let running = 0;
  let most = 0;
  fake.saveState = async (json) => {
    most = Math.max(most, ++running);
    await Bun.sleep(20);
    running--;
    saved.push(json);
  };
  setSetting("author", "1");
  const first = flush();
  await Bun.sleep(5);
  setSetting("author", "2");
  await Promise.all([first, flush()]);
  expect(most).toBe(1);
  expect(JSON.parse(saved.at(-1) ?? "").settings.author).toBe("2");
});

test("Fehler werden gemeldet und beim nächsten Mal behoben", async () => {
  fake.saveState = async () => {
    throw { cancelled: false, message: "Platte voll" };
  };
  setSetting("author", "x");
  expect(await flush()).toBe(false);
  expect(usePersistence.getState()).toMatchObject({ state: "error" });
  expect(usePersistence.getState().message).toContain("Platte voll");
  fake.saveState = async (json) => void saved.push(json);
  expect(await flush()).toBe(true);
  expect(usePersistence.getState().state).toBe("saved");
});

test("unlesbare Daten werden nicht überschrieben", async () => {
  fake.loadState = async () => "{kaputt";
  await loadState();
  expect(usePersistence.getState().state).toBe("load-error");
  setSetting("author", "neu");
  expect(await flush()).toBe(false);
  expect(saved).toHaveLength(0);
  expect(await startFresh()).toBe(true);
  expect(saved).toHaveLength(1);
});

test("ohne Autosave wird Getipptes erst mit Strg+S gespeichert", async () => {
  const { id } = createProject({ name: "A", sw: "Paper", ver: "26.3" });
  await flush();
  setSetting("autosave", false);
  editFile(id, "README.md", "getippt");
  setSetting("author", "anderes");
  await flush();
  const readme = () => JSON.parse(saved.at(-1) ?? "").projects[0].files["README.md"];
  expect(readme()).not.toBe("getippt");
  expect(JSON.parse(saved.at(-1) ?? "").settings.author).toBe("anderes");
  await saveNow();
  expect(readme()).toBe("getippt");
  expect(useProjects.getState().unsaved).toEqual({});
});

test("Chats werden auf Wunsch nicht gespeichert, die Sicherung enthält sie", async () => {
  await restoreBackup(parseBackup(JSON.stringify(OLD)));
  setSetting("saveChat", false);
  await flush();
  expect(JSON.parse(saved.at(-1) ?? "").projects[0].chat).toEqual([]);
  expect(JSON.parse(backupFile().json).projects[0].chat).toHaveLength(1);
});

test("Browser-Speicher nutzt den alten Schlüssel", async () => {
  const items = new Map<string, string>();
  const original = Object.getOwnPropertyDescriptor(globalThis, "localStorage");
  Object.defineProperty(globalThis, "localStorage", {
    configurable: true,
    value: {
      getItem: (key: string) => items.get(key) ?? null,
      setItem: (key: string, value: string) => items.set(key, value),
    },
  });
  await browserStorage.save("x");
  expect(items.get("blockforge.v2")).toBe("x");
  expect(await browserStorage.load()).toBe("x");
  if (original) Object.defineProperty(globalThis, "localStorage", original);
  else Reflect.deleteProperty(globalThis, "localStorage");
});

test("Zurücksetzen behält Anbieterdaten", () => {
  setSetting("legal", { ...getSettings().legal, name: "Max" });
  setSetting("author", "x");
  resetSettings();
  expect(getSettings()).toMatchObject({ author: "", legal: { name: "Max" } });
});

test("Daten einer neueren Version werden nicht überschrieben", async () => {
  fake.loadState = async () => JSON.stringify({ settings: { v: 9 }, projects: [{ sw: "Neu" }] });
  await loadState();
  expect(usePersistence.getState().state).toBe("load-error");
  setSetting("tab", 8);
  expect(await flush()).toBe(false);
  expect(saved).toEqual([]);
  expect(() => parseBackup('{"settings":{"v":9},"projects":[]}')).toThrow("neueren Version");
});

test("ungültige Zeitpunkte werden ersetzt", () => {
  const db = normalizeDb({
    projects: [{ sw: "Paper", ver: "26.3", updated: 1e300, history: [{ ts: -1e300, files: {} }] }],
  });
  expect(() => new Date(db.projects[0]?.updated ?? Number.NaN).toISOString()).not.toThrow();
  expect(db.projects[0]?.history[0]?.ts).toBe(0);
});

test("ein Speicherfehler bleibt bis zum nächsten Erfolg sichtbar", async () => {
  fake.saveState = async () => {
    throw { cancelled: false, message: "gesperrt" };
  };
  setSetting("tab", 6);
  expect(await flush()).toBe(false);
  setSetting("tab", 7);
  expect(usePersistence.getState().state).toBe("pending");
  expect(hasSaveProblem(usePersistence.getState())).toBe(true);
  fake.saveState = async (json) => void saved.push(json);
  expect(await flush()).toBe(true);
  expect(hasSaveProblem(usePersistence.getState())).toBe(false);
});
