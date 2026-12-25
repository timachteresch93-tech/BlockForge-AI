import type { Feature } from "../feature";

export const homes: Feature = {
  label: "Homes-System",
  pattern: /\bhomes?\b|sethome|zuhause/i,
  className: "HomeManager",
  commands: {
    sethome: { description: "Speichert ein Zuhause" },
    home: { description: "Teleportiert zu einem Zuhause" },
    delhome: { description: "Löscht ein Zuhause" },
    homes: { description: "Zeigt alle Homes" },
  },
  config: "homes:\n  max-pro-spieler: 3\n",
  code: (pkg, teleport) => `package ${pkg};

import org.bukkit.Location;
import org.bukkit.command.Command;
import org.bukkit.command.CommandExecutor;
import org.bukkit.command.CommandSender;
import org.bukkit.configuration.ConfigurationSection;
import org.bukkit.configuration.file.YamlConfiguration;
import org.bukkit.entity.Player;
import org.bukkit.plugin.java.JavaPlugin;

import java.io.File;
import java.io.IOException;
import java.util.Collections;
import java.util.Locale;
import java.util.Set;

/** Speichert Homes in homes.yml und stellt /sethome, /home, /delhome und /homes bereit. */
public final class HomeManager implements CommandExecutor {
    private final JavaPlugin plugin;
    private final File file;
    private final YamlConfiguration data;

    public HomeManager(JavaPlugin plugin) {
        this.plugin = plugin;
        this.file = new File(plugin.getDataFolder(), "homes.yml");
        this.data = YamlConfiguration.loadConfiguration(file);
    }

    @Override
    public synchronized boolean onCommand(CommandSender sender, Command command, String label, String[] args) {
        if (!(sender instanceof Player)) {
            sender.sendMessage("§cNur Spieler können Homes nutzen.");
            return true;
        }
        Player player = (Player) sender;
        String name = args.length > 0 ? args[0].toLowerCase(Locale.ROOT) : "home";
        if (!name.matches("[a-z0-9_-]{1,16}")) {
            player.sendMessage("§cErlaubt sind 1 bis 16 Zeichen: a-z, 0-9, _ und -");
            return true;
        }
        String base = player.getUniqueId().toString();
        String path = base + "." + name;

        switch (command.getName().toLowerCase(Locale.ROOT)) {
            case "sethome":
                int max = plugin.getConfig().getInt("homes.max-pro-spieler", 3);
                if (!data.contains(path) && names(base).size() >= max) {
                    player.sendMessage("§cDu hast bereits " + max + " Homes.");
                    return true;
                }
                data.set(path, player.getLocation());
                if (save(player)) {
                    player.sendMessage("§aHome §f" + name + " §agespeichert.");
                }
                return true;
            case "home":
                Location target = data.getLocation(path);
                if (target == null || target.getWorld() == null) {
                    player.sendMessage("§cHome §f" + name + " §cwurde nicht gefunden.");
                    return true;
                }
                player.${teleport}(target);
                player.sendMessage("§aWillkommen bei §f" + name + "§a.");
                return true;
            case "delhome":
                if (!data.contains(path)) {
                    player.sendMessage("§cHome §f" + name + " §cwurde nicht gefunden.");
                    return true;
                }
                data.set(path, null);
                if (save(player)) {
                    player.sendMessage("§aHome §f" + name + " §agelöscht.");
                }
                return true;
            default:
                Set<String> homes = names(base);
                player.sendMessage(homes.isEmpty() ? "§7Du hast noch keine Homes." : "§aDeine Homes: §f" + String.join(", ", homes));
                return true;
        }
    }

    private Set<String> names(String base) {
        ConfigurationSection section = data.getConfigurationSection(base);
        return section == null ? Collections.<String>emptySet() : section.getKeys(false);
    }

    private boolean save(Player player) {
        try {
            data.save(file);
            return true;
        } catch (IOException e) {
            plugin.getLogger().severe("homes.yml konnte nicht gespeichert werden: " + e.getMessage());
            player.sendMessage("§cSpeichern fehlgeschlagen.");
            return false;
        }
    }
}
`,
};
