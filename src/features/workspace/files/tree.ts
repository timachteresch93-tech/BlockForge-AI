export type TreeRow = {
  /** Voller Pfad, bei Ordnern ohne Schrägstrich am Ende */
  path: string;
  /** Angezeigter Name. Ordner mit nur einem Unterordner stehen zusammen in einer Zeile. */
  label: string;
  depth: number;
  folder: boolean;
};

type Folder = { folders: Map<string, Folder>; files: string[] };
const newFolder = (): Folder => ({ folders: new Map(), files: [] });
const byName = (a: string, b: string) => a.localeCompare(b, "de", { numeric: true });

function toFolders(paths: string[]): Folder {
  const root = newFolder();
  for (const path of paths) {
    const parts = path.split("/");
    const name = parts.pop() ?? path;
    let folder = root;
    for (const part of parts) {
      let next = folder.folders.get(part);
      if (!next) {
        next = newFolder();
        folder.folders.set(part, next);
      }
      folder = next;
    }
    folder.files.push(name);
  }
  return root;
}

/** Sichtbare Zeilen des Dateibaums, Ordner zuerst. */
export function treeRows(paths: string[], collapsed: ReadonlySet<string>): TreeRow[] {
  const rows: TreeRow[] = [];
  const visit = (folder: Folder, parent: string, depth: number) => {
    for (const name of [...folder.folders.keys()].sort(byName)) {
      let label = name;
      let inner = folder.folders.get(name) ?? newFolder();
      while (!inner.files.length && inner.folders.size === 1) {
        for (const [next, child] of inner.folders) {
          label += `/${next}`;
          inner = child;
        }
      }
      const path = parent + label;
      rows.push({ path, label, depth, folder: true });
      if (!collapsed.has(path)) visit(inner, `${path}/`, depth + 1);
    }
    for (const name of folder.files.sort(byName))
      rows.push({ path: parent + name, label: name, depth, folder: false });
  };
  visit(toFolders(paths), "", 0);
  return rows;
}
