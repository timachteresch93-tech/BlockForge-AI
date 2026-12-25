// Entwurfstexte. Vor Verkauf oder Veröffentlichung anwaltlich prüfen lassen.
// Felder in [[...]] kommen aus den Anbieterdaten in den Einstellungen.
export const LEGAL_TEXTS = {
  datenschutz: {
    title: "Datenschutzerklärung",
    body: `## 1. Verantwortlicher
[[name]], [[adresse]], E-Mail: [[email]]

## 2. Kurzfassung
BlockForge AI arbeitet lokal. Es gibt kein Benutzerkonto, keine Werbung, keine Telemetrie und keine Analyse-Dienste. Projekte, Chats und Einstellungen werden nicht an den Entwickler gesendet. Nur wenn du Claude als KI wählst, gehen Chat und Projekt zum Bearbeiten an Anthropic (siehe Abschnitt 5a).

## 3. Welche Daten verarbeitet werden
- Projektdaten: Name, Quellcode, Konfigurationen, frühere Stände
- Chat-Inhalte: deine Nachrichten, Antworten der KI, Namen und kleine Vorschauen von Anhängen
- Einstellungen: Darstellung, KI-Auswahl, optionaler Autorenname, Anbieterdaten
Diese Daten speichert die App auf deinem Gerät in einer Datei im Ordner %LOCALAPPDATA%\\BlockForgeAI, zusammen mit einer Sicherheitskopie des letzten Stands. Im selben Ordner liegen die KI, Bauwerkzeuge, Arbeitskopien und Testserver. Fertige JARs legt sie in deinen Dokumenten ab. Zur Auswahl der passenden KI liest sie Grafikkarte, Arbeitsspeicher und freien Speicherplatz aus. Diese Angaben verlassen deinen PC nicht. Einen API-Schlüssel für Claude speichert die App nicht in dieser Datei, sondern in der Windows-Anmeldeinformationsverwaltung.

## 4. Zweck und Rechtsgrundlage
Soweit der Anbieter dabei überhaupt personenbezogene Daten verarbeitet, geschieht das zur Bereitstellung der gewünschten Funktionen (Art. 6 Abs. 1 lit. b DSGVO). Das Speichern auf deinem Gerät ist für die von dir gewünschten Funktionen unbedingt erforderlich (§ 25 Abs. 2 Nr. 2 TDDDG). Die Suche nach Updates dient dazu, Fehler und Sicherheitslücken schnell zu schließen (Art. 6 Abs. 1 lit. f DSGVO). Ein Cookie-Banner ist dafür nicht vorgesehen.

## 5. Lokale KI (Ollama)
Die KI läuft auf deinem eigenen PC. Technisch nutzt BlockForge AI dafür das Programm Ollama. Deine Nachrichten, Projektdateien und Anhänge gehen nur an dieses Programm auf deinem Gerät. Die Cloud-Funktionen von Ollama schaltet die eingebaute KI ab. Startest du die Einrichtung, lädt die App Ollama von GitHub und das gewählte Modell von den Servern von Ollama. Diese Anbieter sehen dabei technisch bedingt deine IP-Adresse. Wählst du ein eigenes Ollama, gelten dessen Einstellungen.

## 5a. Claude (freiwillig)
Claude ist ein Dienst von Anthropic und startet erst nach deiner Zustimmung in der App. Dann werden deine Nachrichten, Anhänge und der bisherige Chat an Anthropic gesendet, dazu alles, was Claude für die Aufgabe liest: Projektdateien, Protokolle, Bilder aus Minecraft und, falls du es erlaubst, andere Dateien, Ausgaben von Befehlen und Bilder deines Bildschirms. Die Daten können in den USA verarbeitet werden. Du nutzt dafür deinen eigenen Zugang. Es gelten deine Vereinbarungen mit Anthropic und dessen Datenschutzhinweise, auch zu Speicherdauer und Training. Lehnst du ab oder wählst du eine andere KI, wird nichts gesendet. Nutzt du Claude Code, speichert dieses Programm seine Sitzungen zusätzlich selbst auf deinem PC im Ordner .claude deines Benutzerprofils. BlockForge AI liest deine Anmeldung bei Claude Code nicht aus.

## 6. Spracheingabe
Die Spracheingabe ist standardmäßig ausgeschaltet. Zur Erkennung kann die Aufnahme an den Anbieter der eingebauten Browser-Technik übertragen werden, etwa Microsoft oder Google, möglicherweise auch in Länder außerhalb der EU. Sie startet erst nach deiner Einwilligung (Art. 6 Abs. 1 lit. a DSGVO). Du kannst sie jederzeit unter Einstellungen > Datenschutz für die Zukunft widerrufen.

## 7. Empfänger
Der Entwickler gibt keine Daten weiter, weil er keine erhält. Empfänger bei der Nutzung von Claude ist Anthropic. Installierst du Claude Code über die App, wird es von Anthropic geladen. Beim Start und danach alle vier Stunden fragt die App bei GitHub nach, ob es eine neue Version gibt. Heruntergeladen wird ein Update erst, wenn du es bestätigst. GitHub sieht dabei technisch bedingt deine IP-Adresse. Beim Bauen lädt die Windows-App nach deiner Zustimmung Java (Adoptium über GitHub) und Gradle. Gradle lädt danach Bibliotheken, je nach Projekt etwa von Maven Central, PaperMC, SpigotMC, Fabric, Forge, NeoForge und Mojang. Diese Anbieter sehen dabei technisch bedingt deine IP-Adresse und können außerhalb der EU sitzen. Dein Quellcode wird nicht mitgesendet, solange das Build-Skript nichts anderes vorgibt. Startest du den Testserver, lädt die App je nach Projekt Dateien von PaperMC, PurpurMC, Fabric, Modrinth, Forge, NeoForge oder Mojang. Der laufende Minecraft-Server ist fremde Software: Er kann beim Prüfen von Konten Mojang kontaktieren und je nach Software Nutzungsstatistiken (zum Beispiel bStats) senden. Dafür gelten die Regeln dieser Anbieter. Ihre Oberfläche zeigt die App mit Microsoft Edge WebView2 an, das zu Windows gehört. Dafür gelten die Datenschutzhinweise von Microsoft. Öffnest du einen externen Link, gelten die Regeln der jeweiligen Website.

## 8. Speicherdauer
Daten bleiben gespeichert, bis du sie löschst. Unter Einstellungen > Datenschutz kannst du alle Chats oder alles löschen, einzelne Projekte löschst du auf der Startseite. Die KI entfernst du unter Einstellungen > KI. „Alles löschen“ entfernt auch die Testserver und den API-Schlüssel. Sitzungen von Claude Code bleiben im Ordner .claude und werden von diesem Programm verwaltet. Fertige JARs in deinen Dokumenten und die Bauwerkzeuge löschst du selbst.

## 9. Deine Rechte
Du hast nach der DSGVO Rechte auf Auskunft (Art. 15), Berichtigung (Art. 16), Löschung (Art. 17), Einschränkung (Art. 18), Datenübertragbarkeit (Art. 20) und Widerspruch (Art. 21). Lokale Daten kannst du selbst exportieren und löschen. Du kannst dich außerdem bei einer Datenschutz-Aufsichtsbehörde beschweren (Art. 77).

## 10. Automatisierte Entscheidungen
Es finden keine automatisierten Entscheidungen mit rechtlicher Wirkung und kein Profiling statt (Art. 22 DSGVO).

## 11. Verkauf und Website
Diese Fassung beschreibt nur die lokale Vorschauversion. Für Website, Hosting, Zahlungsanbieter, Lizenzprüfung und Support muss sie vor dem Verkauf ergänzt werden.`,
  },

  nutzung: {
    title: "Nutzungsbedingungen",
    body: `## 1. Gegenstand
BlockForge AI unterstützt beim Erstellen von Plugins, Mods und Datapacks. Diese Fassung ist ein Prototyp.

## 2. Nutzungsrecht
Du darfst die Software auf deinen eigenen Geräten für private und gewerbliche Projekte nutzen. Weiterverkauf oder öffentliche Weitergabe der Software selbst ist ohne Zustimmung von [[name]] nicht erlaubt. Zwingende gesetzliche Rechte, insbesondere §§ 69d und 69e UrhG, bleiben unberührt.

## 3. Deine Projekte
Deine Eingaben und Projekte bleiben deine. BlockForge AI beansprucht keine Rechte an erzeugtem Code.

## 4. Deine Verantwortung
- Prüfe und teste erzeugten Code, bevor du ihn auf einem echten Server einsetzt.
- Lege vorher Sicherungen an.
- Lade nur Dateien hoch, die du verwenden darfst.
- Beachte die Minecraft-EULA und die Lizenzen der verwendeten Server-Software. Der Testserver startet erst, wenn du der EULA zugestimmt hast.
- Plugins laufen auf dem Testserver mit deinen Benutzerrechten. Starte nur Code, dem du vertraust.
- Claude kann mit deinen Benutzerrechten Befehle ausführen, Dateien ändern sowie Maus und Tastatur bedienen. Schaltest du die Nachfragen ab, geschieht das ohne weitere Kontrolle. Lege vorher eine Sicherung deines PCs an.
- Nutzt du Claude, gelten zusätzlich die Bedingungen von Anthropic. Die Kosten trägst du selbst.

## 5. Nicht erlaubt
Nicht erlaubt ist das Erstellen von Schadsoftware, versteckten Hintertüren, Angriffswerkzeugen oder Plugins, die Daten ohne Wissen der Betroffenen sammeln.

## 6. Änderungen
Änderungen werden vor ihrem Inkrafttreten verständlich mitgeteilt. Für bezahlte digitale Produkte gelten dabei die gesetzlichen Grenzen, insbesondere § 327r BGB.

## 7. Schlussbestimmungen
Es gilt deutsches Recht. Verbraucher behalten den Schutz der zwingenden Vorschriften ihres Aufenthaltsstaates.`,
  },

  impressum: {
    title: "Impressum",
    body: `## Angaben gemäß § 5 DDG
[[name]]
[[adresse]]

## Kontakt
E-Mail: [[email]]
Telefon oder zweiter schneller Kontaktweg: [[telefon]]

## Umsatzsteuer-ID
[[ustid]]

## Entwickler
TimGHG64 (Pseudonym)

## Hinweis
Für ein geschäftliches Angebot genügt ein Pseudonym nicht. Nötig sind der vollständige Name und eine ladungsfähige Anschrift. Trage beides unter „Anbieterdaten“ ein. Die Umsatzsteuer-ID ist nur nötig, wenn du eine hast.`,
  },

  ki: {
    title: "KI-Hinweise",
    body: `## Du sprichst mit einer KI
Antworten und Code werden von einem KI-Modell erzeugt und sind entsprechend gekennzeichnet. Es läuft auf deinem PC oder, wenn du Claude wählst, bei Anthropic. Schaltest du die KI aus, kommen sie aus festen Vorlagen.

## Fehler sind möglich
KI kann überzeugend klingen und trotzdem falsch liegen. Prüfe besonders Rechte, Datenbankzugriffe, Geldsysteme und Befehle für Administratoren.

## Selbstprüfung
Die eingebaute Prüfung findet typische Fehler wie fehlende Dateien, falsche Hauptklassen oder ungleiche Klammern. Sie ersetzt keinen Compiler, keinen Test und keine Sicherheitsprüfung.

## Kein Training mit deinen Daten
BlockForge AI trainiert keine Modelle mit deinen Projekten. Ob Anthropic Daten aus Claude zum Training nutzt, hängt von deinem Konto und dessen Einstellungen ab.

## EU-KI-Verordnung
Die Oberfläche kennzeichnet KI-Ausgaben, um die Transparenzpflichten aus Art. 50 der Verordnung (EU) 2024/1689 zu berücksichtigen. Welche Pflichten den Anbieter genau treffen, muss vor dem Verkauf geprüft werden.`,
  },

  haftung: {
    title: "Haftung und Gewährleistung",
    body: `## Haftung
Unbeschränkt gehaftet wird bei Vorsatz und grober Fahrlässigkeit, bei Verletzung von Leben, Körper oder Gesundheit, nach dem Produkthaftungsgesetz und bei übernommenen Garantien.

Bei einfacher Fahrlässigkeit wird nur für die Verletzung wesentlicher Vertragspflichten gehaftet, begrenzt auf den vertragstypischen, vorhersehbaren Schaden. Wesentlich sind Pflichten, deren Erfüllung den Vertrag erst ermöglicht und auf die du vertrauen darfst.

## Gewährleistung
Für bezahlte digitale Produkte gelten die gesetzlichen Mängelrechte, für Verbraucher insbesondere §§ 327 ff. BGB einschließlich der Pflicht zu Aktualisierungen (§ 327f BGB).

## Datensicherung
Die Vorschauversion speichert Projekte nur auf diesem PC. Exportiere wichtige Projekte regelmäßig als ZIP oder Sicherung.`,
  },

  widerruf: {
    title: "Widerruf (für den Verkauf)",
    body: `## Status
Der Prototyp ist kostenlos, es gibt noch nichts zu widerrufen. Dieser Text ist die Vorlage für den späteren Verkauf an Verbraucher.

## Widerrufsrecht
Du hast das Recht, binnen vierzehn Tagen ohne Angabe von Gründen diesen Vertrag zu widerrufen. Die Frist beträgt vierzehn Tage ab dem Tag des Vertragsschlusses. Um das Widerrufsrecht auszuüben, musst du [[name]], [[adresse]], E-Mail [[email]], mit einer eindeutigen Erklärung über deinen Entschluss informieren. Zur Wahrung der Frist reicht es, die Mitteilung vor Ablauf der Frist abzusenden.

## Folgen
Alle Zahlungen werden unverzüglich, spätestens binnen vierzehn Tagen ab Eingang des Widerrufs, mit demselben Zahlungsmittel zurückgezahlt. Dafür entstehen dir keine Kosten.

## Vorzeitiges Erlöschen
Bei digitalen Inhalten kann das Recht erlöschen, wenn du dem sofortigen Beginn ausdrücklich zustimmst, den Verlust des Widerrufsrechts bestätigst und eine Vertragsbestätigung erhältst (§ 356 BGB).`,
  },

  urheber: {
    title: "Urheberrecht am Code",
    body: `## Wem gehört der Code?
BlockForge AI erhebt keinen Anspruch auf deine Projekte. Rein von KI erzeugter Code ist möglicherweise nicht urheberrechtlich geschützt. Schutz kann durch deine eigene schöpferische Bearbeitung entstehen (§ 69a UrhG).

## Fremder Code
KI-Modelle können Code ausgeben, der bestehenden Projekten ähnelt. Prüfe das vor einer Veröffentlichung oder einem Verkauf.

## Server-APIs
Bukkit, Spigot und Paper stehen unter Open-Source-Lizenzen, teils der GPL. Ob und wie sich das auf Plugins auswirkt, ist umstritten. Kläre das, bevor du Plugins ohne Quellcode verkaufst.

## Hochgeladene Dateien
Bearbeite nur Code, Bilder und Plugins, an denen du die nötigen Rechte hast.`,
  },

  marken: {
    title: "Marken und Minecraft",
    body: `## Kein offizielles Produkt
KEIN OFFIZIELLES MINECRAFT-PRODUKT. NICHT VON MOJANG ODER MICROSOFT GENEHMIGT ODER MIT MOJANG ODER MICROSOFT VERBUNDEN.

## Marken
Minecraft ist eine Marke der Microsoft-Unternehmensgruppe. Paper, Spigot, Fabric, Forge, NeoForge und weitere Namen gehören ihren jeweiligen Inhabern. Sie werden nur genannt, um die Kompatibilität zu beschreiben.

## Keine Spieldateien
BlockForge AI enthält keine Spieldateien und keine Texturen von Minecraft. Logos von Mojang, Paper, Spigot, Sponge und GitHub zeigt die App nur, damit du die jeweilige Software schneller erkennst. Den Testserver lädst du nach deiner Zustimmung direkt von den jeweiligen Anbietern.`,
  },

  lizenzen: {
    title: "Open-Source-Lizenzen",
    body: `## In der App enthalten
- Tauri, MIT-Lizenz oder Apache-Lizenz 2.0
- React, Radix UI, shadcn/ui, TanStack, Zustand, Tailwind CSS, CodeMirror, Motion, NumberFlow, AutoAnimate, Sonner, cmdk, react-markdown, react-resizable-panels, date-fns, Zod, theSVG und fflate, MIT-Lizenz
- class-variance-authority und AI SDK (Vercel), Apache-Lizenz 2.0
- Rust-Bibliotheken wie Tokio, axum, reqwest, rustls und Serde, MIT-Lizenz, Apache-Lizenz 2.0 oder ISC-Lizenz
- Lucide, ISC-Lizenz
- Geist, SIL Open Font License 1.1, Copyright The Geist Project Authors
- JetBrains Mono, SIL Open Font License 1.1, Copyright The JetBrains Mono Project Authors
- Microsoft WebView2 SDK, Copyright (C) Microsoft Corporation, BSD-artige Lizenz. Der Lizenztext liegt der App als WebView2-Lizenz.txt bei.

## Separat geladen, nicht enthalten
- Eclipse Temurin (Java), GPL 2 mit Classpath Exception
- Gradle, Apache-Lizenz 2.0
- Ollama, MIT-Lizenz
- Claude Code (Anthropic), eigene Bedingungen von Anthropic
- MiMo-V2.6 (Xiaomi), laut Modellseite MIT-Lizenz
- Qwen3.5 (Alibaba Cloud), Apache-Lizenz 2.0
- Paper, Folia, Velocity, Purpur, Fabric, Forge und NeoForge: jeweils eigene Open-Source-Lizenzen
- Minecraft-Server (Mojang), Minecraft-EULA
- Weitere Modelle haben eigene Bedingungen. Prüfe sie vor einem Verkauf.

## MIT-Lizenz
Permission is hereby granted, free of charge, to any person obtaining a copy of this software and associated documentation files (the "Software"), to deal in the Software without restriction, including without limitation the rights to use, copy, modify, merge, publish, distribute, sublicense, and/or sell copies of the Software, and to permit persons to whom the Software is furnished to do so, subject to the following conditions: The above copyright notice and this permission notice shall be included in all copies or substantial portions of the Software. THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY, FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM, OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN THE SOFTWARE.

## Schriften
Der volle Text der SIL Open Font License 1.1 steht unter openfontlicense.org und muss der verkauften Version beiliegen.`,
  },

  verkauf: {
    title: "Checkliste vor dem Verkauf",
    body: `## Zuerst klären
- Vollständigen Namen und ladungsfähige Anschrift im Impressum eintragen (§ 5 DDG)
- Gewerbe und Steuern klären. Bist du unter 18, brauchst du dafür deine Eltern und in der Regel das Familiengericht (§ 112 BGB)
- Alle Rechtstexte anwaltlich prüfen lassen
- Namen „BlockForge AI“ in den Markenregistern prüfen (DPMA, EUIPO)
- Slogan an die Minecraft-Richtlinien anpassen, sicherer ist „Mods & Plugins für Minecraft“

## Für den Shop
- Gesamtpreis und Bestellbutton „zahlungspflichtig bestellen“ (§ 312j BGB)
- Widerrufsbelehrung und elektronische Widerrufsfunktion
- Kündigungsbutton, falls es ein Abo gibt (§ 312k BGB)
- Datenschutzerklärung für Website, Zahlung und Support ergänzen
- Verträge zur Auftragsverarbeitung mit Dienstleistern (Art. 28 DSGVO)

## Für das Produkt
- Prüfen, ob du die Nutzung von Ollama, Modellen und Server-Software so bewerben darfst
- Lizenzen aller Modelle und Bibliotheken beilegen
- Sicherheitsupdates planen (§ 327f BGB)
- Pflichten aus Cyber Resilience Act, KI-Verordnung und neuem Produkthaftungsrecht prüfen
- Installer mit einem Windows-Zertifikat signieren, damit Windows nicht warnt. Updates sind schon signiert`,
  },
};
