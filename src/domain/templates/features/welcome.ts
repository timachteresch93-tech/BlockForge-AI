import type { Feature } from "../feature";

export const welcome: Feature = {
  label: "Willkommensnachricht",
  pattern: /willkommen|welcome|\bjoin\b|beitritt|begrüß/i,
  className: "JoinListener",
  listener: true,
  commands: {},
  config:
    'nachrichten:\n  join: "&a+ &f%spieler%"\n  quit: "&c- &f%spieler%"\n  willkommen: "&bWillkommen auf dem Server, %spieler%!"\n',
  code: (pkg) => `package ${pkg};

import org.bukkit.ChatColor;
import org.bukkit.event.EventHandler;
import org.bukkit.event.Listener;
import org.bukkit.event.player.PlayerJoinEvent;
import org.bukkit.event.player.PlayerQuitEvent;
import org.bukkit.plugin.java.JavaPlugin;

/** Join-, Quit- und Willkommensnachrichten aus der config.yml. */
public final class JoinListener implements Listener {
    private final JavaPlugin plugin;

    public JoinListener(JavaPlugin plugin) {
        this.plugin = plugin;
    }

    @EventHandler
    public void onJoin(PlayerJoinEvent event) {
        String name = event.getPlayer().getName();
        event.setJoinMessage(text("join", name));
        event.getPlayer().sendMessage(text("willkommen", name));
    }

    @EventHandler
    public void onQuit(PlayerQuitEvent event) {
        event.setQuitMessage(text("quit", event.getPlayer().getName()));
    }

    private String text(String key, String name) {
        String raw = plugin.getConfig().getString("nachrichten." + key, "");
        return ChatColor.translateAlternateColorCodes('&', raw.replace("%spieler%", name));
    }
}
`,
};
