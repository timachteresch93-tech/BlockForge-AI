import type { Feature } from "../feature";

export const shop: Feature = {
  label: "GUI-Shop",
  pattern: /\bshop\b|\bladen\b|händler/i,
  needs: ["economy"],
  className: "ShopMenu",
  listener: true,
  constructorArgs: "this, economy",
  commands: { shop: { description: "Öffnet den Shop" } },
  config:
    'shop:\n  titel: "Shop"\n  preise:\n    DIAMOND: 100\n    IRON_INGOT: 15\n    BREAD: 3\n    OAK_LOG: 5\n',
  code: (pkg) => `package ${pkg};

import org.bukkit.Bukkit;
import org.bukkit.Material;
import org.bukkit.command.Command;
import org.bukkit.command.CommandExecutor;
import org.bukkit.command.CommandSender;
import org.bukkit.configuration.ConfigurationSection;
import org.bukkit.entity.Player;
import org.bukkit.event.EventHandler;
import org.bukkit.event.Listener;
import org.bukkit.event.inventory.InventoryClickEvent;
import org.bukkit.event.inventory.InventoryDragEvent;
import org.bukkit.inventory.Inventory;
import org.bukkit.inventory.InventoryHolder;
import org.bukkit.inventory.ItemStack;
import org.bukkit.inventory.meta.ItemMeta;
import org.bukkit.plugin.java.JavaPlugin;

import java.util.Collections;

/** Shop-Menü. Artikel und Preise stehen in der config.yml unter shop.preise. */
public final class ShopMenu implements CommandExecutor, Listener {
    private final JavaPlugin plugin;
    private final Economy economy;

    public ShopMenu(JavaPlugin plugin, Economy economy) {
        this.plugin = plugin;
        this.economy = economy;
    }

    private static final class Holder implements InventoryHolder {
        private Inventory inventory;

        @Override
        public Inventory getInventory() {
            return inventory;
        }
    }

    @Override
    public boolean onCommand(CommandSender sender, Command command, String label, String[] args) {
        if (!(sender instanceof Player)) {
            sender.sendMessage("§cNur für Spieler.");
            return true;
        }
        Holder holder = new Holder();
        holder.inventory = Bukkit.createInventory(holder, 27, plugin.getConfig().getString("shop.titel", "Shop"));
        ConfigurationSection prices = plugin.getConfig().getConfigurationSection("shop.preise");
        if (prices != null) {
            for (String key : prices.getKeys(false)) {
                Material material = Material.matchMaterial(key);
                if (material == null || prices.getLong(key) <= 0) {
                    plugin.getLogger().warning("Ungültiger Shop-Eintrag: " + key);
                    continue;
                }
                ItemStack item = new ItemStack(material);
                ItemMeta meta = item.getItemMeta();
                if (meta != null) {
                    meta.setLore(Collections.singletonList("§7Preis: §a" + economy.format(prices.getLong(key))));
                    item.setItemMeta(meta);
                }
                holder.inventory.addItem(item);
            }
        }
        ((Player) sender).openInventory(holder.inventory);
        return true;
    }

    @EventHandler
    public void onDrag(InventoryDragEvent event) {
        if (event.getInventory().getHolder() instanceof Holder) {
            event.setCancelled(true);
        }
    }

    @EventHandler
    public void onClick(InventoryClickEvent event) {
        if (!(event.getInventory().getHolder() instanceof Holder)) {
            return;
        }
        event.setCancelled(true);
        ItemStack clicked = event.getCurrentItem();
        if (clicked == null || event.getClickedInventory() != event.getInventory()) {
            return;
        }
        Player player = (Player) event.getWhoClicked();
        long price = plugin.getConfig().getLong("shop.preise." + clicked.getType().name());
        if (player.getInventory().firstEmpty() == -1) {
            player.sendMessage("§cDein Inventar ist voll.");
            return;
        }
        if (!economy.take(player.getUniqueId(), price)) {
            player.sendMessage("§cDu hast nicht genug Guthaben.");
            return;
        }
        player.getInventory().addItem(new ItemStack(clicked.getType()));
        player.sendMessage("§aGekauft für " + economy.format(price) + ".");
    }
}
`,
};
