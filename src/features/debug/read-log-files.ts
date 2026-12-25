export const MAX_LOG_BYTES = 5e6;

/** Liest Textdateien. Zu große und binäre Dateien landen mit Grund in `problems`. */
export async function readLogFiles(files: File[]): Promise<{ text: string; problems: string[] }> {
  const parts: string[] = [];
  const problems: string[] = [];
  for (const file of files) {
    if (file.size > MAX_LOG_BYTES) {
      problems.push(`${file.name} ist größer als 5 MB`);
      continue;
    }
    const text = await file.text();
    if (text.includes("\0") || text.includes("\uFFFD\uFFFD"))
      problems.push(`${file.name} ist keine Textdatei`);
    else parts.push(text);
  }
  return { text: parts.join("\n"), problems };
}
