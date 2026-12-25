import type { LinkProps } from "@tanstack/react-router";

export type GuideStep = {
  id: "ai" | "project" | "build" | "test" | "fix" | "publish";
  title: string;
  /** Markdown */
  text: string;
  action: { label: string } & (
    | { to: LinkProps["to"]; needsProject?: boolean }
    /** Ordner mit den fertigen Dateien */
    | { folder: true }
  );
};

export const guideSteps = (serverAddress: string): GuideStep[] => [
  {
    id: "ai",
    title: "KI auswählen und herunterladen",
    text: `Öffne „KI einrichten“ und klicke auf **Herunterladen und loslegen**. Empfohlen ist die KI, die am besten zu deiner Grafikkarte passt.

Je nach Internet dauert das einige Minuten bis über eine Stunde. Danach schaltet sie sich von selbst ein, auch bei jedem neuen Start.

**Oder mit Claude:** Das ist viel stärker und braucht keine gute Grafikkarte, kostet aber Geld. Du brauchst einen API-Schlüssel oder das Programm Claude Code. Beides richtest du auf derselben Seite ein.`,
    action: { label: "KI einrichten", to: "/setup" },
  },
  {
    id: "project",
    title: "Projekt starten",
    text: `Schreibe auf der Startseite einfach, was du haben willst, zum Beispiel: *„Ein Plugin für Paper 26.3, das Spielern jeden Tag eine Belohnung gibt.“* Oder klicke auf „Neues Projekt“ und wähle Software und Version selbst.

**Welche Software?** Für Plugins nimm Paper. Für Mods nimm Fabric oder NeoForge. Die Version muss zu deinem Minecraft passen.`,
    action: { label: "Neues Projekt", to: "/new" },
  },
  {
    id: "build",
    title: "Mit der KI bauen",
    text: `Beschreibe im Chat einen Wunsch nach dem anderen. Kleine Schritte klappen besser als eine lange Liste. Bilder, Logs und Dateien kannst du anhängen oder mit Strg+V einfügen.

Die KI prüft ihren Code selbst. Gefällt dir etwas nicht, stellst du unter „Verlauf“ einen alten Stand wieder her.`,
    action: { label: "Zum Arbeitsbereich", to: "/workspace", needsProject: true },
  },
  {
    id: "test",
    title: "Auf dem Testserver ausprobieren",
    text: `Öffne „Testserver“ und starte ihn. BlockForge baut dein Projekt, lädt einen echten Minecraft-Server und startet ihn damit. Beim ersten Mal dauert das einige Minuten, danach geht es schneller.

Sobald der Server läuft, starte Minecraft in derselben Version, klicke auf **Mehrspieler** und **Direkte Verbindung** und gib \`${serverAddress}\` ein. Der Server ist nur auf deinem PC erreichbar.`,
    action: { label: "Zum Testserver", to: "/server", needsProject: true },
  },
  {
    id: "fix",
    title: "Fehler beheben",
    text: `Meldet der Testserver einen Fehler, schickst du ihn mit **Mit KI beheben** direkt an die KI. Danach baust du neu und startest den Server noch einmal.

Fehler von einem anderen Server kannst du unter „Fehlerbehebung“ einfügen.`,
    action: { label: "Zur Fehlerbehebung", to: "/debug", needsProject: true },
  },
  {
    id: "publish",
    title: "Auf deinen eigenen Server bringen",
    text: `Fertige Dateien liegen in **Dokumente › BlockForge AI**. Kopiere die JAR auf deinem Server in den Ordner **plugins**, bei Mods in den Ordner **mods**. Starte den Server danach neu.

Mache vorher eine Sicherung deines Servers.`,
    action: { label: "Ordner öffnen", folder: true },
  },
];

export const FAQ: { question: string; answer: string }[] = [
  {
    question: "Windows zeigt „Der Computer wurde durch Windows geschützt“",
    answer:
      "Das passiert bei neuen Programmen ohne gekaufte Signatur. Hast du **BlockForge-AI-Setup.exe** von der richtigen Stelle, klicke auf „Weitere Informationen“ und dann auf „Trotzdem ausführen“.",
  },
  {
    question: "Was muss ich installieren?",
    answer:
      "Nur BlockForge AI selbst, mit **BlockForge-AI-Setup.exe**. KI, Java und Server lädt die App selbst, wenn du sie brauchst.",
  },
  {
    question: "Wie bekomme ich Updates?",
    answer:
      "Die App sucht selbst nach neuen Versionen. Gibt es eine, erscheint links in der Seitenleiste ein Hinweis. Ein Klick installiert das Update und startet die App neu. Deine Projekte bleiben erhalten.",
  },
  {
    question: "Wie übernehme ich Projekte aus der alten App?",
    answer:
      "Exportiere in der alten App eine Sicherung. Öffne dann hier **Einstellungen › Datenschutz › Sicherung einspielen** und wähle die Datei aus. Mach das am besten gleich am Anfang, denn die Sicherung ersetzt alle aktuellen Daten.",
  },
  {
    question: "Was braucht mein PC?",
    answer:
      "Windows 10 (22H2) oder Windows 11, 16 GB Arbeitsspeicher und etwa 25 GB freien Platz. Empfohlen ist eine Grafikkarte ab AMD Radeon RX 7600 mit 8 GB. Für schwächere PCs gibt es Qwen 4B und Qwen 2B.",
  },
  {
    question: "Die KI ist langsam",
    answer:
      "Schließe Spiele und andere Programme, die die Grafikkarte nutzen. Wähle sonst unter „KI einrichten“ ein kleineres Modell oder in den Einstellungen das Profil „Sparsam“.",
  },
  {
    question: "Die KI macht Fehler",
    answer:
      "Das ist bei einer kleinen KI auf deinem PC normal. Teile Wünsche in kleinere Schritte auf und teste nach jedem Schritt. Claude macht deutlich weniger Fehler.",
  },
  {
    question: "Was darf Claude auf meinem PC?",
    answer:
      "Claude kann dein Projekt ändern und bauen, den Testserver starten und Minecraft mit Maus und Tastatur bedienen. Bei Befehlen und Dateien außerhalb des Projekts fragt BlockForge dich vorher. Unter **Einstellungen › KI** kannst du die Nachfragen abschalten. Mit **Stoppen** hältst du Claude jederzeit an.",
  },
  {
    question: "Ich komme nicht auf den Testserver",
    answer:
      "Prüfe, ob dein Minecraft genau dieselbe Version hat wie dein Projekt. Für Mods brauchst du auch im Spiel den passenden Mod-Loader.",
  },
  {
    question: "Kostet das etwas? Wo liegen meine Daten?",
    answer:
      "Die lokale KI läuft auf deinem PC und kostet nur Strom. Claude rechnet Anthropic direkt mit dir ab, dafür gehen Chat und Projekt dorthin. Gespeichert wird alles bei dir, im Ordner `%LOCALAPPDATA%\\BlockForgeAI`. Sonst braucht die App Internet nur zum Herunterladen und für Updates.",
  },
  {
    question: "Wie lösche ich alles wieder?",
    answer:
      "Die KI entfernst du unter **Einstellungen › KI**, Projekte unter **Einstellungen › Datenschutz**. Die App selbst deinstallierst du in den Windows-Einstellungen. Was dann noch übrig ist, liegt im Ordner `%LOCALAPPDATA%\\BlockForgeAI`.",
  },
];
