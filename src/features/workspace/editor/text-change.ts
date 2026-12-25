/** Kleinste zusammenhängende Änderung von `before` zu `after`, damit der Cursor stehen bleibt. */
export function textChange(before: string, after: string) {
  const max = Math.min(before.length, after.length);
  let from = 0;
  while (from < max && before[from] === after[from]) from++;
  let end = 0;
  while (end < max - from && before.at(-1 - end) === after.at(-1 - end)) end++;
  return { from, to: before.length - end, insert: after.slice(from, after.length - end) };
}

/** Nur durchgehende Windows-Zeilenenden bleiben erhalten, gemischte vereinheitlicht der Editor. */
export const lineBreakOf = (text: string) =>
  text.includes("\r\n") && !/(^|[^\r])\n/.test(text) ? "\r\n" : "\n";
