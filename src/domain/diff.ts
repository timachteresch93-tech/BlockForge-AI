import { type Files, isBinary } from "./project";

export type DiffLine = { kind: "same" | "add" | "remove"; text: string };
export type DiffRow = DiffLine | { kind: "gap" };
export type FileDiff = {
  path: string;
  binary: boolean;
  added: number;
  removed: number;
  /** Geänderte Zeilen mit je drei Zeilen Umgebung */
  rows: DiffRow[];
};

const CONTEXT_LINES = 3;
const toLines = (text: string) => (text === "" ? [] : text.split("\n"));
const mark = (lines: string[], kind: DiffLine["kind"]): DiffLine[] =>
  lines.map((text) => ({ kind, text }));

export function diffLines(before: string, after: string): DiffLine[] {
  const a = toLines(before);
  const b = toLines(after);
  let start = 0;
  let endA = a.length;
  let endB = b.length;
  while (start < endA && start < endB && a[start] === b[start]) start++;
  while (endA > start && endB > start && a[endA - 1] === b[endB - 1]) {
    endA--;
    endB--;
  }
  return [
    ...mark(a.slice(0, start), "same"),
    ...diffMiddle(a.slice(start, endA), b.slice(start, endB)),
    ...mark(a.slice(endA), "same"),
  ];
}

/** Längste gemeinsame Teilfolge, bei sehr großen Blöcken einfach alt gegen neu. */
function diffMiddle(a: string[], b: string[]): DiffLine[] {
  if (a.length * b.length > 4e6) return [...mark(a, "remove"), ...mark(b, "add")];
  const width = b.length + 1;
  const common = new Uint16Array((a.length + 1) * width);
  const at = (i: number, j: number) => common[i * width + j] ?? 0;
  for (let i = a.length - 1; i >= 0; i--)
    for (let j = b.length - 1; j >= 0; j--)
      common[i * width + j] =
        a[i] === b[j] ? at(i + 1, j + 1) + 1 : Math.max(at(i + 1, j), at(i, j + 1));

  const out: DiffLine[] = [];
  let i = 0;
  let j = 0;
  while (i < a.length || j < b.length) {
    const left = a[i];
    const right = b[j];
    if (left !== undefined && left === right) {
      out.push({ kind: "same", text: left });
      i++;
      j++;
    } else if (left !== undefined && (right === undefined || at(i + 1, j) >= at(i, j + 1))) {
      out.push({ kind: "remove", text: left });
      i++;
    } else if (right !== undefined) {
      out.push({ kind: "add", text: right });
      j++;
    }
  }
  return out;
}

function withGaps(lines: DiffLine[]): DiffRow[] {
  const keep = new Uint8Array(lines.length);
  lines.forEach((line, i) => {
    if (line.kind !== "same") keep.fill(1, Math.max(0, i - CONTEXT_LINES), i + CONTEXT_LINES + 1);
  });
  const rows: DiffRow[] = [];
  lines.forEach((line, i) => {
    if (keep[i]) rows.push(line);
    else if (rows.at(-1)?.kind !== "gap") rows.push({ kind: "gap" });
  });
  return rows;
}

/** Unterschiede zwischen zwei Ständen, optional nur für eine Datei. */
export function diffFiles(before: Files, after: Files, only?: string): FileDiff[] {
  const paths = [...new Set([...Object.keys(before), ...Object.keys(after)])];
  return paths
    .filter((path) => (!only || path === only) && before[path] !== after[path])
    .map((path) => {
      const a = before[path] ?? "";
      const b = after[path] ?? "";
      if (isBinary(a) || isBinary(b)) return { path, binary: true, added: 0, removed: 0, rows: [] };
      const lines = diffLines(a, b);
      return {
        path,
        binary: false,
        added: lines.filter((l) => l.kind === "add").length,
        removed: lines.filter((l) => l.kind === "remove").length,
        rows: withGaps(lines),
      };
    });
}
