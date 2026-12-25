import { getCurrentWindow } from "@tauri-apps/api/window";
import { Copy, Minus, Search, Square, X } from "lucide-react";
import { type ReactNode, useEffect, useState } from "react";
import icon from "@/assets/icon.png";
import { Button } from "@/components/ui/button";
import { Kbd } from "@/components/ui/kbd";
import { SidebarTrigger } from "@/components/ui/sidebar";
import { inApp } from "@/lib/host";
import { cn } from "@/lib/utils";

export function TitleBar({ onSearch }: { onSearch: () => void }) {
  return (
    <header
      data-tauri-drag-region
      className="flex h-11 shrink-0 items-center justify-between border-b bg-sidebar pl-2"
    >
      <div data-tauri-drag-region className="flex w-1/3 items-center gap-2">
        <SidebarTrigger aria-label="Seitenleiste ein- oder ausklappen" />
        <img src={icon} alt="" className="pointer-events-none size-5" />
        <span className="pointer-events-none font-semibold text-sm tracking-tight">
          BlockForge <span className="text-primary">AI</span>
        </span>
      </div>
      <Button
        variant="outline"
        size="sm"
        className="w-full max-w-72 justify-start font-normal text-muted-foreground"
        onClick={onSearch}
      >
        <Search />
        Suchen
        <Kbd className="ml-auto">Strg K</Kbd>
      </Button>
      <div data-tauri-drag-region className="flex h-full w-1/3 justify-end">
        {inApp && <WindowControls />}
      </div>
    </header>
  );
}

function WindowControls() {
  const [maximized, setMaximized] = useState(false);

  useEffect(() => {
    const win = getCurrentWindow();
    const sync = () => void win.isMaximized().then(setMaximized);
    sync();
    const unlisten = win.onResized(sync);
    return () => void unlisten.then((stop) => stop());
  }, []);

  return (
    <>
      <WindowButton label="Minimieren" onClick={() => void getCurrentWindow().minimize()}>
        <Minus />
      </WindowButton>
      <WindowButton
        label={maximized ? "Verkleinern" : "Maximieren"}
        onClick={() => void getCurrentWindow().toggleMaximize()}
      >
        {maximized ? <Copy className="-scale-x-100" /> : <Square />}
      </WindowButton>
      <WindowButton
        label="Schließen"
        className="hover:bg-destructive hover:text-white"
        onClick={() => void getCurrentWindow().close()}
      >
        <X />
      </WindowButton>
    </>
  );
}

function WindowButton({
  label,
  className,
  onClick,
  children,
}: {
  label: string;
  className?: string;
  onClick: () => void;
  children: ReactNode;
}) {
  return (
    <button
      type="button"
      aria-label={label}
      onClick={onClick}
      className={cn(
        "flex h-full w-11 items-center justify-center text-muted-foreground transition-colors hover:bg-accent hover:text-foreground [&_svg]:size-3.5",
        className,
      )}
    >
      {children}
    </button>
  );
}
