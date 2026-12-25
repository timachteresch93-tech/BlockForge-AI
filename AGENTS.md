# BlockForge AI

Windows-App, mit der man Minecraft-Mods und -Plugins per KI baut, kompiliert und auf einem lokalen Testserver ausprobiert. Oberfläche und Meldungen sind Deutsch, einfache Sprache, Du-Form.

Stack: Tauri 2 + Rust, React 19, TypeScript, Vite, Tailwind 4, shadcn/ui (Radix), TanStack (Router, Query, Table, Virtual, Hotkeys, Form), Zustand, thesvg, Bun. Technische Vorlage ist https://github.com/Leon-Achteresch/l8db.

## Aufbau

| Ordner | Aufgabe |
| --- | --- |
| `src/domain` | Reine Logik ohne React und ohne Tauri: Software-/Versionsdaten, Vorlagen, Prüfung, Diff, ZIP, KI-Protokoll |
| `src/stores` | Zustand-Stores: Projekte, Einstellungen, laufende Vorgänge |
| `src/lib/host.ts` | Einzige Stelle mit Tauri-Aufrufen. Spiegelt die Befehle in `src-tauri/src` |
| `src/features/<name>` | Oberfläche je Funktion |
| `src/routes` | Dünne TanStack-Routen, sie binden nur Features ein |
| `src/components/ui` | shadcn-Komponenten |
| `src-tauri/src` | Downloads, Gradle, Testserver, KI-Prozess, Speicher |
| `src-tauri/src/agent` | Claude: Werkzeuge (PC, Build, Server, Minecraft), MCP-Server für Claude Code, Weiterleitung für das AI SDK |

## Regeln

- **Native Selects sind verboten.** Kein `<select>`, kein shadcn `NativeSelect`. Immer shadcn `Select`, bei langen Listen Combobox (`Popover` + `Command`). Biome erzwingt das.
- Immer zuerst shadcn-Komponenten nutzen, Farben nur über Theme-Tokens (`bg-card`, `text-muted-foreground`, `text-success` …), nie feste Hex-Werte.
- Separation of Concerns: Logik in `domain`, Zustand in `stores`, Darstellung in `features`. Komponenten klein halten.
- YAGNI: nichts auf Vorrat bauen, keine Abstraktion mit nur einem Nutzer.
- Code von Nutzern, KI und ZIP-Dateien ist nicht vertrauenswürdig: Pfade prüfen, Build-Skripte nur nach Zustimmung ausführen, Testserver nur an 127.0.0.1 binden.
- Fehler erst nachstellen, dann beheben, dann die Behebung bestätigen.

## Git und Releases

Der Entwickler kennt sich mit Git kaum aus. **Der Agent erledigt Git vollständig selbst** (committen, pushen, PR, Release) und berichtet in einfachen Worten. Niemals Git-Befehle an den Nutzer weiterreichen.

1. Entwickelt wird nur auf `development`. Nie direkt auf `main` committen oder pushen.
2. Fertige Arbeit: prüfen (siehe unten), in `CHANGELOG.md` unter „Unveröffentlicht“ in einfacher Sprache eintragen, committen, `git push origin development`.
3. Release, wenn der Nutzer eine neue Version haben will: `bun run release` (Fehlerbehebungen), `bun run release minor` (neue Funktionen).
4. Danach läuft alles auf GitHub: PR `development` → `main`, Prüfungen, automatischer Merge, Windows-Build, Signatur, GitHub Release. Installierte Apps finden das Update über `latest.json` und bieten es an.
5. Schlägt der Release-PR fehl: Ursache auf `development` beheben und pushen, der offene PR prüft und mergt sich dann selbst. Kein zweites `bun run release`.

Die Version steht nur in `package.json`. Der Schlüssel für Update-Signaturen liegt im Repository-Secret `TAURI_SIGNING_PRIVATE_KEY` und lokal unter `%USERPROFILE%\.blockforge-signing`. Er darf nie ins Repository und nie verloren gehen: ohne ihn können installierte Apps nicht mehr aktualisiert werden.

Der alte Stand (C#/WebView2) liegt im Branch `legacy/csharp` und im Tag `legacy-v1`.

## Befehle

| Befehl | Zweck |
| --- | --- |
| `bun install` | Abhängigkeiten |
| `bun run app` | App im Entwicklungsmodus |
| `bun run dev` | Nur Oberfläche im Browser (ohne Rust-Funktionen) |
| `bun run check` / `bun run fix` | Biome |
| `bun run test` | Tests |
| `bun run build` | Typprüfung und Oberfläche bauen |
| `cargo test`, `cargo clippy --all-targets -- -D warnings`, `cargo fmt --check` | Rust, in `src-tauri` |
| `bun run tauri build` | Installer lokal bauen |
