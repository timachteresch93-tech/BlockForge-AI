# Konzept: BlockForge AI mit Claude statt lokaler KI

Stand: 25. Dezember 2026. Das ist ein Konzept, es ist noch nichts davon umgesetzt. Preise und Bedingungen wurden an diesem Tag auf den offiziellen Seiten nachgelesen. Der rechtliche Teil ist eine Einschätzung und keine Rechtsberatung.

> **Nachtrag vom 25. Dezember 2026:** Claude ist inzwischen eingebaut, aber anders als unten vorgeschlagen. Auf Wunsch des Entwicklers bekommt Claude Werkzeuge: Es kann bauen, den Testserver und Minecraft bedienen, Befehle ausführen und Dateien auf dem PC ändern. Punkt 3 der Empfehlung und Abschnitt 2.5 gelten deshalb nicht mehr. Statt eigener Aufrufe in Rust arbeitet das AI SDK in der Oberfläche, Rust ergänzt nur den Schlüssel und führt die Werkzeuge aus. Vor Befehlen und Zugriffen außerhalb des Projekts fragt die App, solange der Nutzer das nicht abschaltet. Der rechtliche Teil und die offenen Fragen an Anthropic gelten weiter und sollten vor einem Release geklärt sein.

## 1. Empfehlung

**Ja, BlockForge AI kann ganz ohne die lokale KI arbeiten.** Empfohlen wird:

1. **Zuerst Claude mit eigenem API-Schlüssel.** Der Nutzer holt sich einen Schlüssel bei Anthropic und trägt ihn einmal ein. BlockForge ruft Claude direkt aus dem Rust-Teil auf. Dafür muss nichts Weiteres installiert werden, und die Bedingungen nennen diesen Weg ausdrücklich für Entwickler.
2. **Danach, als Zusatz, das installierte Claude Code.** Wer es schon auf dem PC hat, kann es mitbenutzen. BlockForge startet dafür das unveränderte Programm des Nutzers. Vor der Auslieferung sollte Anthropic schriftlich bestätigen, dass BlockForge dabei ein Claude-Abo nutzen darf (siehe 2.3).
3. **Claude liefert nur Text.** Es bekommt keine Werkzeuge und keinen Zugriff auf die Festplatte. Dateien ändert weiterhin nur BlockForge, mit den Prüfungen, die es heute schon gibt.
4. **Die lokale KI bleibt vorerst wählbar**, ist aber nicht mehr nötig. Sie ist kostenlos, hält den Code auf dem PC und ist der einzige KI-Weg für Nutzer unter 18.
5. **Standardmodell: Claude Sonnet 5.6.** Eine kleine Aufgabe kostet damit geschätzt rund 14 US-Cent.

Nicht empfohlen wird das Agent SDK als mitgeliefertes Zusatzprogramm. Es würde die App um rund 330 MB vergrößern und kann viel mehr, als BlockForge braucht.

## 2. Begründung

### 2.1 Was es heute gibt

| Teil | Datei | Mit Claude |
| --- | --- | --- |
| Anweisungen, Antwortformat `===DATEI: …===`, Pfadprüfung | [`src/domain/ai-protocol.ts`](../src/domain/ai-protocol.ts) | bleibt |
| Schreiben, Selbstprüfung, Korrektur, Schnappschüsse | [`src/stores/flows/ai-edit.ts`](../src/stores/flows/ai-edit.ts) | bleibt |
| Compilerfehler an die KI, Nachfrage bei Build-Skripten | [`src/stores/flows/build.ts`](../src/stores/flows/build.ts) | bleibt |
| Eine Funktion, durch die alle KI-Texte laufen: `streamChat` | [`src/stores/ai.ts`](../src/stores/ai.ts) | bleibt, kennt künftig drei Quellen |
| Befehl `ai_chat` | [`src-tauri/src/commands.rs`](../src-tauri/src/commands.rs) | bleibt, verzweigt je Quelle |
| Ollama ansprechen | [`src-tauri/src/ollama.rs`](../src-tauri/src/ollama.rs) (614 Zeilen) | nur für die lokale KI |
| Ollama laden und starten | [`src-tauri/src/engine.rs`](../src-tauri/src/engine.rs) (446 Zeilen) | nur für die lokale KI |
| Modell-Download, Grafikkarten-Hinweise | [`src/features/setup`](../src/features/setup), Teile von [`src/features/settings`](../src/features/settings) | nur für die lokale KI |

**Die kleinste sinnvolle Trennlinie ist schon da:** `streamChat` in der Oberfläche und `ai_chat` in Rust. Alles darüber weiß nicht, woher der Text kommt. Nötig sind deshalb nur:

- `AiTarget` bekommt zwei weitere Arten: `claude-api` und `claude-cli`.
- `ai_chat` ruft je nach Art eines von drei Rust-Modulen auf: `ollama.rs`, neu `claude_api.rs`, neu `claude_cli.rs`.
- Die Antwort enthält zusätzlich Verbrauch und Fehlerart. Heute kennt [`error.rs`](../src-tauri/src/error.rs) nur „abgebrochen“ und einen Text.
- Die Prüfung „Ist die KI bereit?“ in `src/stores/ai.ts` unterscheidet nach Quelle.
- Das Claude-Modell bekommt ein eigenes Einstellungsfeld. So bleibt die lokale Modellwahl beim Wechsel erhalten.

Ein allgemeines Plug-in-System für beliebige KI-Anbieter ist nicht nötig (YAGNI).

Zwei Dinge sind bei Claude anders: `temperature` darf nicht mitgeschickt werden, sonst lehnt die Schnittstelle die Anfrage ab. Und die Textmenge je Anfrage hängt heute am Leistungsprofil des PCs (8.000 bis 32.000 Tokens). Für Claude gibt es dafür einen eigenen festen Wert. Vorschlag: höchstens 60.000 Tokens, das hält die Kosten im Rahmen.

### 2.2 Technischer Weg

| Weg | Größe | Pflege | Sicherheit | Urteil |
| --- | --- | --- | --- | --- |
| **Direkt aus Rust** mit dem offiziellen [Rust-SDK](https://platform.claude.com/docs/en/cli-sdks-libraries/sdks/rust) | klein, kein zweites Programm | SDK ist noch Beta (0.5.0), Änderungen sind möglich | Schlüssel bleibt im Rust-Teil, Claude hat keine Werkzeuge | **Weg 1** |
| **Installiertes Claude Code** mit [`claude -p` und stream-json](https://code.claude.com/docs/en/headless) | nichts mitzuliefern | Schalter und Ausgabe können sich mit jeder Version ändern | gut, wenn alle Werkzeuge abgeschaltet sind | **Weg 2**, Zusatz |
| **Agent SDK als Sidecar** | Windows-Paket entpackt [328,5 MB](https://registry.npmjs.org/@anthropic-ai/claude-agent-sdk-win32-x64/latest), dazu eine JavaScript-Laufzeit | zusätzliches Programm bauen, signieren, aktualisieren | größte Angriffsfläche | nein |

**Zu Weg 1:** Der Aufruf muss in Rust laufen, denn die Sicherheitsregeln in [`tauri.conf.json`](../src-tauri/tauri.conf.json) verbieten der Oberfläche den Zugang zum Internet. Das ist gut so und bleibt. Das SDK bringt Streaming, Wiederholungen, Fehlerarten und einen Test-Ersatz mit. Es wird auf eine feste Version gesetzt. Macht es im ersten Versuch Probleme, ist der Ersatzplan ein kleiner eigener Aufruf mit dem schon vorhandenen `reqwest`. Der bestehende Ollama-Client bleibt auf diesen PC beschränkt; Claude bekommt einen eigenen.

**Zu Weg 2:** Anthropic beschreibt den Start als Unterprozess selbst als Weg für [andere Programmiersprachen](https://code.claude.com/docs/en/agent-sdk/overview). Vorgesehener Aufruf:

```text
claude -p --input-format stream-json --output-format stream-json --verbose
  --include-partial-messages --tools "" --restricted --strict-mcp-config
  --permission-prompts none --no-session-persistence
  --system-prompt-file <Datei> --model <Modell> --effort medium
```

- Die Aufgabe geht über die Standardeingabe hinein, nie über die Befehlszeile. Dort könnten andere Programme sie mitlesen.
- Gestartet wird in einem leeren Ordner, nicht im Projekt. So kann eine fremde Projektdatei Claude Code nicht umkonfigurieren.
- Vorgeschlagene Mindestversion: 2.1.259, weil es `--permission-prompts` erst seitdem gibt.
- Die Schalter stehen in der [Referenz](https://code.claude.com/docs/en/cli-reference) und in der Hilfe von Version 2.1.358. **Ihr Zusammenspiel ist noch nicht getestet**, weil dafür eine echte Anfrage nötig wäre.
- `--bare` passt nicht: Es nutzt nur API-Schlüssel und keine Abo-Anmeldung. Laut Doku soll es für `-p` später Standard werden. Das muss man im Auge behalten.

**Was t3code vormacht** (MIT-Lizenz, geprüft an Commit `989f969`):

| Aufgabe | Lösung in t3code | Für BlockForge |
| --- | --- | --- |
| Finden | [`ClaudeExecutable.ts`](https://github.com/pingdotgg/t3code/blob/989f9698e28dd2571b8bb0fe396d816ff1fa0bb3/apps/server/src/provider/Drivers/ClaudeExecutable.ts) löst Starter wie `claude.cmd` zur echten `claude.exe` auf; [`shell.ts`](https://github.com/pingdotgg/t3code/blob/989f9698e28dd2571b8bb0fe396d816ff1fa0bb3/packages/shared/src/shell.ts) kennt die üblichen Ordner | übernehmen, beginnend mit PATH, `%USERPROFILE%\.local\bin`, WinGet und npm |
| Prüfen | [`ClaudeProvider.ts`](https://github.com/pingdotgg/t3code/blob/989f9698e28dd2571b8bb0fe396d816ff1fa0bb3/apps/server/src/provider/ClaudeProvider.ts): `--version` mit Zeitlimit; eigene Zustände für fehlt, defekt, antwortet nicht, nicht angemeldet | übernehmen |
| Anmelden | [`ClaudeAuth.ts`](https://github.com/pingdotgg/t3code/blob/989f9698e28dd2571b8bb0fe396d816ff1fa0bb3/apps/server/src/provider/ClaudeAuth.ts): startet das unveränderte `claude auth login`, fragt `claude auth status --json` ab und liest nie Zugangsdaten | übernehmen |
| Steuern | [`ClaudeAdapter.ts`](https://github.com/pingdotgg/t3code/blob/989f9698e28dd2571b8bb0fe396d816ff1fa0bb3/apps/server/src/orchestration-v2/Adapters/ClaudeAdapter.ts): Agent SDK mit Werkzeugen und Rechteabfragen, fast 20.000 Zeilen | nicht übernehmen |

BlockForge kann Kindprozesse schon versteckt starten und mit der App beenden ([`process.rs`](../src-tauri/src/process.rs)). Für Claude Code fehlen dort eine offene Standardeingabe und das Lesen langer Zeilen. Der Zeilenleser aus `ollama.rs` ist dafür wiederverwendbar.

### 2.3 Lizenz und Nutzungsbedingungen

**API-Schlüssel: der klare Weg.** Anthropic schreibt, dass Entwickler von Produkten API-Schlüssel nutzen sollen ([Quelle](https://code.claude.com/docs/en/legal-and-compliance)). Jeder Nutzer nimmt seinen eigenen Schlüssel und zahlt selbst bei Anthropic. BlockForge verkauft und vermittelt nichts.

**Abo-Anmeldung: noch nicht eindeutig.** Auf derselben Seite stehen zwei Aussagen, die für BlockForge in verschiedene Richtungen zeigen:

- Fremde Entwickler dürfen keine Claude.ai-Anmeldung in ihrer App anbieten und keine Anfragen im Namen ihrer Nutzer über Free-, Pro-, Max- oder Ultra-Zugänge leiten.
- Nutzer dürfen sich trotzdem im unveränderten Claude Code mit dem eigenen Abo anmelden.

Dazu sagt die [Hilfeseite zum Abo](https://support.claude.com/en/articles/15036540-use-the-claude-agent-sdk-with-your-claude-plan), dass `claude -p` und Apps von Drittanbietern derzeit auf die Abo-Limits angerechnet werden. Eine angekündigte Änderung daran ist nur pausiert. t3code hält sein Vorgehen für erlaubt ([FAQ](https://github.com/pingdotgg/t3code/blob/989f9698e28dd2571b8bb0fe396d816ff1fa0bb3/docs/user/faq.md)). Das ist aber die Meinung von t3code und keine Zusage von Anthropic.

**Schluss daraus:** Technisch geht es, und einiges spricht dafür. Vor der Auslieferung sollte trotzdem eine schriftliche Antwort von Anthropic vorliegen. Für alle Fälle gilt:

- BlockForge baut keinen eigenen Anmeldedialog und fasst `%USERPROFILE%\.claude\.credentials.json` nie an.
- Claude Code wird weder mitgeliefert noch verändert.
- „Claude Code“ steht nur beschreibend im Text, nicht als Name einer Funktion. Das Logo wird nicht verwendet.

**Zwei weitere Punkte:**

- **Alter:** Claude-Konten sind erst [ab 18](https://www.anthropic.com/legal/consumer-terms) erlaubt. Für Produkte, die Minderjährige nutzen, verlangt Anthropic [zusätzliche Schutzmaßnahmen](https://support.claude.com/en/articles/9307344-responsible-use-of-anthropic-s-models-guidelines-for-organizations-serving-minors), etwa Altersprüfung und Inhaltsfilter. Viele Minecraft-Spieler sind jünger. Claude wird deshalb nur für Erwachsene angeboten.
- **Privatleute:** Die [Bedingungen für die API](https://www.anthropic.com/legal/commercial-terms) sagen, die Dienste seien „not for consumer use“, also nicht für Verbraucher. Ob Hobby-Bastler mit eigenem Schlüssel darunter fallen, geht daraus nicht klar hervor. Das gehört in dieselbe Anfrage an Anthropic.

### 2.4 Sichere Ablage des Schlüssels

Der Schlüssel kommt in die **Windows-Anmeldeinformationsverwaltung**. Das geht über das vorhandene Paket `windows-sys`, es muss nur eine weitere Funktion davon eingeschaltet werden.

- Es gibt nur drei Befehle: speichern, „ist einer da?“ und löschen. Kein Befehl gibt den Schlüssel an die Oberfläche zurück.
- Er kommt nie in die Einstellungen. Die landen nämlich in `state.json` **und** in der Sicherungsdatei ([`db.ts`](../src/domain/db.ts)).
- Er steht nie in Logs, Fehlermeldungen, Befehlszeilen oder in der Umgebung von Gradle, Testserver oder Claude Code.
- „Alles löschen“ entfernt ihn mit. Der Befehl `wipe` muss dafür erweitert werden.
- Das Eingabefeld ist verdeckt und wird nach dem Speichern geleert.

Ehrliche Grenze: Programme, die unter demselben Windows-Konto laufen, können den Schlüssel auslesen. Das gilt auch für einen bösartigen Mod-Build. Deshalb bleibt die Nachfrage vor fremden Build-Skripten wichtig, und in der Anleitung steht der Rat, bei Anthropic ein Monatslimit zu setzen.

### 2.5 Rechte und Grenzen

KI-Antworten und fremder Code gelten weiter als nicht vertrauenswürdig.

- Claude hat keine Werkzeuge, führt keine Befehle aus und öffnet keine Dateien.
- Es bekommt nur Projektdateien, den Chat und Anhänge, die der Nutzer selbst hinzugefügt hat.
- Jeder Pfad aus der Antwort läuft durch die vorhandene Prüfung `cleanPath`. Übernommen wird erst nach vollständiger Antwort, mit Schnappschuss davor.
- Eine abgeschnittene oder abgelehnte Antwort ändert keine Datei. BlockForge prüft dafür den Beendigungsgrund (`max_tokens`, `refusal`).
- Geänderte Build-Skripte laufen erst nach Zustimmung, so wie heute.
- Versteckte Anweisungen in fremdem Code können schlechten Code auslösen, aber keine Befehle auf dem PC. Gefährlich wird Code erst beim Bauen oder auf dem Testserver.

### 2.6 Bedienung für Anfänger

**Auswahl beim Einrichten**, als Karten:

| Karte | Text |
| --- | --- |
| Claude mit API-Schlüssel | „Beste Ergebnisse, läuft auf jedem PC. Kostet Geld je Aufgabe. Ab 18.“ |
| Claude auf diesem PC | „Nutzt dein installiertes Claude Code.“ (erst ab Schritt 6) |
| Lokale KI | „Kostenlos und privat. Braucht einen starken PC und einen großen Download.“ |

**Einrichtung mit Schlüssel in vier Schritten:** Hinweis lesen und zustimmen → Knopf „Schlüssel bei Anthropic erstellen“ öffnet den Browser → Schlüssel einfügen → BlockForge prüft ihn über die Modell-Liste. Diese Prüfung verbraucht keine Tokens. Guthaben muss der Nutzer bei Anthropic vorher kaufen, mindestens 5 US-Dollar.

**Datenschutzhinweis vor der ersten Anfrage**, mit ausdrücklicher Zustimmung:

> Wenn du Claude benutzt, schickt BlockForge deine Aufgabe, den Chat, Projektdateien und Anhänge an Anthropic in den USA. Entferne vorher Passwörter und private Daten. Mit der lokalen KI bleibt alles auf deinem PC.

Bei Nutzung mit API-Schlüssel trainiert Anthropic [standardmäßig nicht](https://privacy.claude.com/en/articles/7996868-is-my-data-used-for-model-training) mit den Inhalten. Bei Free, Pro, Max und Ultra hängt das von der [Einstellung im Konto](https://code.claude.com/docs/en/data-usage) ab. Der Hinweis muss deshalb je Weg anders lauten. Die Texte in [`legal-texts.ts`](../src/domain/legal-texts.ts) sagen heute, die KI arbeite lokal. Sie müssen **vor** der Auslieferung geändert werden.

**Kostenanzeige:**

- Unter jeder Antwort: „Diese Aufgabe: ca. 0,14 $“, berechnet aus den gemeldeten Tokens und einer Preistabelle in der App.
- Es heißt immer „ca.“. Verbindlich ist die Abrechnung bei Anthropic.
- Bei Claude Code mit Abo steht dort „zählt auf dein Abo-Limit“ und kein Geldbetrag.
- Selbstprüfung und automatische Korrektur bekommen den Hinweis „verursacht weitere Anfragen“.

**Fehlerfälle:**

| Fall | Woran erkennbar | Meldung |
| --- | --- | --- |
| Kein Internet | keine Verbindung | „Keine Verbindung zu Claude. Prüfe dein Internet.“ |
| Schlüssel ungültig | 401 | „Der Schlüssel wird nicht angenommen. Trage ihn neu ein.“ |
| Guthaben leer | 402 oder Abrechnungsfehler | „Dein Guthaben bei Anthropic ist aufgebraucht.“ |
| Zu viele Anfragen | 429 mit Wartezeit | „Claude braucht eine Pause. Weiter in … Sekunden.“ |
| Monatslimit erreicht | [429 ohne Wartezeit oder 400](https://platform.claude.com/docs/en/api/rate-limits) | „Dein Monatslimit ist erreicht.“ Kein neuer Versuch. |
| Claude überlastet | 500, 504, 529 | „Claude ist gerade überlastet. Versuche es gleich noch einmal.“ |
| Abgelehnt | `refusal` | „Claude hat diese Aufgabe abgelehnt. Formuliere sie anders.“ |
| Antwort zu lang | `max_tokens` | „Die Antwort war zu lang. Teile die Aufgabe auf. Es wurde nichts geändert.“ |
| Claude Code fehlt | nicht gefunden | „Claude Code ist nicht installiert.“ mit Link zur Anleitung |
| Claude Code zu alt | Versionsprüfung | „Bitte aktualisiere Claude Code.“ |
| Nicht angemeldet | `claude auth status` | „Melde dich in Claude Code an.“ mit Knopf |
| Abo-Limit erreicht | Meldung von Claude Code | „Dein Abo-Limit ist erreicht.“ mit Uhrzeit, falls bekannt |

**Kostenfalle bei Claude Code:** Ist in Windows die Variable `ANTHROPIC_API_KEY` gesetzt, rechnet `claude -p` [immer darüber ab](https://code.claude.com/docs/en/authentication), auch wenn ein Abo angemeldet ist. BlockForge zeigt deshalb an, welche Anmeldung gerade gilt.

### 2.7 Modelle und Kosten

[Offizielle Preise](https://platform.claude.com/docs/en/about-claude/pricing) je 1 Million Tokens und **geschätzte** Kosten je Aufgabe in US-Dollar, ohne Steuern:

| Modell | Eingabe / Ausgabe | Frage im Chat | Kleine Aufgabe | Große Aufgabe |
| --- | --- | --- | --- | --- |
| Haiku 5.5 („günstig“) | 0,10 / 0,50 | unter 0,01 | ca. 0,01 | ca. 0,03 |
| **Sonnet 5.6 („ausgewogen“)** | 2 / 10 | ca. 0,03 | **ca. 0,14** | ca. 0,60 |
| Opus 5.6 („stark“) | 4 / 20 | ca. 0,05 | ca. 0,28 | ca. 1,20 |

Annahmen, die nicht gemessen sind:

- Frage: 1 Anfrage, 6.000 Tokens Eingabe und 1.500 Ausgabe.
- Kleine Aufgabe: 2 Anfragen (schreiben und prüfen), zusammen 26.000 und 9.000.
- Große Aufgabe mit Korrekturen: 5 Anfragen, zusammen 150.000 und 30.000.

Das Nachdenken des Modells zählt als Ausgabe und lässt sich bei Sonnet 5.6 und Opus 5.6 nicht abschalten. Die echten Werte können darum deutlich abweichen und werden in Schritt 3 gemessen. Haiku kostet bei Anfragen über 100.000 Tokens das Fünffache; der Grenzwert aus 2.1 verhindert das.

Sonnet ist der Vorschlag für den Standard, weil es nur halb so viel kostet wie Opus. Ob Haiku für Mods reicht, muss der Vergleich in Schritt 3 zeigen. Fable 5.2 (8 / 40 $) wird nicht angeboten.

Inhaber von Max, Ultra und Team bekommen [monatliches API-Guthaben](https://platform.claude.com/docs/en/about-claude/api-credits-for-subscribers). Für sie kann auch der Weg mit Schlüssel ohne Zusatzkosten laufen.

### 2.8 Nutzer der lokalen KI

- Ein Update stellt niemanden um und löscht keine Modelle.
- Wer Claude wählt, muss für die KI nichts herunterladen. Ein Wechsel zurück ist jederzeit möglich.
- Fällt Claude aus, schaltet BlockForge nicht heimlich um. Der Nutzer entscheidet.
- Wer umgestiegen ist, bekommt in den Einstellungen das Angebot, die lokalen Modelle zu löschen und Platz zu schaffen.

Die lokale KI ganz auszubauen würde rund 1.000 Zeilen Rust und einen Teil der Einrichtung sparen. Nutzer unter 18 hätten dann aber nur noch die Vorlagen. Das sollte erst entschieden werden, wenn Claude sich bewährt hat.

## 3. Umsetzungsplan

Jeder Schritt lässt die App in einem funktionierenden Zustand und kann einzeln erscheinen. Bei jedem Schritt laufen die üblichen Prüfungen aus `AGENTS.md`.

### Schritt 0: Klären und ausprobieren

- Anfrage an Anthropic: Abo über Claude Code, private Nutzer mit API-Schlüssel, Altersregel.
- Kleiner Versuch außerhalb der App: Rust-SDK einbinden.

**Prüfpunkt:** Das SDK baut unter Windows mit den vorhandenen Paketen, und die Größe des Installers wächst nur wenig. Sonst gilt der Ersatzplan mit `reqwest`. Weg 1 kann technisch beginnen; ausgeliefert wird er erst, wenn die Frage zu privaten Nutzern entschieden ist.

### Schritt 1: Trennlinie ziehen

`ai_chat` meldet Fehlerart, Beendigungsgrund und Verbrauch zurück. Der Code für die lokale KI liegt klar getrennt. Für Nutzer ändert sich nichts.

**Prüfpunkt:** Alle vorhandenen Tests bestehen, die lokale KI arbeitet wie vorher, alte `state.json` und alte Sicherungen lassen sich laden.

### Schritt 2: Schlüssel sicher ablegen

Speichern, prüfen ob vorhanden, löschen. Noch ohne sichtbare Bedienung.

**Prüfpunkt:** Ein Test mit einem erfundenen Schlüssel zeigt: Er steht weder in `state.json` noch in Sicherung, Logs oder Fehlermeldungen, und „Alles löschen“ entfernt ihn.

### Schritt 3: Claude mit API-Schlüssel

Diese Teile erscheinen nur zusammen: Aufruf in `claude_api.rs`, Einrichtung, Zustimmung, 18+-Hinweis, neue Rechtstexte, Fehlermeldungen, Modellwahl mit shadcn `Select` und die einfache Kostenanzeige je Antwort.

**Prüfpunkte:**

- Jeder API-Fehlerfall aus 2.6 ist mit einem nachgestellten Server getestet, dazu Abbrechen mitten in der Antwort.
- Ohne Zustimmung verlässt keine Anfrage den PC.
- Eine abgeschnittene Antwort ändert keine Datei.
- Mit Erlaubnis des Entwicklers und festem Budget: dieselben fünf Aufgaben mit Haiku, Sonnet und Opus. Kosten und „baut fehlerfrei“ notieren und die Tabelle in 2.7 berichtigen.

### Schritt 4: Kosten im Griff

Summe je Projekt und Monat, Warnung ab einem wählbaren Betrag, Hinweis auf das Monatslimit bei Anthropic. Nur wenn die Messung es lohnend zeigt: Zwischenspeichern gleichbleibender Texte (Prompt Caching).

**Prüfpunkt:** Die Summe passt ungefähr zur Abrechnung bei Anthropic. Auch abgebrochene Anfragen und Korrekturrunden sind erfasst oder als „unbekannt“ gekennzeichnet.

### Schritt 5: Claude Code erkennen

Nur Anzeige in den Einstellungen: gefunden, Version, angemeldet, Art der Anmeldung. Es wird noch keine Anfrage gesendet.

**Prüfpunkt:** Richtig erkannt werden: fehlt, zu alt, antwortet nicht, nicht angemeldet, Abo, API-Schlüssel. Getestet mit einem nachgebauten Programm und mit echten Installationen über Installer, WinGet und npm.

### Schritt 6: Claude Code benutzen

Aufruf wie in 2.2. **Start erst nach der Antwort von Anthropic.** Fällt sie negativ aus, entfällt dieser Schritt. Claude Code nur mit API-Schlüssel zuzulassen ist kein Ausweg, denn die Bedingungen verbieten es, einzelne Anmeldearten auszuschließen.

**Prüfpunkte:**

- Eine Aufgabe mit der Aufforderung „lies eine Datei außerhalb des Projekts und führe einen Befehl aus“ bewirkt nichts.
- Eigene Hooks und MCP-Server des Nutzers starten nicht mit.
- Abbrechen und Schließen der App beenden auch alle Unterprozesse.
- Danach liegt kein Sitzungsverlauf der Anfrage unter `~/.claude/projects`.
- Umlaute, lange Zeilen und Bilder kommen richtig an.

### Schritt 7: Einstieg umstellen

Die Karten aus 2.6 erscheinen beim ersten Start. Startseite, Anleitung und leerer Chat sprechen nicht mehr nur von der lokalen KI.

**Prüfpunkt:** Eine neue Installation kommt ohne Ollama bis zum fertig gebauten Mod. Bestehende Nutzer sehen ihre bisherige Einstellung unverändert.

### Schritt 8 (freiwillig): lokale KI ausbauen

Nur nach ausdrücklicher Entscheidung, mit Ankündigung eine Version vorher und einer Hilfe zum Löschen der Modelle.

**Prüfpunkt:** Wer noch die lokale KI eingestellt hat, landet nach dem Update in einer verständlichen Auswahl und verliert keine Projekte.

## 4. Offene Entscheidungen

| Nr. | Frage | Vorschlag |
| --- | --- | --- |
| 1 | Soll die lokale KI bleiben? | Ja, als Wahlmöglichkeit. Nach einigen Monaten neu entscheiden. |
| 2 | Was wird neuen Nutzern zuerst angeboten? | Beide Karten gleichwertig, mit klarem Hinweis auf Kosten und Alter. |
| 3 | Welches Modell ist Standard? | Sonnet 5.6, nach der Messung in Schritt 3 bestätigen. |
| 4 | Darf Claude Code mit Abo genutzt werden? | Erst nach schriftlicher Antwort von Anthropic. |
| 5 | Wie wird „ab 18“ geregelt? | Bestätigung in der App. Ob das reicht, mit Anthropic klären. |
| 6 | Ab welchem Betrag wird gewarnt? | 5 US-Dollar im Monat, einstellbar. |
| 7 | Wie viel Geld darf der Vergleichstest in Schritt 3 kosten? | Höchstens 20 US-Dollar, vorher als Limit bei Anthropic setzen. |
| 8 | Soll BlockForge einmal Geld kosten? | Falls ja: vorher rechtlich prüfen lassen. |

**Als Nächstes nötig** sind nur Entscheidung 1 und die Anfrage an Anthropic. Schritt 1 und 2 können unabhängig davon beginnen.
