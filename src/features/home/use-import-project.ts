import { useNavigate } from "@tanstack/react-router";
import { importProject } from "@/stores/flows/project";

/** Öffnet ein ZIP als neues Projekt und wechselt danach in den Arbeitsbereich. */
export function useImportProject() {
  const navigate = useNavigate();
  return async (file: File) => {
    if (await importProject(file)) await navigate({ to: "/workspace" });
  };
}
