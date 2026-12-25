import { toast } from "sonner";
import { serverPlan } from "@/domain/server-plan";
import { host, inApp, toHostError } from "@/lib/host";
import { cancellable, isAbort } from "../abort";
import { confirm, confirmDelete } from "../dialogs";
import { getCurrentProject } from "../projects";
import { BUSY_MESSAGE, isRunning, startRun, stopRun, useRun } from "../run";
import { abandonServer, beginServer, isServerOn, stopServer } from "../server";
import { getSettings, setSetting } from "../settings";
import { buildProject } from "./build";

const askEula = () =>
  confirm({
    title: "Minecraft-EULA",
    body: "Der Testserver ist ein echter Minecraft-Server. Er darf nur starten, wenn du der Endnutzer-Lizenz von Minecraft zustimmst.\n\nDer Server läuft nur auf deinem PC. Plugins sind echte Programme und haben dort dieselben Rechte wie du. Teste deshalb nur Code, dem du vertraust.",
    confirmLabel: "Ich habe sie gelesen und stimme zu",
    link: { label: "minecraft.net/eula", url: "https://www.minecraft.net/eula" },
  });

/** Baut das geöffnete Projekt und startet damit den Testserver. */
export async function testPlugin(): Promise<void> {
  const project = getCurrentProject();
  if (!project || !inApp) return;
  const plan = serverPlan(project);
  if (!plan.ok) {
    toast.info(plan.error);
    return;
  }
  if (isRunning()) {
    toast.info(BUSY_MESSAGE);
    return;
  }
  if (plan.kind !== "velocity" && !getSettings().eula) {
    if (!(await askEula())) return;
    setSetting("eula", true);
  }

  await startRun(
    { kind: "test", label: "Testserver wird vorbereitet", projectId: project.id },
    async (run) => {
      // Ein laufender Server bleibt an, bis der neue Stand gebaut ist
      let begun = false;
      const begin = (text: string) => {
        begun = true;
        beginServer(run.projectId, getSettings().srvPort, text);
      };
      if (!isServerOn()) begin("Dein Projekt wird gebaut");
      try {
        if (!(await buildProject(run))) {
          const problem = "Das Projekt ließ sich nicht bauen.";
          if (begun) abandonServer(`${problem} Der Testserver wurde nicht gestartet.`);
          else toast.error(`${problem} Der Testserver läuft mit dem alten Stand weiter.`);
          return;
        }
        if (!begun) {
          await stopServer();
          begin("Testserver wird vorbereitet");
        }
        const { id, name, files } = run.project();
        const { srvPort, srvRam, srvOnline, srvFlat, eula } = getSettings();
        const { kind, ver, loader, java } = plan;
        await cancellable(
          run.signal,
          () =>
            host.startServer({
              id,
              name,
              kind,
              ver,
              loader,
              java,
              port: srvPort,
              ram: srvRam,
              online: srvOnline,
              flat: srvFlat,
              eula,
              files: kind === "vanilla" ? files : {},
            }),
          host.stopServer,
        );
      } catch (error) {
        if (begun) abandonServer(isAbort(error) ? "" : toHostError(error).message);
        throw error;
      }
    },
  );
}

/** Stoppen-Knopf: bricht die Vorbereitung ab oder beendet den laufenden Server. */
export async function stopTest(): Promise<void> {
  if (useRun.getState().active?.kind === "test") await stopRun();
  await stopServer();
}

export async function askResetWorld(projectId: string): Promise<void> {
  if (isServerOn()) {
    toast.info("Stoppe zuerst den Server");
    return;
  }
  const body = "Die Welt dieses Testservers wird gelöscht. Dein Projekt bleibt erhalten.";
  if (!(await confirmDelete("Testwelt löschen?", body))) return;
  try {
    await host.resetServerWorld(projectId);
    toast.success("Testwelt gelöscht");
  } catch (error) {
    toast.error(toHostError(error).message);
  }
}
