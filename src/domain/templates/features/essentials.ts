import type { Feature } from "../feature";

export const essentials: Feature = {
  label: "Heal, Feed & Fly",
  pattern: /\bheal|\bfeed\b|\bfly\b|flieg|heile/i,
  className: "EssentialsCommand",
  commands: {
    heal: { description: "Heilt dich", op: true },
    feed: { description: "Sättigt dich", op: true },
    fly: { description: "Schaltet Fliegen um", op: true },
  },
  config: "",
  code: (pkg) => `package ${pkg};

import org.bukkit.command.Command;
import org.bukkit.command.CommandExecutor;
import org.bukkit.command.CommandSender;
import org.bukkit.entity.Player;

import java.util.Locale;

/** /heal, /feed und /fly. */
public final class EssentialsCommand implements CommandExecutor {
    @Override
    public boolean onCommand(CommandSender sender, Command command, String label, String[] args) {
        if (!(sender instanceof Player)) {
            sender.sendMessage("§cNur für Spieler.");
            return true;
        }
        Player player = (Player) sender;
        switch (command.getName().toLowerCase(Locale.ROOT)) {
            case "heal":
                player.setHealth(player.getMaxHealth());
                player.setFoodLevel(20);
                player.setFireTicks(0);
                player.sendMessage("§aDu wurdest geheilt.");
                return true;
            case "feed":
                player.setFoodLevel(20);
                player.setSaturation(10f);
                player.sendMessage("§aDu bist satt.");
                return true;
            default:
                boolean fly = !player.getAllowFlight();
                player.setAllowFlight(fly);
                player.sendMessage(fly ? "§aFliegen aktiviert." : "§eFliegen deaktiviert.");
                return true;
        }
    }
}
`,
};
