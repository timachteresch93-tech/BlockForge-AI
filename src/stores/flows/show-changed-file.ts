import { changedFiles, type Files } from "@/domain/project";
import { selectFile, useProjects } from "../projects";

/** Zeigt die passende Datei, aber nur wenn das Projekt noch geöffnet ist. */
export function showChangedFile(projectId: string, before: Files, after: Files) {
  if (useProjects.getState().currentId !== projectId) return;
  const changed = changedFiles(before, after);
  const best =
    changed.find((path) => path.endsWith(".java") && before[path] === undefined) ??
    changed.find((path) => path.endsWith(".java")) ??
    changed[0];
  if (best) selectFile(best);
}
