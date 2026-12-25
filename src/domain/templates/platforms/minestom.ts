import type { Files } from "../../project";
import { MINESTOM } from "../../software";
import type { TemplateContext } from "../context";
import { gradleJava, gradleSettings } from "../gradle";
export function minestom({ ver, pkg, dir, cls, java }: TemplateContext): Files {
  const files: Files = {};
  files[`${dir + cls}.java`] = `package ${pkg};

import net.minestom.server.MinecraftServer;
import net.minestom.server.coordinate.Pos;
import net.minestom.server.event.player.AsyncPlayerConfigurationEvent;
import net.minestom.server.instance.InstanceContainer;
import net.minestom.server.instance.block.Block;

public final class ${cls} {
    public static void main(String[] args) {
        MinecraftServer server = MinecraftServer.init();
        InstanceContainer world = MinecraftServer.getInstanceManager().createInstanceContainer();
        world.setGenerator(unit -> unit.modifier().fillHeight(0, 40, Block.GRASS_BLOCK));

        MinecraftServer.getGlobalEventHandler().addListener(AsyncPlayerConfigurationEvent.class, event -> {
            event.setSpawningInstance(world);
            event.getPlayer().setRespawnPoint(new Pos(0, 42, 0));
        });

        server.start("127.0.0.1", 25565);
    }
}
`;
  files["build.gradle"] = gradleJava({
    pkg,
    java,
    plugins: "\n    id 'application'",
    extra: `application {\n    mainClass = '${pkg}.${cls}'\n}\n\n`,
    deps: [`implementation 'net.minestom:minestom:${MINESTOM[ver]}'`],
  });
  files["settings.gradle"] = gradleSettings(cls);
  return files;
}
