import type { Files } from "../../project";
import type { TemplateContext } from "../context";
import { gradleJava, gradleSettings } from "../gradle";
export function fabric({
  ver,
  pkg,
  dir,
  res,
  cls,
  slug,
  safe,
  author,
  java,
  mc26,
}: TemplateContext): Files {
  const files: Files = {};
  files[`${dir + cls}.java`] = `package ${pkg};

import net.fabricmc.api.ModInitializer;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;

public final class ${cls} implements ModInitializer {
    public static final String MOD_ID = "${slug}";
    public static final Logger LOGGER = LoggerFactory.getLogger(MOD_ID);

    @Override
    public void onInitialize() {
        LOGGER.info("${safe} wurde geladen.");
    }
}
`;
  files[`${res}fabric.mod.json`] = `${JSON.stringify(
    {
      schemaVersion: 1,
      id: slug,
      version: "1.0.0",
      name: safe,
      authors: [author],
      license: "All-Rights-Reserved",
      environment: "*",
      entrypoints: { main: [`${pkg}.${cls}`] },
      depends: { fabricloader: ">=0.16.0", minecraft: ver, java: `>=${java}` },
    },
    null,
    2,
  )}\n`;
  files["build.gradle"] = gradleJava({
    pkg,
    java,
    plugins: `\n    id 'net.fabricmc.fabric-loom${mc26 ? "" : "-remap"}' version '1.20.2'`,
    repos: [],
    deps: [
      `minecraft 'com.mojang:minecraft:${ver}'`,
      ...(mc26 ? [] : ["mappings loom.officialMojangMappings()"]),
      `${mc26 ? "implementation" : "modImplementation"} 'net.fabricmc:fabric-loader:0.20.1'`,
    ],
  });
  files["settings.gradle"] = gradleSettings(cls, ["https://maven.fabricmc.net/"]);
  return files;
}
