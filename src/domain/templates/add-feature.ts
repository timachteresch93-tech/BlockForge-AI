import { insertCommands, parseCommands } from "../plugin-info";
import type { Files } from "../project";
import type { SoftwareId } from "../software";
import { FEATURE_MARK, type Feature, type FeatureCommand } from "./feature";
import { FEATURES, type FeatureId } from "./features";
import { classOf, slugOf } from "./names";

type Target = { name: string; sw: SoftwareId; files: Files };
export type FeatureResult = { files: Files; changed: string[]; notes: string[] };

const USAGE: Partial<Record<string, string>> = {
  pay: "/pay <Spieler> <Betrag>",
  minigame: "/minigame <join|leave|setarena|start>",
  home: "/home [Name]",
  sethome: "/sethome [Name]",
  delhome: "/delhome [Name]",
};

function commandYaml(name: string, { description, op }: FeatureCommand, slug: string): string {
  const permission = op ? `    permission: ${slug}.${name}\n` : "";
  return `  ${name}:\n    description: "${description}"\n    usage: "${USAGE[name] ?? `/${name}`}"\n${permission}`;
}

/** Grundgerüst für einen frei benannten Befehl. */
function customCommand(command: string): Feature {
  const className = `${classOf(command)}Command`;
  return {
    label: `/${command}`,
    pattern: /$^/,
    className,
    commands: { [command]: { description: `Befehl /${command}` } },
    config: "",
    code: (pkg) => `package ${pkg};

import org.bukkit.command.Command;
import org.bukkit.command.CommandExecutor;
import org.bukkit.command.CommandSender;

/** Grundgerüst für /${command}. */
public final class ${className} implements CommandExecutor {
    @Override
    public boolean onCommand(CommandSender sender, Command command, String label, String[] args) {
        sender.sendMessage("§aDer Befehl /${command} funktioniert.");
        return true;
    }
}
`,
  };
}

function registration(feature: Feature, code: string): string[] {
  const { className, commands, listener, constructorArgs } = feature;
  const variable = className.charAt(0).toLowerCase() + className.slice(1);
  const args = constructorArgs ?? (/public \w+\(JavaPlugin/.test(code) ? "this" : "");
  return [
    `${className} ${variable} = new ${className}(${args});`,
    ...(listener ? [`getServer().getPluginManager().registerEvents(${variable}, this);`] : []),
    ...Object.keys(commands).map((c) => `getCommand("${c}").setExecutor(${variable});`),
  ];
}

/** Fügt einen Baustein oder ein Befehlsgerüst hinzu, ohne bestehenden Code zu überschreiben. */
export function addFeature(
  target: Target,
  wanted: { feature: FeatureId } | { command: string },
): FeatureResult {
  const feature = "feature" in wanted ? FEATURES[wanted.feature] : customCommand(wanted.command);
  let files = { ...target.files };
  const changed = new Set<string>();
  const notes: string[] = [];
  const result = () => ({ files, changed: [...changed], notes });

  const main = Object.keys(files).find(
    (f) => f.endsWith(".java") && /extends JavaPlugin/.test(files[f] ?? ""),
  );
  if (!main) {
    notes.push('Keine Hauptklasse mit "extends JavaPlugin" gefunden.');
    return result();
  }
  const pkg = files[main]?.match(/^package\s+([\w.]+)/m)?.[1] ?? "plugin";
  const dir = main.slice(0, main.lastIndexOf("/") + 1);

  for (const need of feature.needs ?? []) {
    if (files[`${dir}${FEATURES[need].className}.java`] !== undefined) continue;
    const added = addFeature({ ...target, files }, { feature: need });
    files = added.files;
    notes.push(...added.notes);
    for (const path of added.changed) changed.add(path);
  }

  const path = `${dir}${feature.className}.java`;
  if (files[path] !== undefined) {
    notes.push(`${feature.className}.java ist schon vorhanden und wurde nicht überschrieben.`);
    return result();
  }
  const code = feature.code(pkg, target.sw === "Folia" ? "teleportAsync" : "teleport");
  files[path] = code;
  changed.add(path);

  const lines = registration(feature, code);
  if (files[main]?.includes(FEATURE_MARK)) {
    const insert = `${lines.join("\n        ")}\n\n        ${FEATURE_MARK}`;
    files[main] = files[main].replace(FEATURE_MARK, () => insert);
    changed.add(main);
  } else {
    notes.push(
      `In der Hauptklasse fehlt die BlockForge-Markierung. Ergänze in onEnable(): ${lines.join(" ")}`,
    );
  }

  addCommands(files, feature, slugOf(target.name), changed);
  addConfig(files, feature.config, changed);
  return result();
}

function addCommands(files: Files, { commands }: Feature, slug: string, changed: Set<string>) {
  const path = Object.keys(files).find((p) => /(^|\/)plugin\.yml$/.test(p));
  const yml = path && files[path];
  if (!path || yml === undefined) return;
  const known = parseCommands(yml).map((c) => c.name);
  const missing = Object.entries(commands).filter(([name]) => !known.includes(name));
  if (!missing.length) return;
  files[path] = insertCommands(
    yml,
    missing.map(([name, command]) => commandYaml(name, command, slug)).join(""),
  );
  changed.add(path);
}

function addConfig(files: Files, config: string, changed: Set<string>) {
  if (!config) return;
  const path =
    Object.keys(files).find((p) => /(^|\/)config\.yml$/.test(p)) ?? "src/main/resources/config.yml";
  const current = files[path] ?? "";
  const root = config.split(":")[0];
  if (new RegExp(`^${root}:`, "m").test(current)) return;
  files[path] = `${current.trimEnd()}\n\n${config}`.trimStart();
  changed.add(path);
}
