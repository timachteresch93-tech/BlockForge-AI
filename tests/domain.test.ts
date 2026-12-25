import { describe, expect, test } from "bun:test";
import { zipSync } from "fflate";
import { buildMessages, CTX, isLooping, parseFiles, streamState } from "@/domain/ai-protocol";
import { autoFix, checkProject, isError } from "@/domain/check";
import { diffFiles, diffLines } from "@/domain/diff";
import { findWishes, parseIdea } from "@/domain/home-intent";
import { legalText } from "@/domain/legal";
import { analyzeLog, isCompileError } from "@/domain/log-analysis";
import { parseCommands, shopItems, ymlCommands } from "@/domain/plugin-info";
import { bytesToContent, cleanPath, contentToBytes, type Files } from "@/domain/project";
import { serverPlan } from "@/domain/server-plan";
import { checkSetting, DEFAULT_SETTINGS } from "@/domain/settings";
import type { SoftwareId } from "@/domain/software";
import { addFeature, classOf, createFiles, FEATURE_IDS, slugOf } from "@/domain/templates";
import { detectPlatform, makeZip, readZip } from "@/domain/zip";

const bytes = (text: string) => new TextEncoder().encode(text);

describe("cleanPath", () => {
  test.each(["src/Main.java", "plugin.yml", "a b/ü.txt", "x/console.txt"])("erlaubt %s", (p) =>
    expect(cleanPath(p)).toBe(p),
  );
  test.each([
    "",
    "/etc/passwd",
    "../x",
    "a/../b",
    "C:/x",
    "a//b",
    "a/",
    "a\0b",
    "a<b",
    "__proto__/x",
    "CON",
    "src/nul.txt",
    "build.gradle.",
    "a /b",
    "BUILD~1.GRA",
    "x".repeat(201),
  ])("lehnt %p ab", (p) => expect(cleanPath(p)).toBeNull());
  test("vereinheitlicht Trennzeichen", () => expect(cleanPath("./a\\b.txt")).toBe("a/b.txt"));
});

test("Endlose Wiederholung der KI erkennen, normalen Code nicht", () => {
  const sentence = "Ich habe den Fehler gefunden und behebe ihn jetzt in der Datei.\n";
  expect(isLooping(`Anfang\n${sentence.repeat(20)}Ich habe`)).toBe(true);
  expect(isLooping("a".repeat(900))).toBe(true);
  expect(isLooping(sentence.repeat(3))).toBe(false);
  const code = Array.from({ length: 200 }, (_, i) => `    items.add(new Item(${i}));\n`).join("");
  expect(isLooping(code)).toBe(false);
});

test("Binärinhalte überstehen Hin- und Rückweg", () => {
  const data = new Uint8Array([0, 1, 255, 0]);
  expect(contentToBytes(bytesToContent("a.bin", data))).toEqual(data);
  // Text, der wie ein Binärinhalt aussieht, darf nicht falsch gelesen werden
  const tricky = bytes("base64:kein base64!");
  expect(contentToBytes(bytesToContent("a.txt", tricky))).toEqual(tricky);
});

describe("ZIP", () => {
  test("Export und Import ergeben dasselbe Projekt", () => {
    const files = createFiles("Mein Test", "Folia", "1.21.4");
    const result = readZip(makeZip(files));
    expect(result).toEqual({ files, skipped: [] });
    expect(detectPlatform(result.files)).toEqual({ sw: "Folia", ver: "1.21.4" });
  });
  test("entfernt Oberordner und ignoriert Build-Ausgaben", () => {
    const { files, skipped } = readZip(
      zipSync({
        "p/src/main/java/de/build/A.java": bytes("a"),
        "p/build/x.txt": bytes("x"),
        "p/libs/a.jar": bytes("x"),
        "__MACOSX/p/._a": bytes("x"),
      }),
    );
    expect(Object.keys(files)).toEqual(["src/main/java/de/build/A.java"]);
    expect(skipped).toEqual(["p/build/x.txt", "p/libs/a.jar"]);
  });
  test("verwirft Ausbruchsversuche", () => {
    const { files, skipped } = readZip(zipSync({ "../a.txt": bytes("a"), "b.txt": bytes("b") }));
    expect(files).toEqual({ "b.txt": "b" });
    expect(skipped).toEqual(["../a.txt"]);
  });
  test("höchstens 500 Dateien", () => {
    const many = (n: number) =>
      zipSync(Object.fromEntries(Array.from({ length: n }, (_, i) => [`f${i}`, bytes("x")])));
    expect(Object.keys(readZip(many(500)).files)).toHaveLength(500);
    expect(() => readZip(many(501))).toThrow("Mehr als 500");
  });
  test("höchstens 8 MB entpackt", () => {
    const part = new Uint8Array(4.1e6);
    expect(() => readZip(zipSync({ a: part, b: part }))).toThrow("8 MB");
  });
  test("gelogene Größe entpackt nie mehr als angemeldet", () => {
    const zip = zipSync({ "a.txt": new Uint8Array(500_000).fill(65) });
    const view = new DataView(zip.buffer);
    const directory = view.getUint32(zip.length - 22 + 16, true);
    view.setUint32(directory + 24, 100, true);
    expect(readZip(zip).files["a.txt"]?.length).toBe(100);
  });
  test("kaputte Dateien", () =>
    expect(() => readZip(bytes("kein zip"))).toThrow("Keine gültige ZIP-Datei"));
  test.each([
    [
      { "gradle.properties": "minecraft_version=1.21.1", "a/fabric.mod.json": "{}" },
      "Fabric",
      "1.21.1",
    ],
    [
      { "build.gradle": "velocity-api:4.2.0", "A.java": "com.velocitypowered" },
      "Velocity",
      "4.2.0",
    ],
    [{ "build.gradle": "org.spigotmc:spigot-api:1.20.4-R0.1" }, "Spigot", "1.20.4"],
    [{ "pack.mcmeta": "{}", "data/a/function/b.mcfunction": "" }, "Vanilla", "26.3"],
  ] as [Files, SoftwareId, string][])("erkennt %o", (files, sw, ver) =>
    expect(detectPlatform(files)).toEqual({ sw, ver }),
  );
});

describe("Diff", () => {
  test("zeigt Einfügen und Entfernen", () =>
    expect(diffLines("a\nb\nc", "a\nx\nc").map((l) => l.kind)).toEqual([
      "same",
      "remove",
      "add",
      "same",
    ]));
  test("neue Datei hat keine entfernte Zeile", () => {
    const [file] = diffFiles({}, { "a.txt": "x\ny" });
    expect(file).toMatchObject({ added: 2, removed: 0 });
  });
  test("kürzt unveränderte Stellen", () => {
    const lines = Array.from({ length: 50 }, (_, i) => String(i));
    const [file] = diffFiles({ a: lines.join("\n") }, { a: lines.with(25, "neu").join("\n") });
    expect(file?.rows.filter((r) => r.kind === "gap")).toHaveLength(2);
    expect(file?.rows).toHaveLength(10);
  });
});

describe("Prüfung", () => {
  const project = (files: Files, sw: SoftwareId = "Paper") => ({
    name: "T",
    sw,
    ver: "26.3",
    files,
  });
  const base = createFiles("T", "Paper", "26.3");
  const yml = "src/main/resources/plugin.yml";
  const main = "src/main/java/de/blockforge/t/T.java";

  test("alle Bausteine sind fehlerfrei", () => {
    let files = base;
    for (const feature of FEATURE_IDS)
      files = addFeature({ name: "T", sw: "Paper", files }, { feature }).files;
    expect(checkProject(project(files))).toEqual([]);
  });
  test("behebt viele Fehler auf einmal, ohne die Eingabe zu ändern", () => {
    const calls = Array.from({ length: 9 }, (_, i) => `getCommand("c${i}");`).join("");
    const broken = {
      ...base,
      [main]: (base[main] ?? "").replace("saveDefaultConfig();", calls).trimEnd().slice(0, -1),
      [yml]: "name: T\nversion:\nmain: falsch.Pfad\ncommands: {}",
    };
    const copy = { ...broken };
    const { files, fixed } = autoFix(project(broken));
    expect(broken).toEqual(copy);
    expect(fixed).toHaveLength(12);
    expect(checkProject(project(files)).filter(isError)).toEqual([]);
    expect(ymlCommands(files)).toHaveLength(9);
  });
  test("Klammern in Texten und auskommentierte Befehle zählen nicht", () => {
    const code = (base[main] ?? "").replace(
      "saveDefaultConfig();",
      '// getCommand("x")\nString s = "{(";',
    );
    expect(checkProject(project({ ...base, [main]: code }))).toEqual([]);
  });
  test("meldet Folia-Probleme und kaputtes JSON", () => {
    const issues = checkProject(project({ ...base, "a.json": "{" }, "Folia"));
    expect(issues.map((i) => i.file)).toEqual(["a.json", yml]);
  });
  test("leeres Projekt", () => expect(checkProject(project({}))).toHaveLength(1));
});

describe("KI-Protokoll", () => {
  test("liest Dateien und entfernt Denktext und Zäune", () => {
    const answer =
      "<think>===DATEI: x===</think>Hallo\n===DATEI: a.txt===\n```java\nA\n```\n===ENDE===\n===DATEI: `b.txt`===\r\nB===ENDE===\nTschüss";
    expect(parseFiles(answer)).toEqual({
      files: { "a.txt": "A\n", "b.txt": "B\n" },
      bad: [],
      incomplete: [],
      text: "Hallo\nTschüss",
    });
  });
  test("vergessenes Ende verschluckt nicht die nächste Datei", () => {
    const result = parseFiles("===DATEI: a===\nA\n===DATEI: b===\nB\n===ENDE===");
    expect(result.files).toEqual({ b: "B\n" });
    expect(result.incomplete).toEqual(["a"]);
  });
  test("lehnt gefährliche Pfade ab", () =>
    expect(parseFiles("===DATEI: ../a===\nA\n===ENDE===")).toMatchObject({
      files: {},
      bad: ["../a"],
    }));
  test("Zwischenstand beim Streamen", () => {
    expect(streamState("Ich baue\n===DAT")).toEqual({ text: "Ich baue", writing: null });
    expect(streamState("Ich baue\n===DATEI: a.txt===\n1\n2")).toEqual({
      text: "Ich baue",
      writing: { path: "a.txt", line: 2 },
    });
    expect(streamState("<think>hm").text).toBe("");
  });
  test("hält das Budget ein und behält Regeln und Aufgabe", () => {
    const messages = buildMessages({
      project: {
        name: "T",
        sw: "Paper",
        ver: "26.3",
        files: { gross: "x".repeat(50_000), klein: "k" },
      },
      task: "Aufgabe-X",
      history: Array.from({ length: 9 }, (_, i) => ({
        id: `${i}`,
        role: "user",
        text: "y".repeat(3000),
        ts: 0,
        src: "",
        changed: [],
        atts: [],
      })),
      attachments: Array.from({ length: 20 }, (_, i) => ({
        id: `${i}`,
        name: "log",
        type: "text",
        content: "z".repeat(12_000),
      })),
      priority: ["klein"],
      profile: "sparsam",
      instructions: "",
      followUp: { answer: "ok", instruction: "prüfe" },
    });
    const size = messages.reduce((sum, m) => sum + m.content.length, 0);
    expect(size).toBeLessThan(CTX.sparsam * 2.1);
    const text = messages.map((m) => m.content).join("\n");
    expect(messages[0]?.role).toBe("system");
    expect(text).toContain("===DATEI: klein===");
    expect(text).toContain("Nicht mitgeschickt (zu groß): gross");
    expect(text).toContain("Aufgabe-X");
    expect(messages.at(-1)?.content).toBe("prüfe");
  });
});

describe("Startseite", () => {
  const idea = (text: string) => parseIdea(text, { defSw: "Paper", defVer: "26.3" });
  test.each([
    ["Homes-System für Paper 1.21.4", "Homes-System", "Paper", "1.21.4"],
    ["Plugin mit eigenem Banner", "MeinProjekt", "Paper", "26.3"],
    ["Ein Plugin für Banner 1.21", "MeinProjekt", "Banner", "1.21"],
    ["NeoForge Mod", "MeinProjekt", "NeoForge", "26.3"],
    ["Velocity 4.2.0 mit /lobby", "Lobby", "Velocity", "4.2.0"],
    ["Paper Plugin wie bei Spigot", "MeinProjekt", "Paper", "26.3"],
    ["Ein Datapack für 1.21", "MeinProjekt", "Vanilla", "1.21"],
    ["Meldung, wenn alles geladen ist", "MeinProjekt", "Paper", "26.3"],
  ])("%s", (text, name, sw, ver) =>
    expect(idea(text)).toMatchObject({ name, sw, ver, notice: null }),
  );
  test("weist auf fehlende Versionen hin", () =>
    expect(idea("Paper 26.1").notice).toBe("Paper gibt es nicht für 26.1. Ich nehme 26.3."));
});

test("plugin.yml mit anderer Einrückung, Kommentar und Apostroph", () =>
  expect(
    parseCommands(
      `commands:\n# Kommentar\n    a:\n        description: "Öffnet's"\n        permission: x.a\n    b:\nx: 1`,
    ),
  ).toEqual([
    { name: "a", desc: "Öffnet's", usage: "/a", perm: "x.a" },
    { name: "b", desc: "", usage: "/b", perm: "" },
  ]));

test("Shop-Vorschau", () => {
  const files = createFiles("T", "Paper", "26.3");
  const result = addFeature({ name: "T", sw: "Paper", files }, { feature: "shop" });
  expect(shopItems(result.files)[0]).toEqual({ name: "DIAMOND", price: 100 });
});

test("Log-Auswertung", () => {
  const log = "class file version 69.0\n at de.x.Main.a(Main.java:12)\n at Main.java:12";
  const result = analyzeLog(log, { "src/Main.java": "" });
  expect(result.items[0]?.help).toContain("Java 25");
  expect(result.refs).toEqual([{ file: "src/Main.java", line: 12 }]);
  expect(isCompileError("A.java:3: Fehler: Symbol nicht gefunden")).toBe(true);
});

test("Testserver-Plan", () => {
  expect(serverPlan({ sw: "Leaf", ver: "26.3" })).toMatchObject({ ok: true, kind: "paper" });
  expect(serverPlan({ sw: "Spigot", ver: "26.1" })).toMatchObject({ ok: false });
  expect(serverPlan({ sw: "NeoForge", ver: "26.3" })).toMatchObject({
    loader: "26.3.0.119",
    java: 25,
  });
  expect(serverPlan({ sw: "Glowstone", ver: "1.12.2" })).toMatchObject({ ok: false });
});

test("Einstellungen werden geprüft", () => {
  expect(checkSetting("maxFix", 99)).toEqual({ ok: true, value: 5 });
  expect(checkSetting("pkg", "de.new.x").ok).toBe(false);
  expect(checkSetting("url", "http://example.com").ok).toBe(false);
  expect(checkSetting("srvPort", Number.NaN).ok).toBe(false);
});

test("Rechtstexte setzen Anbieterdaten ein", () => {
  const text = legalText("impressum", { ...DEFAULT_SETTINGS.legal, name: "Max" });
  expect(text).toContain("Max");
  expect(text).toContain("[Anschrift fehlt]");
});

test("Logauswertung nennt Ursachen genau", () => {
  const help = (log: string) =>
    analyzeLog(log)
      .items.map((item) => item.help)
      .join();
  expect(analyzeLog("[INFO]: Using async chunk loading").items).toEqual([]);
  expect(analyzeLog("IllegalStateException: Asynchronous entity add!").items).toHaveLength(1);
  expect(
    help("UnsupportedClassVersionError: a/B has been compiled (class file version 69.0)"),
  ).toContain("Java 25");
  for (const log of [
    "UnknownDependencyException: Unknown dependency Vault. Please download and install Vault",
    "UnknownDependencyException: Unknown/missing dependency plugins: [Vault]. Please",
  ])
    expect(help(log)).toEndWith("Server: Vault");
  expect(help("Mod 'X' (x) 1.0 requires any version of fabric-api, which is missing!")).toEndWith(
    "fabric-api",
  );
});

test("UTF-16-Text aus der Windows PowerShell wird gelesen", () => {
  const utf16 = Uint8Array.from([0xff, 0xfe, ...new Uint8Array(new Uint16Array([72, 228]).buffer)]);
  expect(bytesToContent("log.txt", utf16)).toBe("Hä");
  expect(bytesToContent("a.bin", Uint8Array.from([0xff, 0xfe, 0, 0]))).toStartWith("base64:");
});

test("Namen: ß, Windows-Gerätenamen und Umlaute in Befehlen", () => {
  expect(classOf("Grüße Welt")).toBe("GrusseWelt");
  expect(classOf("CON")).toBe("CONProjekt");
  expect(slugOf("Aux")).toBe("auxprojekt");
  expect(findWishes("Befehl /grüße und /schließen bitte").commands).toEqual([
    "gruesse",
    "schliessen",
  ]);
});
