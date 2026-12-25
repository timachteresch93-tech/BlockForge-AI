import type { Files } from "../../project";
import type { TemplateContext } from "../context";
import { gradleJava, gradleSettings } from "../gradle";
export function sponge({ pkg, dir, res, cls, slug, safe, author, java }: TemplateContext): Files {
  const files: Files = {};
  files[`${dir + cls}.java`] = `package ${pkg};

import com.google.inject.Inject;
import org.apache.logging.log4j.Logger;
import org.spongepowered.api.Server;
import org.spongepowered.api.event.Listener;
import org.spongepowered.api.event.lifecycle.StartedEngineEvent;
import org.spongepowered.plugin.builtin.jvm.Plugin;

@Plugin("${slug}")
public final class ${cls} {
    private final Logger logger;

    @Inject
    public ${cls}(Logger logger) {
        this.logger = logger;
    }

    @Listener
    public void onServerStart(StartedEngineEvent<Server> event) {
        logger.info("${safe} wurde aktiviert.");
    }
}
`;
  files[`${res}META-INF/sponge_plugins.json`] = `${JSON.stringify(
    {
      loader: { name: "java_plain", version: "1.0" },
      license: "All-Rights-Reserved",
      plugins: [
        {
          id: slug,
          name: safe,
          version: "1.0.0",
          entrypoint: `${pkg}.${cls}`,
          contributors: [{ name: author }],
          dependencies: [
            { id: "spongeapi", version: "12.0.0", "load-order": "after", optional: false },
          ],
        },
      ],
    },
    null,
    2,
  )}\n`;
  files["build.gradle"] =
    "// Wichtig: Trage die SpongeAPI-Version ein, die zu deiner Minecraft-Version passt.\n" +
    gradleJava({
      pkg,
      java,
      repos: ["https://repo.spongepowered.org/repository/maven-public/"],
      deps: ["compileOnly 'org.spongepowered:spongeapi:12.0.0'"],
    });
  files["settings.gradle"] = gradleSettings(cls);
  return files;
}
