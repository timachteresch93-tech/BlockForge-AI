// ============================================================================
// Versionen, Server-Software und Code-Vorlagen
// Versionslisten: offizielle APIs von Mojang, PaperMC, Purpur, SpigotMC, Fabric,
// Quilt, Forge, NeoForge, Minestom, PocketMine, PowerNukkitX (Stand 25.12.2026)
// ============================================================================
const DATA_DATE = '25.12.2026';
const MC = ['26.4.1','26.4','26.3','26.2','26.1.2','26.1.1','26.1','1.21.11','1.21.10','1.21.9','1.21.8','1.21.7','1.21.6','1.21.5','1.21.4','1.21.3','1.21.2','1.21.1','1.21','1.20.6','1.20.5','1.20.4','1.20.3','1.20.2','1.20.1','1.20','1.19.4','1.19.3','1.19.2','1.19.1','1.19','1.18.2','1.18.1'];
const without = (...x) => MC.filter(v => !x.includes(v));
const cmpVer = (a, b) => { const x = a.split('.').map(Number), y = b.split('.').map(Number); for (let i = 0; i < 3; i++) { const d = (x[i] || 0) - (y[i] || 0); if (d) return d; } return 0; };
const atLeast = (v, min) => cmpVer(v, min) >= 0;

const NEOFORGE = {'1.20.2':'20.2.93','1.20.3':'20.3.8-beta','1.20.4':'20.4.253','1.20.5':'20.5.21-beta','1.20.6':'20.6.144','1.21':'21.0.167','1.21.1':'21.1.268','1.21.2':'21.2.1-beta','1.21.3':'21.3.100','1.21.4':'21.4.161','1.21.5':'21.5.101','1.21.6':'21.6.20-beta','1.21.7':'21.7.25-beta','1.21.8':'21.8.57','1.21.9':'21.9.16-beta','1.21.10':'21.10.64','1.21.11':'21.11.48','26.1':'26.1.0.19-beta','26.1.1':'26.1.1.15-beta','26.1.2':'26.1.2.130','26.2':'26.2.0.95','26.3':'26.3.0.119','26.4':'26.4.0.34-beta','26.4.1':'26.4.1.5-beta'};
const FORGE = {'1.18.1':'39.1.2','1.18.2':'40.3.12','1.19':'41.1.0','1.19.1':'42.0.9','1.19.2':'43.5.2','1.19.3':'44.1.23','1.19.4':'45.4.5','1.20':'46.0.14','1.20.1':'47.4.32','1.20.2':'48.1.0','1.20.3':'49.0.2','1.20.4':'49.2.13','1.20.6':'50.2.17','1.21':'51.0.33','1.21.1':'52.1.22','1.21.3':'53.1.16','1.21.4':'54.1.22','1.21.5':'55.1.18','1.21.6':'56.0.9','1.21.7':'57.0.3','1.21.8':'58.1.26','1.21.9':'59.0.5','1.21.10':'60.1.18','1.21.11':'61.2.6','26.1':'62.0.9','26.1.1':'63.0.2','26.1.2':'64.1.8','26.2':'65.1.10','26.3':'66.1.13','26.4':'67.0.8','26.4.1':'68.0.2'};
const MINESTOM = {'26.4.1':'2026.12.17a-26.4.1','26.4':'2026.12.14a-26.4','26.3':'2026.12.07b-26.3','26.2':'2026.12.05a-26.2'};
const PACK = /*PACK*/{}/*ENDPACK*/;

// vs = auswählbare Versionen, open = Unterstützung nicht offiziell geprüft
const SOFTWARE = {
  'Paper':       { g:'Paper & Forks', fam:'bukkit', out:'JAR', vs: without('26.1','1.21.2','1.20.3') },
  'Purpur':      { g:'Paper & Forks', fam:'bukkit', out:'JAR', vs: without('26.1','26.1.1','1.21.2','1.20.5','1.20.3') },
  'Pufferfish':  { g:'Paper & Forks', fam:'bukkit', out:'JAR', vs: MC, open:true },
  'Folia':       { g:'Paper & Forks', fam:'bukkit', out:'JAR', vs: ['26.3','26.2','26.1.2','1.21.11','1.21.8','1.21.6','1.21.5','1.21.4','1.20.6','1.20.4','1.20.2','1.20.1','1.19.4'] },
  'Leaf':        { g:'Paper & Forks', fam:'bukkit', out:'JAR', vs: MC, open:true },
  'Gale':        { g:'Paper & Forks', fam:'bukkit', out:'JAR', vs: MC, open:true },
  'Spigot':      { g:'Klassische Plugins', fam:'bukkit', out:'JAR', vs: MC },
  'CraftBukkit': { g:'Klassische Plugins', fam:'bukkit', out:'JAR', vs: MC },
  'Bukkit':      { g:'Klassische Plugins', fam:'bukkit', out:'JAR', vs: MC },
  'Glowstone':   { g:'Klassische Plugins', fam:'bukkit', out:'JAR', vs: ['1.12.2'], own:true, note:'Letztes Release 2021, unterstützt keine Version ab 1.18.' },
  'Fabric':      { g:'Mod-Loader', fam:'fabric', out:'JAR', vs: MC },
  'NeoForge':    { g:'Mod-Loader', fam:'neoforge', out:'JAR', vs: MC.filter(v => NEOFORGE[v]) },
  'Forge':       { g:'Mod-Loader', fam:'forge', out:'JAR', vs: MC.filter(v => FORGE[v]) },
  'Quilt':       { g:'Mod-Loader', fam:'fabric', out:'JAR', vs: without('26.4.1','26.4') },
  'SpongeForge': { g:'Mod-Loader', fam:'sponge', out:'JAR', vs: MC, open:true },
  'SpongeVanilla':{ g:'Mod-Loader', fam:'sponge', out:'JAR', vs: MC, open:true },
  'Arclight':    { g:'Hybride (Mods + Plugins)', fam:'bukkit', out:'JAR', vs: MC, open:true },
  'Mohist':      { g:'Hybride (Mods + Plugins)', fam:'bukkit', out:'JAR', vs: MC, open:true },
  'Magma':       { g:'Hybride (Mods + Plugins)', fam:'bukkit', out:'JAR', vs: MC, open:true },
  'CatServer':   { g:'Hybride (Mods + Plugins)', fam:'bukkit', out:'JAR', vs: ['1.18.2'], open:true, note:'Letztes Release 2023.' },
  'Cardboard':   { g:'Hybride (Mods + Plugins)', fam:'bukkit', out:'JAR', vs: MC, open:true },
  'Banner':      { g:'Hybride (Mods + Plugins)', fam:'bukkit', out:'JAR', vs: MC, open:true },
  'Velocity':    { g:'Proxys', fam:'velocity', out:'JAR', vs: ['4.4.1','4.3.1','4.2.0','4.1.1','4.0.0','3.5.1','3.4.0'], own:true },
  'BungeeCord':  { g:'Proxys', fam:'bungee', out:'JAR', vs: ['1.21'], own:true, note:'API-Stand 1.21, läuft mit aktuellen BungeeCord-Builds.' },
  'Waterfall':   { g:'Proxys', fam:'bungee', out:'JAR', vs: ['1.21','1.20','1.19','1.18'], own:true, note:'Wird nicht mehr weiterentwickelt. Velocity ist der Nachfolger.' },
  'FlameCord':   { g:'Proxys', fam:'bungee', out:'JAR', vs: ['1.21'], own:true, open:true },
  'Vanilla':     { g:'Sonstige', fam:'datapack', out:'ZIP', vs: MC, note:'Vanilla lädt keine Plugins. Du erhältst ein Datapack.' },
  'Minestom':    { g:'Sonstige', fam:'minestom', out:'JAR', vs: Object.keys(MINESTOM), note:'Minestom ist eine Bibliothek. Du erhältst einen eigenen Server als JAR.' },
  'Cuberite':    { g:'Sonstige', fam:'cuberite', out:'LUA', vs: ['1.12.2'], own:true, note:'Cuberite nutzt Lua-Plugins statt JAR-Dateien.' },
  'Geyser':      { g:'Bedrock & Crossplay', fam:'geyser', out:'JAR', vs: ['2.13.0','2.12.2','2.11.3','2.10.1','2.9.6'], own:true, note:'Du erhältst eine Geyser-Erweiterung.' },
  'PocketMine-MP':{ g:'Bedrock & Crossplay', fam:'pocketmine', out:'PHAR', vs: ['5.44.3','5.43.2','5.42.1','5.41.1','5.40.0'], own:true, note:'PocketMine nutzt PHP-Plugins.' },
  'PowerNukkitX':{ g:'Bedrock & Crossplay', fam:'nukkit', out:'JAR', vs: ['3.0.8','3.0.7','3.0.6','3.0.5','2.0.0'], own:true },
  'Nukkit':      { g:'Bedrock & Crossplay', fam:'nukkit', out:'JAR', vs: ['1.0'], own:true, open:true }
};
const GROUPS = [...new Set(Object.values(SOFTWARE).map(s => s.g))];
const OUT_LABEL = { JAR:'JAR-Datei', ZIP:'Datapack (ZIP)', PHAR:'PHAR-Datei', LUA:'Lua-Plugin' };
const BUILD_LABEL = { JAR:'JAR bauen', ZIP:'Datapack bauen', PHAR:'PHAR bauen', LUA:'Lua-Plugin bauen' };

function javaFor(sw, ver) {
  const s = SOFTWARE[sw];
  if (!s || ['datapack','pocketmine','cuberite'].includes(s.fam)) return null;
  if (sw === 'Velocity') return atLeast(ver, '4.0') ? 25 : atLeast(ver, '3.5') ? 21 : 17;
  if (s.own) return sw === 'Glowstone' ? 8 : 21;
  return atLeast(ver, '26.1') ? 25 : atLeast(ver, '1.20.5') ? 21 : 17;
}
const slugOf = n => (n.toLowerCase().normalize('NFD').replace(/[^a-z0-9]/g, '') || 'projekt').replace(/^(\d)/, 'p$1');
const classOf = n => { const c = n.normalize('NFD').replace(/[^A-Za-z0-9]/g, ''); return /^[A-Za-z]/.test(c) ? c[0].toUpperCase() + c.slice(1) : 'Projekt' + c; };

// ---------------------------------------------------------------------------
// Bausteine für Bukkit-Plugins (Paper, Spigot, Folia, Hybride ...)
// ---------------------------------------------------------------------------
const FEATURES = {
  homes: { label:'Homes-System', re:/\bhomes?\b|sethome|zuhause/i, cls:'HomeManager',
    cmds:{ sethome:'Speichert ein Zuhause', home:'Teleportiert zu einem Zuhause', delhome:'Löscht ein Zuhause', homes:'Zeigt alle Homes' },
    cfg:'homes:\n  max-pro-spieler: 3\n',
    code:(p, tp) => `package ${p};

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
                player.${tp}(target);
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
` },
  spawn: { label:'Spawn', re:/\bspawn\b/i, cls:'SpawnCommand',
    cmds:{ setspawn:['Setzt den Spawn','op'], spawn:'Teleportiert zum Spawn' }, cfg:'',
    code:(p, tp) => `package ${p};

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
        player.${tp}(spawn);
        player.sendMessage("§aDu bist jetzt am Spawn.");
        return true;
    }
}
` },
  essentials: { label:'Heal, Feed & Fly', re:/\bheal|\bfeed\b|\bfly\b|flieg|heile/i, cls:'EssentialsCommand',
    cmds:{ heal:['Heilt dich','op'], feed:['Sättigt dich','op'], fly:['Schaltet Fliegen um','op'] }, cfg:'',
    code:p => `package ${p};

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
` },
  welcome: { label:'Willkommensnachricht', re:/willkommen|welcome|\bjoin\b|beitritt|begrüß/i, cls:'JoinListener', listener:true, cmds:{},
    cfg:'nachrichten:\n  join: "&a+ &f%spieler%"\n  quit: "&c- &f%spieler%"\n  willkommen: "&bWillkommen auf dem Server, %spieler%!"\n',
    code:p => `package ${p};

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
` },
  economy: { label:'Economy', re:/econom|währung|geld|\bcoins?\b|\/pay|balance|kontostand/i, cls:'Economy',
    cmds:{ balance:'Zeigt deinen Kontostand', pay:'Überweist Geld an Spieler' }, cfg:'economy:\n  startguthaben: 100\n  waehrung: "Coins"\n',
    code:p => `package ${p};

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
` },
  shop: { label:'GUI-Shop', re:/\bshop\b|laden|händler/i, needs:['economy'], cls:'ShopMenu', listener:true, args:'this, economy',
    cmds:{ shop:'Öffnet den Shop' }, cfg:'shop:\n  titel: "Shop"\n  preise:\n    DIAMOND: 100\n    IRON_INGOT: 15\n    BREAD: 3\n    OAK_LOG: 5\n',
    code:p => `package ${p};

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
` },
  minigame: { label:'Minigame', re:/minigame|minispiel|\barena\b/i, cls:'Minigame', listener:true,
    cmds:{ minigame:'join, leave, setarena oder start' }, cfg:'minigame:\n  min-spieler: 2\n',
    code:(p, tp) => `package ${p};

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
                player.${tp}(arena);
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
` }
};

const MARK = '// BlockForge: neue Module werden hier eingefügt';
const lowerFirst = s => s[0].toLowerCase() + s.slice(1);

function cmdYaml(name, info, slug) {
  const [desc, op] = Array.isArray(info) ? info : [info];
  const usage = { pay:'/pay <Spieler> <Betrag>', minigame:'/minigame <join|leave|setarena|start>', home:'/home [Name]', sethome:'/sethome [Name]', delhome:'/delhome [Name]' }[name] || '/' + name;
  return `  ${name}:\n    description: "${desc}"\n    usage: "${usage}"\n` + (op ? `    permission: ${slug}.${name}\n` : '');
}
function simpleCommandClass(pkg, cls, cmd) {
  return `package ${pkg};

import org.bukkit.command.Command;
import org.bukkit.command.CommandExecutor;
import org.bukkit.command.CommandSender;

/** Grundgerüst für /${cmd}. */
public final class ${cls} implements CommandExecutor {
    @Override
    public boolean onCommand(CommandSender sender, Command command, String label, String[] args) {
        sender.sendMessage("§aDer Befehl /${cmd} funktioniert.");
        return true;
    }
}
`;
}

// Fügt einen Baustein hinzu, ohne bestehenden Code zu überschreiben.
function addFeature(proj, key, custom) {
  const files = proj.files, notes = [], changed = new Set();
  const mainPath = Object.keys(files).find(f => /extends JavaPlugin/.test(files[f]) && f.endsWith('.java'));
  if (!mainPath) return { changed: [], notes: ['Keine Hauptklasse mit "extends JavaPlugin" gefunden.'] };
  const pkg = (files[mainPath].match(/^package\s+([\w.]+)/m) || [])[1] || 'plugin';
  const dir = mainPath.slice(0, mainPath.lastIndexOf('/') + 1);
  const slug = slugOf(proj.name);
  const f = custom ? { cls: classOf(custom) + 'Command', cmds: { [custom]: 'Befehl /' + custom }, cfg: '', code: p => simpleCommandClass(p, classOf(custom) + 'Command', custom) } : FEATURES[key];
  for (const need of f.needs || []) {
    if (!files[dir + FEATURES[need].cls + '.java']) { const r = addFeature(proj, need); r.changed.forEach(c => changed.add(c)); notes.push(...r.notes); }
  }
  const path = dir + f.cls + '.java';
  if (files[path]) { notes.push(`${f.cls}.java ist schon vorhanden und wurde nicht überschrieben.`); return { changed: [...changed], notes }; }
  files[path] = f.code(pkg, proj.sw === 'Folia' ? 'teleportAsync' : 'teleport'); changed.add(path);

  const v = lowerFirst(f.cls), lines = [];
  lines.push(`${f.cls} ${v} = new ${f.cls}(${f.args || (/public \w+\(JavaPlugin/.test(files[path]) ? 'this' : '')});`);
  if (f.listener) lines.push(`getServer().getPluginManager().registerEvents(${v}, this);`);
  Object.keys(f.cmds).forEach(c => lines.push(`getCommand("${c}").setExecutor(${v});`));
  if (files[mainPath].includes(MARK)) {
    files[mainPath] = files[mainPath].replace(MARK, () => lines.join('\n        ') + '\n\n        ' + MARK); changed.add(mainPath);
  } else notes.push('In der Hauptklasse fehlt die BlockForge-Markierung. Ergänze in onEnable(): ' + lines.join(' '));

  const yml = Object.keys(files).find(p => /(^|\/)plugin\.yml$/.test(p));
  if (yml && Object.keys(f.cmds).length) {
    let t = files[yml]; if (!/^commands:/m.test(t)) t = t.trimEnd() + '\ncommands:\n';
    const add = Object.entries(f.cmds).filter(([c]) => !new RegExp('^  ' + c + ':', 'm').test(t)).map(([c, i]) => cmdYaml(c, i, slug)).join('');
    files[yml] = t.replace(/^commands:.*\n/m, m => m + add); changed.add(yml);
  }
  if (f.cfg) {
    const cfg = Object.keys(files).find(p => /(^|\/)config\.yml$/.test(p)) || 'src/main/resources/config.yml', root = f.cfg.split(':')[0];
    if (!new RegExp('^' + root + ':', 'm').test(files[cfg] || '')) { files[cfg] = ((files[cfg] || '').trimEnd() + '\n\n' + f.cfg).trimStart(); changed.add(cfg); }
  }
  return { changed: [...changed], notes };
}

// ---------------------------------------------------------------------------
// Grundgerüste für alle Plattformen
// ---------------------------------------------------------------------------
function gradleJava(o) {
  return `plugins {
    id 'java'${o.plugins || ''}
}

group = '${o.pkg}'
version = '1.0.0'

repositories {
    mavenCentral()
${(o.repos || []).map(r => `    maven { url = '${r}' }`).join('\n')}
}

${o.extra || ''}dependencies {
${o.deps.map(d => '    ' + d).join('\n')}
}

java {
    toolchain.languageVersion = JavaLanguageVersion.of(${o.java})
}

tasks.withType(JavaCompile).configureEach {
    options.encoding = 'UTF-8'
}
`;
}

function createFiles(name, sw, ver, opt = {}) {
  const s = SOFTWARE[sw], slug = slugOf(name), raw = classOf(name), author = (opt.author || 'Unbekannt').replace(/["\\\n]/g, '');
  const pkg = (opt.pkg || 'de.blockforge') + '.' + slug, dir = 'src/main/java/' + pkg.replace(/\./g, '/') + '/', res = 'src/main/resources/';
  // Hauptklasse darf nicht wie ein Baustein heißen, auch nicht in anderer Groß-/Kleinschreibung
  const cls = Object.values(FEATURES).some(f => f.cls.toLowerCase() === raw.toLowerCase()) ? raw + 'Plugin' : raw;
  const java = javaFor(sw, ver), F = {}, jstr = JSON.stringify, safe = name.replace(/["\\\n]/g, '');
  const mc26 = !s.own && atLeast(ver, '26.1');
  const gset = (repos = []) => `pluginManagement {\n    repositories {\n${repos.map(r => `        maven { url = '${r}' }\n`).join('')}        mavenCentral()\n        gradlePluginPortal()\n    }\n}\n\nplugins {\n    id 'org.gradle.toolchains.foojay-resolver-convention' version '1.0.0'\n}\n\nrootProject.name = '${cls}'\n`;

  if (s.fam === 'bukkit') {
    const classic = s.g !== 'Paper & Forks';
    const folia = sw === 'Folia', api = folia ? 'dev.folia:folia-api' : 'io.papermc.paper:paper-api';
    const dep = classic ? `org.spigotmc:spigot-api:${ver}-R0.1-SNAPSHOT` : mc26 ? `${api}:${ver}.build.+` : `${api}:${ver}-R0.1-SNAPSHOT`;
    F[dir + cls + '.java'] = `package ${pkg};

import org.bukkit.plugin.java.JavaPlugin;

public final class ${cls} extends JavaPlugin {
    @Override
    public void onEnable() {
        saveDefaultConfig();

        ${MARK}

        getLogger().info("${safe} wurde aktiviert.");
    }

    @Override
    public void onDisable() {
        getLogger().info("${safe} wurde deaktiviert.");
    }
}
`;
    F[res + 'plugin.yml'] = `name: ${cls}\nversion: '1.0.0'\nmain: ${pkg}.${cls}\napi-version: '${ver.split('.').slice(0, 2).join('.')}'\nauthor: "${author}"\n${folia ? 'folia-supported: true\n' : ''}`;
    F[res + 'config.yml'] = `# Konfiguration von ${safe}\n`;
    F['build.gradle'] = gradleJava({ pkg, java, repos: classic ? ['https://hub.spigotmc.org/nexus/content/repositories/snapshots/'] : ['https://repo.papermc.io/repository/maven-public/'], deps: [`compileOnly '${dep}'`] });
    F['settings.gradle'] = gset();
  } else if (s.fam === 'fabric') {
    F[dir + cls + '.java'] = `package ${pkg};

import net.fabricmc.api.ModInitializer;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;

public final class ${cls} implements ModInitializer {
    public static final String MOD_ID = "${slug}";
    public static final Logger LOGGER = LoggerFactory.getLogger(MOD_ID);

    @Override
    public void onInitialize() {
        LOGGER.info("${safe} wurde geladen.");
    }
}
`;
    F[res + 'fabric.mod.json'] = jstr({ schemaVersion: 1, id: slug, version: '1.0.0', name: safe, authors: [author], license: 'All-Rights-Reserved', environment: '*', entrypoints: { main: [`${pkg}.${cls}`] }, depends: { fabricloader: '>=0.16.0', minecraft: ver, java: '>=' + java } }, null, 2) + '\n';
    F['build.gradle'] = gradleJava({ pkg, java, plugins: `\n    id 'net.fabricmc.fabric-loom${mc26 ? '' : '-remap'}' version '1.20.2'`, repos: [], deps: [`minecraft 'com.mojang:minecraft:${ver}'`, ...(mc26 ? [] : ['mappings loom.officialMojangMappings()']), `${mc26 ? 'implementation' : 'modImplementation'} 'net.fabricmc:fabric-loader:0.20.1'`] });
    F['settings.gradle'] = gset(['https://maven.fabricmc.net/']);
  } else if (s.fam === 'neoforge' || s.fam === 'forge') {
    const neo = s.fam === 'neoforge', loader = neo ? NEOFORGE[ver] : FORGE[ver];
    F[dir + cls + '.java'] = `package ${pkg};

import com.mojang.logging.LogUtils;
import net.${neo ? 'neoforged' : 'minecraftforge'}.fml.common.Mod;
import org.slf4j.Logger;

@Mod(${cls}.MOD_ID)
public final class ${cls} {
    public static final String MOD_ID = "${slug}";
    private static final Logger LOGGER = LogUtils.getLogger();

    public ${cls}() {
        LOGGER.info("${safe} wurde geladen.");
    }
}
`;
    const dep = (id, range) => `[[dependencies.${slug}]]\nmodId = "${id}"\n${neo ? 'type = "required"' : 'mandatory = true'}\nversionRange = "${range}"\nordering = "NONE"\nside = "BOTH"\n`;
    F[res + 'META-INF/' + (neo && atLeast(ver, '1.20.5') ? 'neoforge.mods.toml' : 'mods.toml')] = `modLoader = "javafml"\nloaderVersion = "[1,)"\nlicense = "All Rights Reserved"\n\n[[mods]]\nmodId = "${slug}"\nversion = "1.0.0"\ndisplayName = "${safe}"\nauthors = "${author}"\ndescription = "${safe}"\n\n${dep(neo ? 'neoforge' : 'forge', `[${loader.split('.')[0]},)`)}\n${dep('minecraft', `[${ver}]`)}`;
    F[res + 'pack.mcmeta'] = jstr({ pack: { description: safe, pack_format: 15 } }, null, 2) + '\n';
    if (neo) {
      F['build.gradle'] = gradleJava({ pkg, java, plugins: "\n    id 'net.neoforged.moddev' version '2.0.151'", deps: [], extra: `neoForge {\n    version = '${loader}'\n    mods {\n        ${slug} {\n            sourceSet sourceSets.main\n        }\n    }\n}\n\n` });
      F['settings.gradle'] = gset(['https://maven.neoforged.net/releases']);
    } else {
      // Aufbau wie in den offiziellen Forge-Vorlagen. Bis 1.20.4 nutzt Forge zur Laufzeit SRG-Namen, daher der Renamer.
      const srg = !atLeast(ver, '1.20.5');
      F['build.gradle'] = gradleJava({ pkg, java, plugins: "\n    id 'net.minecraftforge.gradle' version '[7.0.17,8)'" + (srg ? "\n    id 'net.minecraftforge.renamer' version '1.1.8+'" : ''),
        extra: mc26 ? '' : `minecraft {\n    mappings channel: 'official', version: '${ver}'\n}\n\n`, deps: [`implementation minecraft.dependency('net.minecraftforge:forge:${ver}-${loader}')`] })
        .replace('    mavenCentral()\n', '    minecraft.mavenizer(it)\n    maven fg.forgeMaven\n    maven fg.minecraftLibsMaven\n    mavenCentral()\n')
        + (srg ? "\ntasks.named('jar', Jar) {\n    archiveClassifier = 'unobfuscated'\n}\nrenamer.mappings.from minecraft.dependency.toSrgFile\nrenamer.classes(tasks.named('jar', Jar)) {\n    archiveClassifier = ''\n}\n" : '');
      F['settings.gradle'] = gset(['https://maven.minecraftforge.net/']);
    }
  } else if (s.fam === 'velocity') {
    F[dir + cls + '.java'] = `package ${pkg};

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
    F['build.gradle'] = gradleJava({ pkg, java, repos: ['https://repo.papermc.io/repository/maven-public/'], deps: [`compileOnly 'com.velocitypowered:velocity-api:${ver}'`, `annotationProcessor 'com.velocitypowered:velocity-api:${ver}'`] });
    F['settings.gradle'] = gset();
  } else if (s.fam === 'bungee') {
    F[dir + cls + '.java'] = `package ${pkg};

import net.md_5.bungee.api.plugin.Plugin;

public final class ${cls} extends Plugin {
    @Override
    public void onEnable() {
        getLogger().info("${safe} wurde aktiviert.");
    }
}
`;
    F[res + 'bungee.yml'] = `name: ${cls}\nversion: '1.0.0'\nmain: ${pkg}.${cls}\nauthor: "${author}"\n`;
    F['build.gradle'] = gradleJava({ pkg, java, repos: ['https://libraries.minecraft.net/'], deps: ["compileOnly 'net.md-5:bungeecord-api:1.21-R0.4'"] });
    F['settings.gradle'] = gset();
  } else if (s.fam === 'sponge') {
    F[dir + cls + '.java'] = `package ${pkg};

import com.google.inject.Inject;
import org.apache.logging.log4j.Logger;
import org.spongepowered.api.Server;
import org.spongepowered.api.event.Listener;
import org.spongepowered.api.event.lifecycle.StartedEngineEvent;
import org.spongepowered.plugin.builtin.jvm.Plugin;

@Plugin("${slug}")
public final class ${cls} {
    private final Logger logger;

    @Inject
    public ${cls}(Logger logger) {
        this.logger = logger;
    }

    @Listener
    public void onServerStart(StartedEngineEvent<Server> event) {
        logger.info("${safe} wurde aktiviert.");
    }
}
`;
    F[res + 'META-INF/sponge_plugins.json'] = jstr({ loader: { name: 'java_plain', version: '1.0' }, license: 'All-Rights-Reserved', plugins: [{ id: slug, name: safe, version: '1.0.0', entrypoint: `${pkg}.${cls}`, contributors: [{ name: author }], dependencies: [{ id: 'spongeapi', version: '12.0.0', 'load-order': 'after', optional: false }] }] }, null, 2) + '\n';
    F['build.gradle'] = '// Wichtig: Trage die SpongeAPI-Version ein, die zu deiner Minecraft-Version passt.\n' + gradleJava({ pkg, java, repos: ['https://repo.spongepowered.org/repository/maven-public/'], deps: ["compileOnly 'org.spongepowered:spongeapi:12.0.0'"] });
    F['settings.gradle'] = gset();
  } else if (s.fam === 'minestom') {
    F[dir + cls + '.java'] = `package ${pkg};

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
    F['build.gradle'] = gradleJava({ pkg, java, plugins: "\n    id 'application'", extra: `application {\n    mainClass = '${pkg}.${cls}'\n}\n\n`, deps: [`implementation 'net.minestom:minestom:${MINESTOM[ver]}'`] });
    F['settings.gradle'] = gset();
  } else if (s.fam === 'geyser') {
    F[dir + cls + '.java'] = `package ${pkg};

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
    F[res + 'extension.yml'] = `id: ${slug}\nname: ${cls}\nmain: ${pkg}.${cls}\napi: ${ver}\nversion: 1.0.0\nauthors: ["${author}"]\n`;
    F['build.gradle'] = gradleJava({ pkg, java, repos: ['https://repo.opencollab.dev/main/'], deps: [`compileOnly 'org.geysermc.geyser:api:${ver}-SNAPSHOT'`] });
    F['settings.gradle'] = gset();
  } else if (s.fam === 'nukkit') {
    F[dir + cls + '.java'] = `package ${pkg};

import cn.nukkit.plugin.PluginBase;

public final class ${cls} extends PluginBase {
    @Override
    public void onEnable() {
        getLogger().info("${safe} wurde aktiviert.");
    }
}
`;
    F[res + 'plugin.yml'] = `name: ${cls}\nversion: "1.0.0"\nmain: ${pkg}.${cls}\napi: ["1.0.0"]\nauthor: "${author}"\n`;
    F['build.gradle'] = `// Lege die Server-JAR von ${sw} in den Ordner "libs".\n` + gradleJava({ pkg, java, deps: ["compileOnly fileTree(dir: 'libs', include: ['*.jar'])"] });
    F['settings.gradle'] = gset();
  } else if (s.fam === 'pocketmine') {
    F['src/Main.php'] = `<?php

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
    F['plugin.yml'] = `name: ${cls}\nversion: 1.0.0\nmain: ${slug}\\Main\nsrc-namespace-prefix: ${slug}\napi: 5.0.0\nauthor: "${author}"\ncommands:\n  ${slug}:\n    description: "Testbefehl"\n    permission: ${slug}.use\npermissions:\n  ${slug}.use:\n    default: true\n`;
  } else if (s.fam === 'cuberite') {
    F['Info.lua'] = `g_PluginInfo =\n{\n\tName = "${cls}",\n\tVersion = "1",\n\tDate = "2026-12-25",\n\tDescription = "${safe}",\n\tCommands =\n\t{\n\t\t["/${slug}"] =\n\t\t{\n\t\t\tHelpString = "Testbefehl",\n\t\t\tPermission = "${slug}.use",\n\t\t\tHandler = HandleTestCommand,\n\t\t},\n\t},\n}\n`;
    F['main.lua'] = `function HandleTestCommand(a_Split, a_Player)\n\ta_Player:SendMessageSuccess("${safe} funktioniert.")\n\treturn true\nend\n\nfunction Initialize(a_Plugin)\n\ta_Plugin:SetName("${cls}")\n\ta_Plugin:SetVersion(1)\n\tdofile(a_Plugin:GetLocalFolder() .. "/Info.lua")\n\tdofile(cPluginManager:GetPluginsPath() .. "/InfoReg.lua")\n\tRegisterPluginInfoCommands()\n\tLOG("${safe} wurde aktiviert.")\n\treturn true\nend\n`;
  } else if (s.fam === 'datapack') {
    const pf = PACK[ver], major = parseInt(pf), fn = atLeast(ver, '1.21') ? 'function' : 'functions';
    F['pack.mcmeta'] = jstr({ pack: major >= 82 ? { description: safe, min_format: pf.split('.').map(Number), max_format: pf.split('.').map(Number) } : { pack_format: major, description: safe } }, null, 2) + '\n';
    F[`data/${slug}/${fn}/load.mcfunction`] = `tellraw @a {"text":"${safe} wurde geladen.","color":"green"}\n`;
    F[`data/${slug}/${fn}/tick.mcfunction`] = `# Läuft 20-mal pro Sekunde\n`;
    F[`data/minecraft/tags/${fn}/load.json`] = jstr({ values: [slug + ':load'] }, null, 2) + '\n';
    F[`data/minecraft/tags/${fn}/tick.json`] = jstr({ values: [slug + ':tick'] }, null, 2) + '\n';
  }
  F['README.md'] = `# ${safe}\n\nPlattform: ${sw} ${ver}\n${java ? `Java: ${java}\n\n## Bauen\n\n1. JDK ${java} und Gradle installieren\n2. In diesem Ordner \`gradle build\` ausführen\n3. Die JAR liegt danach in \`build/libs\`\n` : ''}\nErstellt mit BlockForge AI. Kein offizielles Minecraft-Produkt.\n`;
  return F;
}
