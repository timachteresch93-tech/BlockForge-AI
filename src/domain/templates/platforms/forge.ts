import type { Files } from "../../project";
import { atLeast, FORGE, NEOFORGE } from "../../software";
import type { TemplateContext } from "../context";
import { gradleJava, gradleSettings } from "../gradle";
export function forge({
  sw,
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
  const neo = sw === "NeoForge",
    loader = neo ? (NEOFORGE[ver] ?? "") : (FORGE[ver] ?? "");
  files[`${dir + cls}.java`] = `package ${pkg};

import com.mojang.logging.LogUtils;
import net.${neo ? "neoforged" : "minecraftforge"}.fml.common.Mod;
import org.slf4j.Logger;

@Mod(${cls}.MOD_ID)
public final class ${cls} {
    public static final String MOD_ID = "${slug}";
    private static final Logger LOGGER = LogUtils.getLogger();

    public ${cls}() {
        LOGGER.info("${safe} wurde geladen.");
    }
}
`;
  const dep = (id: string, range: string) =>
    `[[dependencies.${slug}]]\nmodId = "${id}"\n${neo ? 'type = "required"' : "mandatory = true"}\nversionRange = "${range}"\nordering = "NONE"\nside = "BOTH"\n`;
  files[`${res}META-INF/${neo && atLeast(ver, "1.20.5") ? "neoforge.mods.toml" : "mods.toml"}`] =
    `modLoader = "javafml"\nloaderVersion = "[1,)"\nlicense = "All Rights Reserved"\n\n[[mods]]\nmodId = "${slug}"\nversion = "1.0.0"\ndisplayName = "${safe}"\nauthors = "${author}"\ndescription = "${safe}"\n\n${dep(neo ? "neoforge" : "forge", `[${loader.split(".")[0]},)`)}\n${dep("minecraft", `[${ver}]`)}`;
  files[`${res}pack.mcmeta`] =
    `${JSON.stringify({ pack: { description: safe, pack_format: 15 } }, null, 2)}\n`;
  if (neo) {
    files["build.gradle"] = gradleJava({
      pkg,
      java,
      plugins: "\n    id 'net.neoforged.moddev' version '2.0.151'",
      deps: [],
      extra: `neoForge {\n    version = '${loader}'\n    mods {\n        ${slug} {\n            sourceSet sourceSets.main\n        }\n    }\n}\n\n`,
    });
    files["settings.gradle"] = gradleSettings(cls, ["https://maven.neoforged.net/releases"]);
  } else {
    // Aufbau wie in den offiziellen Forge-Vorlagen. Bis 1.20.4 nutzt Forge zur Laufzeit SRG-Namen, daher der Renamer.
    const srg = !atLeast(ver, "1.20.5");
    files["build.gradle"] =
      gradleJava({
        pkg,
        java,
        plugins:
          "\n    id 'net.minecraftforge.gradle' version '[7.0.17,8)'" +
          (srg ? "\n    id 'net.minecraftforge.renamer' version '1.1.8+'" : ""),
        extra: mc26
          ? ""
          : `minecraft {\n    mappings channel: 'official', version: '${ver}'\n}\n\n`,
        deps: [`implementation minecraft.dependency('net.minecraftforge:forge:${ver}-${loader}')`],
      }).replace(
        "    mavenCentral()\n",
        "    minecraft.mavenizer(it)\n    maven fg.forgeMaven\n    maven fg.minecraftLibsMaven\n    mavenCentral()\n",
      ) +
      (srg
        ? "\ntasks.named('jar', Jar) {\n    archiveClassifier = 'unobfuscated'\n}\nrenamer.mappings.from minecraft.dependency.toSrgFile\nrenamer.classes(tasks.named('jar', Jar)) {\n    archiveClassifier = ''\n}\n"
        : "");
    files["settings.gradle"] = gradleSettings(cls, ["https://maven.minecraftforge.net/"]);
  }
  return files;
}
