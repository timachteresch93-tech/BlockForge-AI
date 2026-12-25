import { FileArchive, FileText, FolderOpen, ImagePlus, type LucideIcon, Plus } from "lucide-react";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { InputGroupButton } from "@/components/ui/input-group";
import { attachFiles } from "@/stores/composer";

type Source = { label: string; icon: LucideIcon; accept?: string; folder?: boolean };
const SOURCES: Source[] = [
  { label: "Bild", icon: ImagePlus, accept: "image/png,image/jpeg,image/webp,image/gif" },
  { label: "Datei", icon: FileText },
  { label: "Ordner", icon: FolderOpen, folder: true },
  { label: "ZIP-Archiv", icon: FileArchive, accept: ".zip" },
];

function pickFiles(projectId: string, { accept = "", folder = false }: Source) {
  const input = document.createElement("input");
  input.type = "file";
  input.accept = accept;
  input.multiple = true;
  input.webkitdirectory = folder;
  input.onchange = () => void attachFiles(projectId, [...(input.files ?? [])]);
  input.click();
}

export function AttachMenu({ projectId }: { projectId: string }) {
  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <InputGroupButton size="icon-sm" aria-label="Anhängen" title="Anhängen">
          <Plus />
        </InputGroupButton>
      </DropdownMenuTrigger>
      <DropdownMenuContent side="top" className="w-44">
        {SOURCES.map((source) => (
          <DropdownMenuItem key={source.label} onSelect={() => pickFiles(projectId, source)}>
            <source.icon />
            {source.label}
          </DropdownMenuItem>
        ))}
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
