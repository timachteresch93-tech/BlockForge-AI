import type { ReactNode } from "react";
import { cn } from "@/lib/utils";

/** Rahmen für scrollende Seiten mit Titel, Beschreibung und Aktionen. */
export function Page({
  title,
  description,
  actions,
  className,
  children,
}: {
  title?: ReactNode;
  description?: ReactNode;
  actions?: ReactNode;
  className?: string;
  children: ReactNode;
}) {
  return (
    <div className="h-full overflow-y-auto">
      <div className={cn("mx-auto w-full max-w-5xl px-8 py-8", className)}>
        {title && (
          <header className="mb-6 flex flex-wrap items-start justify-between gap-4">
            <div className="min-w-0">
              <h1 className="truncate font-semibold text-2xl tracking-tight">{title}</h1>
              {description && <p className="mt-1 text-muted-foreground text-sm">{description}</p>}
            </div>
            {actions && <div className="flex shrink-0 gap-2">{actions}</div>}
          </header>
        )}
        {children}
      </div>
    </div>
  );
}
