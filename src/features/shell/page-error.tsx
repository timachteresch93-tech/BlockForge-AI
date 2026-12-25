import { OctagonX } from "lucide-react";
import type { FallbackProps } from "react-error-boundary";
import { Button } from "@/components/ui/button";
import {
  Empty,
  EmptyContent,
  EmptyDescription,
  EmptyHeader,
  EmptyMedia,
  EmptyTitle,
} from "@/components/ui/empty";

export function PageError({ error, resetErrorBoundary }: FallbackProps) {
  return (
    <Empty className="h-full">
      <EmptyHeader>
        <EmptyMedia variant="icon">
          <OctagonX className="text-destructive" />
        </EmptyMedia>
        <EmptyTitle>Diese Seite hat einen Fehler</EmptyTitle>
        <EmptyDescription data-selectable>
          {error instanceof Error ? error.message : String(error)}
        </EmptyDescription>
      </EmptyHeader>
      <EmptyContent>
        <Button onClick={resetErrorBoundary}>Erneut versuchen</Button>
      </EmptyContent>
    </Empty>
  );
}
