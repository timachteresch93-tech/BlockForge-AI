import { create } from "zustand";
import { uid } from "@/domain/format";
import {
  type ChatMessage,
  clashesWithFolder,
  cleanPath,
  type Files,
  findPath,
  MAX_PROJECT_NAME,
  mainFile,
  type Project,
  type Snapshot,
  sameFiles,
} from "@/domain/project";
import type { SoftwareId } from "@/domain/software";
import { buildScripts, createFiles } from "@/domain/templates";
import { getSettings, useSettings } from "./settings";

type ProjectsState = {
  /** Neuestes zuerst */
  projects: Project[];
  currentId: string | null;
  /** Im Editor geöffnete Datei des aktuellen Projekts */
  activeFile: string | null;
  /**
   * Nur bei ausgeschaltetem Autosave: zuletzt gespeicherte Dateien der Projekte, in denen seitdem
   * getippt wurde. Die Sicherung schreibt diesen Stand, bis der Nutzer selbst speichert.
   */
  unsaved: Record<string, Files>;
};

export const useProjects = create<ProjectsState>()(() => ({
  projects: [],
  currentId: null,
  activeFile: null,
  unsaved: {},
}));

const find = (state: ProjectsState, id: string | null) =>
  state.projects.find((p) => p.id === id) ?? null;

export const useCurrentProject = () => useProjects((s) => find(s, s.currentId));
export const useHasUnsaved = () =>
  useProjects((s) => s.currentId !== null && Object.hasOwn(s.unsaved, s.currentId));
export const getProject = (id: string | null) => find(useProjects.getState(), id);
export const getCurrentProject = () => getProject(useProjects.getState().currentId);

const without = <T>(map: Record<string, T>, id: string): Record<string, T> =>
  Object.fromEntries(Object.entries(map).filter(([key]) => key !== id));

function patch(id: string, change: (project: Project) => Partial<Project>) {
  useProjects.setState((s) => ({
    projects: s.projects.map((p) => (p.id === id ? { ...p, ...change(p) } : p)),
  }));
}

// ------------------------------------------------------------------ Projekte

export type NewProject = { name: string; sw: SoftwareId; ver: string; files?: Files };

/** Legt ein Projekt an und öffnet es. Ohne `files` entsteht das passende Grundgerüst. */
export function createProject({ name, sw, ver, files }: NewProject): Project {
  const title = name.replace(/\s+/g, " ").trim().slice(0, MAX_PROJECT_NAME) || "Projekt";
  const { author, pkg } = getSettings();
  const content = files ?? createFiles(title, sw, ver, { author, pkg });
  const now = Date.now();
  const project: Project = {
    id: uid(),
    name: title,
    sw,
    ver,
    created: now,
    updated: now,
    files: content,
    chat: [],
    history: [],
    // Eigene Vorlagen gelten als vertraut, importierte Build-Skripte nicht
    ...(files ? {} : { trusted: buildScripts(content) }),
  };
  useProjects.setState((s) => ({ projects: [project, ...s.projects] }));
  openProject(project.id);
  addSnapshot(project.id, "Projekt erstellt");
  return project;
}

export function openProject(id: string): boolean {
  const project = getProject(id);
  if (!project) return false;
  if (useProjects.getState().currentId !== id)
    useProjects.setState({ currentId: id, activeFile: mainFile(project.files) });
  return true;
}

/** Entfernt nur die Daten. Nachfrage und Testserver erledigt `askDeleteProject`. */
export function removeProject(id: string) {
  useProjects.setState((s) => {
    const projects = s.projects.filter((p) => p.id !== id);
    const unsaved = without(s.unsaved, id);
    if (s.currentId !== id) return { projects, unsaved };
    const next = projects[0];
    return {
      projects,
      unsaved,
      currentId: next?.id ?? null,
      activeFile: next ? mainFile(next.files) : null,
    };
  });
}

const SAME_NAME = "Datei und Ordner dürfen nicht gleich heißen";

export function setProjectName(id: string, name: string) {
  const title = name.trim().slice(0, MAX_PROJECT_NAME);
  if (title) patch(id, () => ({ name: title, updated: Date.now() }));
}

export const trustScripts = (id: string, fingerprint: string) =>
  patch(id, () => ({ trusted: fingerprint }));

/** Ersetzt alle Projekte, etwa beim Start oder nach einer Sicherung. */
export function replaceProjects(projects: Project[], currentId: string | null) {
  const current = projects.find((p) => p.id === currentId);
  useProjects.setState({
    projects,
    currentId: current?.id ?? null,
    activeFile: current ? mainFile(current.files) : null,
    unsaved: {},
  });
}

// ------------------------------------------------------------------- Dateien

export const selectFile = (path: string | null) => useProjects.setState({ activeFile: path });

/** Ersetzt alle Dateien eines Projekts. Gilt als gespeichert, auch ohne Autosave. */
export function writeFiles(id: string, files: Files) {
  patch(id, () => ({ files, updated: Date.now() }));
  useProjects.setState((s) => {
    const activeGone =
      s.currentId === id && s.activeFile !== null && files[s.activeFile] === undefined;
    return {
      unsaved: without(s.unsaved, id),
      ...(activeGone ? { activeFile: mainFile(files) } : {}),
    };
  });
}

/** Tippen im Editor. */
export function editFile(id: string, path: string, content: string) {
  const project = getProject(id);
  if (!project || project.files[path] === undefined || project.files[path] === content) return;
  const edited = { ...project, files: { ...project.files, [path]: content }, updated: Date.now() };
  // In einem Schritt: Ein Zwischenstand mit altem Text würde den Editor zurücksetzen
  useProjects.setState((s) => ({
    projects: s.projects.map((p) => (p.id === id ? edited : p)),
    unsaved: getSettings().autosave ? s.unsaved : { [id]: project.files, ...s.unsaved },
  }));
}

/** Übernimmt getippten Text in den gespeicherten Stand. */
export const commitEdits = () => useProjects.setState({ unsaved: {} });

/** Legt eine Datei an oder ersetzt sie. Liefert eine Fehlermeldung oder null. */
export function setFile(id: string, input: string, content: string, overwrite = false) {
  const project = getProject(id);
  const path = cleanPath(input);
  if (!project || !path) return "Ungültiger Dateipfad";
  const existing = findPath(project.files, path);
  if (existing && !overwrite) return "Diese Datei gibt es schon";
  if (clashesWithFolder(project.files, path)) return SAME_NAME;
  writeFiles(id, { ...project.files, [existing ?? path]: content });
  if (useProjects.getState().currentId === id) selectFile(existing ?? path);
  return null;
}

/** Liefert eine Fehlermeldung oder null. */
export function renameFile(id: string, from: string, input: string): string | null {
  const project = getProject(id);
  const to = cleanPath(input);
  const content = project?.files[from];
  if (!project || !to || content === undefined) return "Ungültiger Dateipfad";
  if (to === from) return null;
  const existing = findPath(project.files, to);
  if (existing && existing !== from) return "Diese Datei gibt es schon";
  if (clashesWithFolder(without(project.files, from), to)) return SAME_NAME;
  const wasActive = useProjects.getState().activeFile === from;
  writeFiles(id, { ...without(project.files, from), [to]: content });
  if (wasActive) selectFile(to);
  return null;
}

/** Sichert vorher einen Stand, damit sich das Löschen zurücknehmen lässt. */
export function deleteFile(id: string, path: string) {
  const project = getProject(id);
  if (!project || project.files[path] === undefined) return;
  addSnapshot(id, `Vor dem Löschen von ${path.split("/").pop()}`);
  writeFiles(id, without(project.files, path));
}

// ------------------------------------------------------------------- Verlauf

/** Speichert einen Stand. Ohne Änderungen seit dem letzten kommt dieser zurück (created: false). */
export function addSnapshot(
  id: string,
  label: string,
): { snapshot: Snapshot; created: boolean } | null {
  const project = getProject(id);
  if (!project) return null;
  useProjects.setState((s) => ({ unsaved: without(s.unsaved, id) }));
  const last = project.history[0];
  if (last && sameFiles(last.files, project.files)) return { snapshot: last, created: false };
  const snapshot: Snapshot = {
    id: uid(),
    n: (last?.n ?? 0) + 1,
    label,
    ts: Date.now(),
    files: project.files,
  };
  const { maxSnap } = getSettings();
  patch(id, (p) => ({ history: [snapshot, ...p.history].slice(0, maxSnap) }));
  return { snapshot, created: true };
}

/** Sichert den jetzigen Stand und stellt danach den gewählten wieder her. */
export function restoreSnapshot(id: string, snapshotId: string): Snapshot | null {
  const wanted = getProject(id)?.history.find((h) => h.id === snapshotId);
  if (!wanted) return null;
  addSnapshot(id, "Vor Wiederherstellung");
  writeFiles(id, wanted.files);
  addSnapshot(id, `Stand #${wanted.n} wiederhergestellt`);
  return wanted;
}

export const deleteSnapshot = (id: string, snapshotId: string) =>
  patch(id, (p) => ({ history: p.history.filter((h) => h.id !== snapshotId) }));

useSettings.subscribe((settings, before) => {
  if (settings.maxSnap < before.maxSnap)
    useProjects.setState((s) => ({
      projects: s.projects.map((p) => ({ ...p, history: p.history.slice(0, settings.maxSnap) })),
    }));
  if (settings.autosave && !before.autosave) commitEdits();
});

// ---------------------------------------------------------------------- Chat

export function addMessage(
  id: string,
  message: Pick<ChatMessage, "role" | "text"> & Partial<ChatMessage>,
) {
  const full: ChatMessage = {
    id: uid(),
    ts: Date.now(),
    src: "",
    changed: [],
    atts: [],
    ...message,
  };
  patch(id, (p) => ({ chat: [...p.chat, full], updated: Date.now() }));
}

export const clearChats = () =>
  useProjects.setState((s) => ({ projects: s.projects.map((p) => ({ ...p, chat: [] })) }));
