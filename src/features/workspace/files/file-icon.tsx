import {
  Braces,
  Coffee,
  File,
  FileCode,
  FileCog,
  FileImage,
  FileText,
  Hammer,
  type LucideIcon,
} from "lucide-react";
import { isImagePath } from "@/domain/project";

const ICONS: [RegExp, LucideIcon][] = [
  [/\.java$/i, Coffee],
  [/\.(json|mcmeta)$/i, Braces],
  [/\.(gradle|kts)$|pom\.xml$/i, Hammer],
  [/\.(ya?ml|toml|properties|cfg|conf)$/i, FileCog],
  [/\.(php|lua|mcfunction|xml|kt)$/i, FileCode],
  [/\.(md|txt|log)$/i, FileText],
];

export function FileIcon({ path, className }: { path: string; className?: string }) {
  const Icon = isImagePath(path)
    ? FileImage
    : (ICONS.find(([pattern]) => pattern.test(path))?.[1] ?? File);
  return <Icon aria-hidden className={className} />;
}
