import { Link } from "@tanstack/react-router";
import { ArrowRight } from "lucide-react";
import { Page } from "@/components/page";
import { Button } from "@/components/ui/button";
import { claudeName } from "@/domain/claude-models";
import { ClaudeSection } from "@/features/settings/claude-section";
import { setEngine, useAi } from "@/stores/ai";
import { useSettings } from "@/stores/settings";

/** Seite „KI einrichten“, wenn Claude ausgewählt ist. */
export function ClaudeSetup() {
  const ready = useAi((s) => s.reachable);
  const message = useAi((s) => s.message);
  const model = useSettings((s) => s.claudeModel);
  return (
    <Page
      title={ready ? "Claude ist bereit" : "Claude einrichten"}
      description={
        ready
          ? `Aktiv ist ${claudeName(model)}. Claude kann bauen, testen und Minecraft bedienen.`
          : message
      }
    >
      <ClaudeSection />
      <div className="mt-4 flex flex-wrap justify-end gap-2">
        <Button variant="ghost" onClick={() => void setEngine("eigen")}>
          Lieber eine KI auf meinem PC
        </Button>
        {ready && (
          <Button asChild>
            <Link to="/">
              Los geht’s
              <ArrowRight />
            </Link>
          </Button>
        )}
      </div>
    </Page>
  );
}
