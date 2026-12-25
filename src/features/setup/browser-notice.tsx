import { Link } from "@tanstack/react-router";
import { AppWindow } from "lucide-react";
import { Button } from "@/components/ui/button";
import {
  Empty,
  EmptyContent,
  EmptyDescription,
  EmptyHeader,
  EmptyMedia,
  EmptyTitle,
} from "@/components/ui/empty";
import { disableAi } from "@/stores/ai";

export function BrowserNotice() {
  return (
    <Empty className="h-full">
      <EmptyHeader>
        <EmptyMedia variant="icon">
          <AppWindow />
        </EmptyMedia>
        <EmptyTitle>Die KI gibt es nur in der Windows-App</EmptyTitle>
        <EmptyDescription>
          Du nutzt gerade die Browser-Version. Starte „BlockForge AI“ auf deinem PC, dort ist die KI
          mit einem Klick eingerichtet. Hier kannst du mit festen Vorlagen arbeiten.
        </EmptyDescription>
      </EmptyHeader>
      <EmptyContent>
        <Button asChild>
          <Link to="/" onClick={disableAi}>
            Nur mit Vorlagen arbeiten
          </Link>
        </Button>
      </EmptyContent>
    </Empty>
  );
}
