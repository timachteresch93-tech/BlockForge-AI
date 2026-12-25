import { indentLess, indentMore, isolateHistory } from "@codemirror/commands";
import { indentUnit, syntaxHighlighting } from "@codemirror/language";
import { Compartment, EditorState, Prec, type StateEffect } from "@codemirror/state";
import { EditorView, keymap } from "@codemirror/view";
import { basicSetup } from "codemirror";
import { isBinary } from "@/domain/project";
import { editFile, getProject, useProjects } from "@/stores/projects";
import { isProjectBusy, useRun } from "@/stores/run";
import { getSettings, useSettings } from "@/stores/settings";
import { setJump, useWorkspaceView } from "../view-state";
import { indentFor, languageFor } from "./languages";
import { lineBreakOf, textChange } from "./text-change";
import { editorTheme, hiddenLineNumbers, highlightStyle, plainStyle } from "./theme";

const PHRASES = {
  Find: "Suchen",
  Replace: "Ersetzen",
  next: "Weiter",
  previous: "Zurück",
  all: "Alle",
  "match case": "Groß/klein",
  regexp: "Regex",
  "by word": "Ganze Wörter",
  replace: "Ersetzen",
  "replace all": "Alle ersetzen",
  close: "Schließen",
  "current match": "aktueller Treffer",
  "on line": "in Zeile",
  "replaced $ matches": "$ Treffer ersetzt",
  "replaced match on line $": "Treffer in Zeile $ ersetzt",
  "Go to line": "Gehe zu Zeile",
  go: "Los",
  "Fold line": "Zeile einklappen",
  "Unfold line": "Zeile ausklappen",
  "folded code": "eingeklappter Code",
  unfold: "ausklappen",
};

type OpenFile = { state: EditorState; text: string; scroll?: StateEffect<unknown> };
/** Zuletzt geöffnete Dateien samt Rückgängig-Verlauf, nur für das aktuelle Projekt. */
const opened = { projectId: "", files: new Map<string, OpenFile>() };

const options = new Compartment();

function currentOptions(projectId: string, path: string) {
  const { edFont, tab, wrap, lineNumbers, highlight } = getSettings();
  return [
    EditorState.readOnly.of(isProjectBusy(projectId)),
    EditorState.tabSize.of(tab),
    indentUnit.of(indentFor(path, tab)),
    syntaxHighlighting(highlight ? highlightStyle : plainStyle),
    EditorView.theme({ ".cm-scroller": { fontSize: `${edFont / 16}rem` } }),
    wrap ? EditorView.lineWrapping : [],
    lineNumbers ? [] : hiddenLineNumbers,
  ];
}

const KEYS = keymap.of([
  {
    key: "Tab",
    run: (view) => {
      if (view.state.readOnly) return false;
      if (view.state.selection.ranges.some((range) => !range.empty)) return indentMore(view);
      view.dispatch(view.state.replaceSelection(view.state.facet(indentUnit)), {
        userEvent: "input.indent",
        scrollIntoView: true,
      });
      return true;
    },
    shift: indentLess,
  },
]);
// Zuletzt, damit Esc vorher Suche, Vorschläge und Auswahl schließt
const LEAVE = Prec.lowest(
  keymap.of([
    {
      key: "Escape",
      run: (view) => {
        view.contentDOM.blur();
        return true;
      },
    },
  ]),
);

function newFile(projectId: string, path: string, text: string): OpenFile {
  const state = EditorState.create({
    doc: text,
    extensions: [
      options.of(currentOptions(projectId, path)),
      KEYS,
      basicSetup,
      LEAVE,
      editorTheme,
      languageFor(path),
      lineBreakOf(text) === "\r\n" ? EditorState.lineSeparator.of("\r\n") : [],
      EditorState.phrases.of(PHRASES),
      EditorView.contentAttributes.of({ "aria-label": `Code-Editor, ${path}. Esc verlässt ihn.` }),
    ],
  });
  return { state, text };
}

/**
 * Editor für die geöffnete Datei eines Projekts. Er hört direkt auf die Stores statt auf React:
 * So gehört getippter Text immer zur gerade gezeigten Datei und kann nie von einem älteren Stand
 * überschrieben werden. Liefert die Funktion zum Aufräumen.
 */
export function createEditor(parent: HTMLElement, projectId: string): () => void {
  if (opened.projectId !== projectId) {
    opened.projectId = projectId;
    opened.files.clear();
  }
  /** Gezeigte Datei und ihr Inhalt, wie er im Store steht */
  let path: string | null = null;
  let text = "";
  /** Gerade wird ein neuer Inhalt aus dem Store übernommen */
  let receiving = false;

  const view = new EditorView({
    parent,
    dispatchTransactions(transactions, target) {
      target.update(transactions);
      if (receiving || path === null || !transactions.some((tr) => tr.docChanged)) return;
      text = target.state.sliceDoc();
      editFile(projectId, path, text);
    },
  });

  const keep = () => {
    if (path !== null)
      opened.files.set(path, { state: view.state, text, scroll: view.scrollSnapshot() });
  };

  const receive = (next: string) => {
    text = next;
    if (lineBreakOf(next) !== view.state.lineBreak && path !== null) {
      view.setState(newFile(projectId, path, next).state);
      return;
    }
    const change = textChange(view.state.doc.toString(), view.state.toText(next).toString());
    receiving = true;
    // Ein eigener Schritt im Verlauf: Strg+Z nimmt auch eine Änderung der KI zurück
    view.dispatch({ changes: change, annotations: isolateHistory.of("full") });
    receiving = false;
  };

  const syncFile = () => {
    const { currentId, activeFile } = useProjects.getState();
    if (currentId !== projectId || activeFile === null) return;
    const content = getProject(projectId)?.files[activeFile];
    if (content === undefined || isBinary(content)) return;
    if (activeFile !== path) {
      keep();
      path = activeFile;
      const file = opened.files.get(path) ?? newFile(projectId, path, content);
      text = file.text;
      view.setState(file.state);
      view.dispatch({
        effects: [
          options.reconfigure(currentOptions(projectId, path)),
          ...(file.scroll ? [file.scroll] : []),
        ],
      });
    }
    if (content !== text) receive(content);
  };

  const syncOptions = () => {
    if (path !== null)
      view.dispatch({ effects: options.reconfigure(currentOptions(projectId, path)) });
  };

  const syncJump = () => {
    const { jump } = useWorkspaceView.getState();
    if (!jump || jump.path !== path) return;
    setJump(null);
    const { doc } = view.state;
    const { from } = doc.line(Math.min(doc.lines, Math.max(1, Math.trunc(jump.line) || 1)));
    view.dispatch({
      selection: { anchor: from },
      effects: EditorView.scrollIntoView(from, { y: "center" }),
    });
    view.focus();
  };

  syncFile();
  // Erst im nächsten Bild: Dann steht fest, dass dieser Editor bleibt und den Fokus behält
  const firstJump = requestAnimationFrame(syncJump);
  const stops = [
    useProjects.subscribe(syncFile),
    useSettings.subscribe(syncOptions),
    useRun.subscribe((state, before) => {
      if (state.active !== before.active) syncOptions();
    }),
    useWorkspaceView.subscribe(syncJump),
  ];
  return () => {
    cancelAnimationFrame(firstJump);
    for (const stop of stops) stop();
    keep();
    view.destroy();
  };
}
