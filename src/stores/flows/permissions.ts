import type { Files } from "@/domain/project";
import { buildScripts, createFiles } from "@/domain/templates";
import { abortError } from "../abort";
import { useAi } from "../ai";
import { confirm } from "../dialogs";
import { trustScripts } from "../projects";
import type { Run } from "../run";
import { getSettings } from "../settings";

/** Holt die nötigen Zustimmungen. Ohne sie endet der Vorgang als „Gestoppt“. */
export async function askPermissions(run: Run, files: Files) {
  const tools =
    useAi.getState().info?.toolsReady ||
    (await confirm(
      {
        title: "Bauwerkzeuge laden?",
        body: "Zum Bauen lädt BlockForge einmalig Java 25 (Adoptium) und Gradle, zusammen rund 270 MB. Das geht automatisch. Danach lädt Gradle die Bibliotheken deiner Projekte. Mods brauchen zusätzlich Minecraft-Dateien und mehr Platz.",
        confirmLabel: "Laden und bauen",
      },
      run.signal,
    ));
  if (!tools) throw abortError();

  // Build-Skripte sind Programme. Veränderte oder fremde Skripte nur nach Zustimmung ausführen.
  const { name, sw, ver, trusted } = run.project();
  const scripts = buildScripts(files);
  if (scripts === trusted || scripts === buildScripts(createFiles(name, sw, ver, getSettings())))
    return;
  const allowed = await confirm(
    {
      title: "Build-Skript ausführen?",
      body: "Die Build-Dateien stammen nicht unverändert aus einer BlockForge-Vorlage. Sie können beliebige Programme auf deinem PC starten. Fahre nur fort, wenn du ihnen vertraust.",
      confirmLabel: "Vertrauen und bauen",
      danger: true,
    },
    run.signal,
  );
  if (!allowed) throw abortError();
  trustScripts(run.projectId, scripts);
}
