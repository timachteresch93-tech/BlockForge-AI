import { HighlightStyle } from "@codemirror/language";
import { EditorView } from "@codemirror/view";
import { tags as t } from "@lezer/highlight";

/** Farben nur aus den CSS-Variablen der App, damit hell, dunkel und Kontrast von selbst passen. */
export const editorTheme = EditorView.theme({
  "&": { height: "100%", color: "var(--foreground)", backgroundColor: "transparent" },
  "&.cm-focused": { outline: "none" },
  ".cm-scroller": {
    fontFamily: "var(--font-mono)",
    lineHeight: "1.6",
    scrollbarWidth: "thin",
  },
  ".cm-content": { padding: "0.5rem 0", caretColor: "var(--foreground)" },
  ".cm-line": { padding: "0 0.75rem 0 0.375rem" },
  ".cm-cursor": { borderLeftColor: "var(--foreground)" },
  ".cm-gutters": {
    backgroundColor: "var(--background)",
    color: "color-mix(in oklab, var(--muted-foreground) 65%, transparent)",
    border: "none",
  },
  ".cm-activeLine": {
    backgroundColor: "color-mix(in oklab, var(--foreground) 4%, transparent)",
  },
  ".cm-activeLineGutter": { backgroundColor: "transparent", color: "var(--foreground)" },
  "&.cm-focused > .cm-scroller > .cm-selectionLayer .cm-selectionBackground, .cm-selectionBackground":
    { backgroundColor: "color-mix(in oklab, var(--primary) 26%, transparent)" },
  ".cm-selectionMatch": {
    backgroundColor: "color-mix(in oklab, var(--primary) 14%, transparent)",
  },
  "&.cm-focused .cm-matchingBracket": {
    backgroundColor: "color-mix(in oklab, var(--primary) 22%, transparent)",
  },
  "&.cm-focused .cm-nonmatchingBracket": {
    backgroundColor: "color-mix(in oklab, var(--destructive) 25%, transparent)",
  },
  ".cm-foldPlaceholder": {
    backgroundColor: "var(--muted)",
    color: "var(--muted-foreground)",
    border: "none",
    padding: "0 0.375rem",
  },
  ".cm-searchMatch": {
    backgroundColor: "color-mix(in oklab, var(--warning) 30%, transparent)",
  },
  ".cm-searchMatch-selected": {
    backgroundColor: "color-mix(in oklab, var(--warning) 60%, transparent)",
  },
  ".cm-panels": { backgroundColor: "var(--card)", color: "var(--foreground)" },
  ".cm-panels-bottom": { borderTop: "1px solid var(--border)" },
  ".cm-panel.cm-search": {
    padding: "0.5rem 2rem 0.5rem 0.5rem",
    fontFamily: "var(--font-sans)",
    fontSize: "0.8125rem",
  },
  ".cm-panel.cm-search label": { fontSize: "inherit" },
  ".cm-panel.cm-search [name=close]": { fontSize: "1.25rem", right: "0.5rem", top: "0.25rem" },
  ".cm-textfield": {
    fontSize: "inherit",
    border: "1px solid var(--input)",
    borderRadius: "var(--radius-sm)",
    backgroundColor: "var(--background)",
    padding: "0.25rem 0.5rem",
  },
  ".cm-button": {
    fontSize: "inherit",
    border: "1px solid var(--border)",
    borderRadius: "var(--radius-sm)",
    backgroundImage: "none",
    backgroundColor: "var(--secondary)",
    color: "var(--secondary-foreground)",
    padding: "0.25rem 0.5rem",
    "&:active": { backgroundImage: "none", backgroundColor: "var(--accent)" },
  },
  ".cm-tooltip": {
    border: "1px solid var(--border)",
    borderRadius: "var(--radius-md)",
    backgroundColor: "var(--popover)",
    color: "var(--popover-foreground)",
    overflow: "hidden",
  },
  ".cm-tooltip.cm-tooltip-autocomplete > ul > li": { padding: "0.125rem 0.5rem" },
  ".cm-tooltip-autocomplete ul li[aria-selected]": {
    backgroundColor: "var(--accent)",
    color: "var(--accent-foreground)",
  },
});

export const hiddenLineNumbers = EditorView.theme({
  ".cm-gutter.cm-lineNumbers": { display: "none !important" },
});

/** Verwandte Farbe zu einer Variablen: gleiche Helligkeit, anderer Farbton. */
const shifted = (degrees: number) => `oklch(from var(--success) l c calc(h + ${degrees}))`;
const GREEN = "var(--success)";
const AMBER = "var(--warning)";
const BLUE = shifted(95);
const VIOLET = shifted(140);
const CYAN = shifted(50);

export const highlightStyle = HighlightStyle.define([
  { tag: [t.keyword, t.modifier, t.self, t.null, t.bool, t.atom], color: VIOLET },
  { tag: [t.string, t.special(t.string), t.regexp], color: GREEN },
  { tag: [t.number, t.escape, t.annotation, t.meta], color: AMBER },
  { tag: [t.typeName, t.className, t.namespace, t.standard(t.typeName)], color: CYAN },
  {
    tag: [
      t.propertyName,
      t.definition(t.propertyName),
      t.attributeName,
      t.function(t.variableName),
      t.function(t.definition(t.variableName)),
    ],
    color: BLUE,
  },
  { tag: [t.comment, t.docComment], color: "var(--muted-foreground)", fontStyle: "italic" },
  { tag: [t.punctuation, t.separator, t.operator], color: "var(--muted-foreground)" },
  { tag: t.invalid, color: "var(--destructive)" },
]);
/** Ohne Einfärbung bleibt alles in der Textfarbe. */
export const plainStyle = HighlightStyle.define([]);
