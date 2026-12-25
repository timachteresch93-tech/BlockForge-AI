import { useEffect, useState } from "react";
import {
  type PanelImperativeHandle,
  type PanelSize,
  useDefaultLayout,
  usePanelRef,
} from "react-resizable-panels";
import { ResizableHandle, ResizablePanel, ResizablePanelGroup } from "@/components/ui/resizable";
import type { Project } from "@/domain/project";
import { useRun } from "@/stores/run";
import { ChatPanel } from "./chat/chat-panel";
import { ConsolePanel } from "./console-panel";
import { FilePanel } from "./files/file-panel";
import { WorkspaceHeader } from "./header/workspace-header";
import { RightPanel } from "./right-panel";

const toggle = (panel: PanelImperativeHandle | null) =>
  panel?.isCollapsed() ? panel.expand() : panel?.collapse();

/** Eingeklappt ist eine Spalte 0 px breit, die Konsole nur noch ihre Kopfzeile hoch. */
function useCollapsible() {
  const ref = usePanelRef();
  const [collapsed, setCollapsed] = useState(false);
  return {
    ref,
    collapsed,
    toggle: () => toggle(ref.current),
    onResize: (_: PanelSize) => setCollapsed(ref.current?.isCollapsed() ?? false),
  };
}

export function WorkspaceLayout({ project }: { project: Project }) {
  const columns = useDefaultLayout({ id: "blockforge.workspace.columns" });
  const rows = useDefaultLayout({ id: "blockforge.workspace.rows" });
  const files = useCollapsible();
  const output = useCollapsible();

  // Beim Bauen und bei Fehlern gehört die Konsole ins Bild
  // Direkt am Store: Kurze Prüfungen sind vorbei, bevor React sie überhaupt zeichnet
  useEffect(() => {
    const isWorking = ({ projectId, view }: ReturnType<typeof useRun.getState>) =>
      projectId === project.id && view.consoleState !== "idle";
    const show = () => output.ref.current?.expand();
    if (useRun.getState().active && isWorking(useRun.getState())) show();
    return useRun.subscribe((state, before) => {
      if (state.view.consoleState !== before.view.consoleState && isWorking(state)) show();
    });
  }, [project.id, output.ref]);

  return (
    <div className="flex h-full flex-col">
      <WorkspaceHeader
        project={project}
        filesOpen={!files.collapsed}
        onToggleFiles={files.toggle}
      />
      <ResizablePanelGroup orientation="vertical" className="min-h-0 flex-1" {...rows}>
        <ResizablePanel id="main" minSize={200}>
          <ResizablePanelGroup {...columns}>
            <ResizablePanel
              id="files"
              panelRef={files.ref}
              onResize={files.onResize}
              collapsible
              defaultSize="19%"
              minSize={150}
              maxSize="35%"
              groupResizeBehavior="preserve-pixel-size"
            >
              <FilePanel projectId={project.id} />
            </ResizablePanel>
            <ResizableHandle aria-label="Breite der Dateiliste" />
            <ResizablePanel id="chat" defaultSize="41%" minSize={270}>
              <ChatPanel key={project.id} project={project} />
            </ResizablePanel>
            <ResizableHandle aria-label="Breite des Editors" />
            <ResizablePanel id="code" defaultSize="40%" minSize={270}>
              <RightPanel project={project} />
            </ResizablePanel>
          </ResizablePanelGroup>
        </ResizablePanel>
        <ResizableHandle aria-label="Höhe der Konsole" />
        <ResizablePanel
          id="console"
          panelRef={output.ref}
          onResize={output.onResize}
          collapsible
          collapsedSize="2.25rem"
          defaultSize="2.25rem"
          minSize={120}
          maxSize="60%"
          groupResizeBehavior="preserve-pixel-size"
        >
          <ConsolePanel project={project} open={!output.collapsed} onToggle={output.toggle} />
        </ResizablePanel>
      </ResizablePanelGroup>
    </div>
  );
}
