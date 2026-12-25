import type { Files } from "../../project";
import type { TemplateContext } from "../context";
import { gradleJava, gradleSettings } from "../gradle";
export function velocity({ ver, pkg, dir, cls, slug, safe, author, java }: TemplateContext): Files {
  const files: Files = {};
  files[`${dir + cls}.java`] = `package ${pkg};

import com.google.inject.Inject;
import com.velocitypowered.api.event.Subscribe;
import com.velocitypowered.api.event.proxy.ProxyInitializeEvent;
import com.velocitypowered.api.plugin.Plugin;
import com.velocitypowered.api.proxy.ProxyServer;
import org.slf4j.Logger;

@Plugin(id = "${slug}", name = "${safe}", version = "1.0.0", authors = {"${author}"})
public final class ${cls} {
    private final ProxyServer server;
    private final Logger logger;

    @Inject
    public ${cls}(ProxyServer server, Logger logger) {
        this.server = server;
        this.logger = logger;
    }

    @Subscribe
    public void onProxyInitialize(ProxyInitializeEvent event) {
        logger.info("${safe} wurde aktiviert. Registrierte Server: {}", server.getAllServers().size());
    }
}
`;
  files["build.gradle"] = gradleJava({
    pkg,
    java,
    repos: ["https://repo.papermc.io/repository/maven-public/"],
    deps: [
      `compileOnly 'com.velocitypowered:velocity-api:${ver}'`,
      `annotationProcessor 'com.velocitypowered:velocity-api:${ver}'`,
    ],
  });
  files["settings.gradle"] = gradleSettings(cls);
  return files;
}

export function bungee({ pkg, dir, res, cls, safe, author, java }: TemplateContext): Files {
  const files: Files = {};
  files[`${dir + cls}.java`] = `package ${pkg};

import net.md_5.bungee.api.plugin.Plugin;

public final class ${cls} extends Plugin {
    @Override
    public void onEnable() {
        getLogger().info("${safe} wurde aktiviert.");
    }
}
`;
  files[`${res}bungee.yml`] =
    `name: ${cls}\nversion: '1.0.0'\nmain: ${pkg}.${cls}\nauthor: "${author}"\n`;
  files["build.gradle"] = gradleJava({
    pkg,
    java,
    repos: ["https://libraries.minecraft.net/"],
    deps: ["compileOnly 'net.md-5:bungeecord-api:1.21-R0.4'"],
  });
  files["settings.gradle"] = gradleSettings(cls);
  return files;
}
