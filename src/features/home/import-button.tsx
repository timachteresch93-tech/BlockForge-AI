import { FolderArchive } from "lucide-react";
import { type ComponentProps, useRef } from "react";
import { Button } from "@/components/ui/button";
import { useImportProject } from "./use-import-project";

export function ImportButton(props: Pick<ComponentProps<typeof Button>, "variant" | "size">) {
  const input = useRef<HTMLInputElement>(null);
  const importProject = useImportProject();

  return (
    <>
      <Button type="button" {...props} onClick={() => input.current?.click()}>
        <FolderArchive />
        ZIP öffnen
      </Button>
      <input
        ref={input}
        type="file"
        accept=".zip"
        hidden
        aria-label="ZIP-Projekt auswählen"
        onChange={(event) => {
          const [file] = event.target.files ?? [];
          // Zurücksetzen, damit dieselbe Datei erneut gewählt werden kann
          event.target.value = "";
          if (file) void importProject(file);
        }}
      />
    </>
  );
}
