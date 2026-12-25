import type { Feature } from "../feature";

export const economy: Feature = {
  label: "Economy",
  pattern: /econom|währung|geld|\bcoins?\b|\/pay|balance|kontostand/i,
  className: "Economy",
  commands: {
    balance: { description: "Zeigt deinen Kontostand" },
    pay: { description: "Überweist Geld an Spieler" },
  },
  config: 'economy:\n  startguthaben: 100\n  waehrung: "Coins"\n',
  code: (pkg) => `package ${pkg};

import org.bukkit.Bukkit;
import org.bukkit.command.Command;
import org.bukkit.command.CommandExecutor;
import org.bukkit.command.CommandSender;
import org.bukkit.configuration.file.YamlConfiguration;
import org.bukkit.entity.Player;
import org.bukkit.plugin.java.JavaPlugin;

import java.io.File;
import java.io.IOException;
import java.util.UUID;

/** Einfache Währung mit ganzen Beträgen, gespeichert in konten.yml. */
public final class Economy implements CommandExecutor {
    private final JavaPlugin plugin;
    private final File file;
    private final YamlConfiguration data;

    public Economy(JavaPlugin plugin) {
        this.plugin = plugin;
        this.file = new File(plugin.getDataFolder(), "konten.yml");
        this.data = YamlConfiguration.loadConfiguration(file);
    }

    public synchronized long get(UUID id) {
        return data.getLong(id.toString(), plugin.getConfig().getLong("economy.startguthaben", 100));
    }

    public synchronized void add(UUID id, long amount) {
        data.set(id.toString(), Math.addExact(get(id), amount));
        save();
    }

    public synchronized boolean take(UUID id, long amount) {
        if (amount <= 0 || get(id) < amount) {
            return false;
        }
        data.set(id.toString(), get(id) - amount);
        save();
        return true;
    }

    public String format(long amount) {
        return amount + " " + plugin.getConfig().getString("economy.waehrung", "Coins");
    }

    @Override
    public boolean onCommand(CommandSender sender, Command command, String label, String[] args) {
        if (!(sender instanceof Player)) {
            sender.sendMessage("§cNur für Spieler.");
            return true;
        }
        Player player = (Player) sender;
        if (command.getName().equalsIgnoreCase("balance")) {
            player.sendMessage("§aKontostand: §f" + format(get(player.getUniqueId())));
            return true;
        }
        if (args.length != 2) {
            return false;
        }
        Player target = Bukkit.getPlayerExact(args[0]);
        if (target == null || target.equals(player)) {
            player.sendMessage("§cSpieler nicht gefunden oder ungültig.");
            return true;
        }
        long amount;
        try {
            amount = Long.parseLong(args[1]);
        } catch (NumberFormatException e) {
            player.sendMessage("§cBitte gib eine ganze Zahl an.");
            return true;
        }
        if (!take(player.getUniqueId(), amount)) {
            player.sendMessage("§cUngültiger Betrag oder zu wenig Guthaben.");
            return true;
        }
        add(target.getUniqueId(), amount);
        player.sendMessage("§aDu hast " + format(amount) + " an " + target.getName() + " gesendet.");
        target.sendMessage("§a" + player.getName() + " hat dir " + format(amount) + " gesendet.");
        return true;
    }

    private void save() {
        try {
            data.save(file);
        } catch (IOException e) {
            plugin.getLogger().severe("konten.yml konnte nicht gespeichert werden: " + e.getMessage());
        }
    }
}
`,
};
