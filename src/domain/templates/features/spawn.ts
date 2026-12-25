import type { Feature } from "../feature";

export const spawn: Feature = {
  label: "Spawn",
  pattern: /\bspawn\b/i,
  className: "SpawnCommand",
  commands: {
    setspawn: { description: "Setzt den Spawn", op: true },
    spawn: { description: "Teleportiert zum Spawn" },
  },
  config: "",
  code: (pkg, teleport) => `package ${pkg};

import org.bukkit.Location;
import org.bukkit.command.Command;
import org.bukkit.command.CommandExecutor;
import org.bukkit.command.CommandSender;
import org.bukkit.entity.Player;
import org.bukkit.plugin.java.JavaPlugin;

/** /setspawn speichert den Spawn in der config.yml, /spawn teleportiert dorthin. */
public final class SpawnCommand implements CommandExecutor {
    private final JavaPlugin plugin;

    public SpawnCommand(JavaPlugin plugin) {
        this.plugin = plugin;
    }

    @Override
    public synchronized boolean onCommand(CommandSender sender, Command command, String label, String[] args) {
        if (!(sender instanceof Player)) {
            sender.sendMessage("§cNur für Spieler.");
            return true;
        }
        Player player = (Player) sender;
        if (command.getName().equalsIgnoreCase("setspawn")) {
            plugin.getConfig().set("spawn", player.getLocation());
            plugin.saveConfig();
            player.sendMessage("§aSpawn gesetzt.");
            return true;
        }
        Location spawn = plugin.getConfig().getLocation("spawn");
        if (spawn == null || spawn.getWorld() == null) {
            player.sendMessage("§cEs wurde noch kein Spawn gesetzt.");
            return true;
        }
        player.${teleport}(spawn);
        player.sendMessage("§aDu bist jetzt am Spawn.");
        return true;
    }
}
`,
};
