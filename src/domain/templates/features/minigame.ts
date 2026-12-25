import type { Feature } from "../feature";

export const minigame: Feature = {
  label: "Minigame",
  pattern: /minigame|minispiel|\barena\b/i,
  className: "Minigame",
  listener: true,
  commands: { minigame: { description: "join, leave, setarena oder start" } },
  config: "minigame:\n  min-spieler: 2\n",
  code: (pkg, teleport) => `package ${pkg};

import org.bukkit.Bukkit;
import org.bukkit.Location;
import org.bukkit.command.Command;
import org.bukkit.command.CommandExecutor;
import org.bukkit.command.CommandSender;
import org.bukkit.entity.Player;
import org.bukkit.event.EventHandler;
import org.bukkit.event.Listener;
import org.bukkit.event.entity.PlayerDeathEvent;
import org.bukkit.event.player.PlayerQuitEvent;
import org.bukkit.plugin.java.JavaPlugin;

import java.util.LinkedHashSet;
import java.util.Locale;
import java.util.Set;
import java.util.UUID;

/** Einfaches Minigame: Wer als Letztes in der Arena lebt, gewinnt. */
public final class Minigame implements CommandExecutor, Listener {
    private final JavaPlugin plugin;
    private final Set<UUID> players = new LinkedHashSet<>();
    private boolean running;

    public Minigame(JavaPlugin plugin) {
        this.plugin = plugin;
    }

    @Override
    public synchronized boolean onCommand(CommandSender sender, Command command, String label, String[] args) {
        if (!(sender instanceof Player) || args.length == 0) {
            return false;
        }
        Player player = (Player) sender;
        switch (args[0].toLowerCase(Locale.ROOT)) {
            case "join":
                if (running) {
                    player.sendMessage("§cDie Runde läuft bereits.");
                } else if (players.add(player.getUniqueId())) {
                    broadcast("§a" + player.getName() + " ist dabei (" + players.size() + ").");
                }
                return true;
            case "leave":
                remove(player);
                return true;
            case "setarena":
                if (!player.isOp()) {
                    player.sendMessage("§cKeine Rechte.");
                    return true;
                }
                plugin.getConfig().set("minigame.arena", player.getLocation());
                plugin.saveConfig();
                player.sendMessage("§aArena gesetzt.");
                return true;
            case "start":
                start(player);
                return true;
            default:
                return false;
        }
    }

    private void start(Player starter) {
        Location arena = plugin.getConfig().getLocation("minigame.arena");
        int min = Math.max(2, plugin.getConfig().getInt("minigame.min-spieler", 2));
        if (running || arena == null || players.size() < min) {
            starter.sendMessage("§cStart nicht möglich: Arena fehlt, Runde läuft oder weniger als " + min + " Spieler.");
            return;
        }
        running = true;
        for (UUID id : players) {
            Player player = Bukkit.getPlayer(id);
            if (player != null) {
                player.${teleport}(arena);
            }
        }
        broadcast("§6Das Spiel beginnt! Der letzte Überlebende gewinnt.");
    }

    @EventHandler
    public void onDeath(PlayerDeathEvent event) {
        if (running) {
            remove(event.getEntity());
        }
    }

    @EventHandler
    public void onQuit(PlayerQuitEvent event) {
        remove(event.getPlayer());
    }

    private synchronized void remove(Player player) {
        if (!players.remove(player.getUniqueId())) {
            return;
        }
        broadcast("§e" + player.getName() + " ist ausgeschieden.");
        if (running && players.size() <= 1) {
            broadcast("§6Du hast gewonnen!");
            players.clear();
            running = false;
        }
    }

    private void broadcast(String message) {
        for (UUID id : players) {
            Player player = Bukkit.getPlayer(id);
            if (player != null) {
                player.sendMessage(message);
            }
        }
    }
}
`,
};
