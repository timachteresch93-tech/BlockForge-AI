import { toast } from "sonner";
import { create } from "zustand";
import { uid } from "@/domain/format";
import { type Attachment, bytesToBase64, bytesToContent, isBinary } from "@/domain/project";
import { isIgnoredPath, MAX_ZIP_BYTES, readZip } from "@/domain/zip";

export type Draft = { text: string; attachments: Attachment[] };
const EMPTY_DRAFT: Draft = { text: "", attachments: [] };
export const MAX_ATTACHMENTS = 20;

/** Noch nicht gesendete Eingaben, je Projekt. */
const useComposer = create<{ drafts: Record<string, Draft> }>()(() => ({ drafts: {} }));

export const getDraft = (projectId: string) =>
  useComposer.getState().drafts[projectId] ?? EMPTY_DRAFT;
export const useDraft = (projectId: string | null) =>
  useComposer((s) => (projectId === null ? EMPTY_DRAFT : (s.drafts[projectId] ?? EMPTY_DRAFT)));

const patch = (projectId: string, change: (draft: Draft) => Partial<Draft>) =>
  useComposer.setState((s) => {
    const draft = s.drafts[projectId] ?? EMPTY_DRAFT;
    return { drafts: { ...s.drafts, [projectId]: { ...draft, ...change(draft) } } };
  });

export const setDraftText = (projectId: string, text: string) => patch(projectId, () => ({ text }));
/** Hängt Text an, damit schon Getipptes nicht verloren geht. */
export const appendDraftText = (projectId: string, text: string) =>
  patch(projectId, (d) => ({ text: d.text.trim() ? `${d.text.trimEnd()}\n\n${text}` : text }));
export const clearDraft = (projectId: string) => patch(projectId, () => EMPTY_DRAFT);
export const removeAttachment = (projectId: string, id: string) =>
  patch(projectId, (d) => ({ attachments: d.attachments.filter((a) => a.id !== id) }));
export const addTextAttachment = (projectId: string, name: string, content: string) =>
  patch(projectId, (d) => ({
    attachments: [...d.attachments, { id: uid(), name, type: "text", content }],
  }));

/** Verkleinert ein Bild für Vorschau und KI. Transparenz wird weiß. */
async function shrinkImage(file: File): Promise<{ thumb: string; data: string }> {
  const bitmap = await createImageBitmap(file).catch(() => {
    throw new Error("Bild nicht lesbar");
  });
  const render = (max: number) => {
    const scale = Math.min(1, max / Math.max(bitmap.width, bitmap.height));
    const canvas = document.createElement("canvas");
    canvas.width = Math.max(1, bitmap.width * scale);
    canvas.height = Math.max(1, bitmap.height * scale);
    const context = canvas.getContext("2d");
    if (!context) throw new Error("Bild nicht lesbar");
    context.fillStyle = "white";
    context.fillRect(0, 0, canvas.width, canvas.height);
    context.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
    return canvas.toDataURL("image/jpeg", 0.8);
  };
  const result = { thumb: render(280), data: render(1280).split(",")[1] ?? "" };
  bitmap.close();
  return result;
}

type Loaded = { attachments: Attachment[]; skipped: string[] };

async function loadFile(file: File): Promise<Loaded> {
  const name = file.webkitRelativePath || file.name || "bild.png";
  if (file.size > MAX_ZIP_BYTES) throw new Error("größer als 8 MB");
  const bytes = new Uint8Array(await file.arrayBuffer());
  if (/\.zip$/i.test(name)) {
    const { files, skipped } = readZip(bytes);
    const loaded: Loaded = { attachments: [], skipped };
    for (const [path, content] of Object.entries(files)) {
      if (isBinary(content)) loaded.skipped.push(path);
      else loaded.attachments.push({ id: uid(), name: path, type: "text", content });
    }
    return loaded;
  }
  if (file.type.startsWith("image/") && file.type !== "image/svg+xml") {
    const original = `base64:${bytesToBase64(bytes)}`;
    const image = await shrinkImage(file);
    return {
      attachments: [{ id: uid(), name, type: "image", original, ...image }],
      skipped: [],
    };
  }
  const content = bytesToContent(name, bytes);
  if (isBinary(content)) throw new Error("keine Textdatei");
  return { attachments: [{ id: uid(), name, type: "text", content }], skipped: [] };
}

/** Fügt Dateien, Bilder, Ordner oder ZIP-Inhalte als Anhänge hinzu. */
export async function attachFiles(projectId: string, files: Iterable<File>): Promise<void> {
  const skipped: string[] = [];
  for (const file of files) {
    // Build-Ausgaben und .git aus ganzen Ordnern gar nicht erst lesen
    if (file.webkitRelativePath && isIgnoredPath(file.webkitRelativePath)) continue;
    const name = file.name || "Datei";
    if (getDraft(projectId).attachments.length >= MAX_ATTACHMENTS) {
      skipped.push(`${name} (max. ${MAX_ATTACHMENTS} Anhänge)`);
      continue;
    }
    try {
      const loaded = await loadFile(file);
      const free = MAX_ATTACHMENTS - getDraft(projectId).attachments.length;
      patch(projectId, (d) => ({
        attachments: [...d.attachments, ...loaded.attachments.slice(0, free)],
      }));
      skipped.push(...loaded.skipped, ...loaded.attachments.slice(free).map((a) => a.name));
    } catch (error) {
      skipped.push(`${name} (${error instanceof Error ? error.message : String(error)})`);
    }
  }
  if (!skipped.length) return;
  const more = skipped.length > 3 ? ` und ${skipped.length - 3} weitere` : "";
  toast.info(`Übersprungen: ${skipped.slice(0, 3).join(", ")}${more}`);
}
