import type { Files } from "../../project";
import { SOFTWARE } from "../../software";
import type { TemplateContext } from "../context";
import { FEATURE_MARK } from "../feature";
import { gradleJava, gradleSettings } from "../gradle";
export function bukkit({
  sw,
  ver,
  pkg,
  dir,
  res,
  cls,
  safe,
  author,
  java,
  mc26,
}: TemplateContext): Files {
  const files: Files = {};
  const classic = SOFTWARE[sw].group !== "Paper & Forks";
  const folia = sw === "Folia",
    api = folia ? "dev.folia:folia-api" : "io.papermc.paper:paper-api";
  const dep = classic
    ? `org.spigotmc:spigot-api:${ver}-R0.1-SNAPSHOT`
    : mc26
      ? `${api}:${ver}.build.+`
      : `${api}:${ver}-R0.1-SNAPSHOT`;
  files[`${dir + cls}.java`] = `package ${pkg};

import org.bukkit.plugin.java.JavaPlugin;

public final class ${cls} extends JavaPlugin {
    @Override
    public void onEnable() {
        saveDefaultConfig();

        ${FEATURE_MARK}

        getLogger().info("${safe} wurde aktiviert.");
    }

    @Override
    public void onDisable() {
        getLogger().info("${safe} wurde deaktiviert.");
    }
}
`;
  files[`${res}plugin.yml`] =
    `name: ${cls}\nversion: '1.0.0'\nmain: ${pkg}.${cls}\napi-version: '${ver.split(".").slice(0, 2).join(".")}'\nauthor: "${author}"\n${folia ? "folia-supported: true\n" : ""}`;
  files[`${res}config.yml`] = `# Konfiguration von ${safe}\n`;
  files["build.gradle"] = gradleJava({
    pkg,
    java,
    repos: classic
      ? ["https://hub.spigotmc.org/nexus/content/repositories/snapshots/"]
      : ["https://repo.papermc.io/repository/maven-public/"],
    deps: [`compileOnly '${dep}'`],
  });
  files["settings.gradle"] = gradleSettings(cls);
  return files;
}
