import { Link } from "@tanstack/react-router";
import { FolderPlus, Plus } from "lucide-react";
import { Button } from "@/components/ui/button";
import {
  Empty,
  EmptyContent,
  EmptyDescription,
  EmptyHeader,
  EmptyMedia,
  EmptyTitle,
} from "@/components/ui/empty";

/** Leerzustand für Seiten, die ein geöffnetes Projekt brauchen. */
export function NoProject() {
  return (
    <Empty className="h-full">
      <EmptyHeader>
        <EmptyMedia variant="icon">
          <FolderPlus />
        </EmptyMedia>
        <EmptyTitle>Noch kein Projekt geöffnet</EmptyTitle>
        <EmptyDescription>
          Lege ein Projekt an, dann kannst du es hier bearbeiten, bauen und testen.
        </EmptyDescription>
      </EmptyHeader>
      <EmptyContent>
        <Button asChild>
          <Link to="/new">
            <Plus />
            Neues Projekt
          </Link>
        </Button>
      </EmptyContent>
    </Empty>
  );
}
