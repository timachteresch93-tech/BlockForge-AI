import { getCurrentProject, selectFile } from "@/stores/projects";
import { setJump, setTab } from "./view-state";

/** Zeigt eine Datei des geöffneten Projekts im Editor und springt zur Zeile (ab 1). */
export function openLine(path: string, line: number) {
  if (getCurrentProject()?.files[path] === undefined) return;
  selectFile(path);
  setTab("editor");
  setJump({ path, line });
}
