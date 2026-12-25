import type { Files } from "../../project";
import type { TemplateContext } from "../context";
import { gradleJava, gradleSettings } from "../gradle";
export function geyser({
  ver,
  pkg,
  dir,
  res,
  cls,
  slug,
  safe,
  author,
  java,
}: TemplateContext): Files {
  const files: Files = {};
  files[`${dir + cls}.java`] = `package ${pkg};

import org.geysermc.event.subscribe.Subscribe;
import org.geysermc.geyser.api.event.lifecycle.GeyserPostInitializeEvent;
import org.geysermc.geyser.api.extension.Extension;

public final class ${cls} implements Extension {
    @Subscribe
    public void onPostInitialize(GeyserPostInitializeEvent event) {
        logger().info("${safe} wurde aktiviert.");
    }
}
`;
  files[`${res}extension.yml`] =
    `id: ${slug}\nname: ${cls}\nmain: ${pkg}.${cls}\napi: ${ver}\nversion: 1.0.0\nauthors: ["${author}"]\n`;
  files["build.gradle"] = gradleJava({
    pkg,
    java,
    repos: ["https://repo.opencollab.dev/main/"],
    deps: [`compileOnly 'org.geysermc.geyser:api:${ver}-SNAPSHOT'`],
  });
  files["settings.gradle"] = gradleSettings(cls);
  return files;
}

export function nukkit({ sw, pkg, dir, res, cls, safe, author, java }: TemplateContext): Files {
  const files: Files = {};
  files[`${dir + cls}.java`] = `package ${pkg};

import cn.nukkit.plugin.PluginBase;

public final class ${cls} extends PluginBase {
    @Override
    public void onEnable() {
        getLogger().info("${safe} wurde aktiviert.");
    }
}
`;
  files[`${res}plugin.yml`] =
    `name: ${cls}\nversion: "1.0.0"\nmain: ${pkg}.${cls}\napi: ["1.0.0"]\nauthor: "${author}"\n`;
  files["build.gradle"] =
    `// Lege die Server-JAR von ${sw} in den Ordner "libs".\n` +
    gradleJava({ pkg, java, deps: ["compileOnly fileTree(dir: 'libs', include: ['*.jar'])"] });
  files["settings.gradle"] = gradleSettings(cls);
  return files;
}

export function pocketmine({ cls, slug, safe, author }: TemplateContext): Files {
  const files: Files = {};
  files["src/Main.php"] = `<?php

declare(strict_types=1);

namespace ${slug};

use pocketmine\\command\\Command;
use pocketmine\\command\\CommandSender;
use pocketmine\\plugin\\PluginBase;

final class Main extends PluginBase{

	protected function onEnable() : void{
		$this->getLogger()->info("${safe} wurde aktiviert.");
	}

	public function onCommand(CommandSender $sender, Command $command, string $label, array $args) : bool{
		$sender->sendMessage("§aDer Befehl /" . $command->getName() . " funktioniert.");
		return true;
	}
}
`;
  files["plugin.yml"] =
    `name: ${cls}\nversion: 1.0.0\nmain: ${slug}\\Main\nsrc-namespace-prefix: ${slug}\napi: 5.0.0\nauthor: "${author}"\ncommands:\n  ${slug}:\n    description: "Testbefehl"\n    permission: ${slug}.use\npermissions:\n  ${slug}.use:\n    default: true\n`;
  return files;
}
