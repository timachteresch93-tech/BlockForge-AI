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

## Regeln

- **Native Selects sind verboten.** Kein `<select>`, kein shadcn `NativeSelect`. Immer shadcn `Select`, bei langen Listen Combobox (`Popover` + `Command`). Biome erzwingt das.
- Immer zuerst shadcn-Komponenten nutzen, Farben nur über Theme-Tokens (`bg-card`, `text-muted-foreground`, `text-success` …), nie feste Hex-Werte.
- Separation of Concerns: Logik in `domain`, Zustand in `stores`, Darstellung in `features`. Komponenten klein halten.
- YAGNI: nichts auf Vorrat bauen, keine Abstraktion mit nur einem Nutzer.
- Code von Nutzern, KI und ZIP-Dateien ist nicht vertrauenswürdig: Pfade prüfen, Build-Skripte nur nach Zustimmung ausführen, Testserver nur an 127.0.0.1 binden.
- Fehler erst nachstellen, dann beheben, dann die Behebung bestätigen.
