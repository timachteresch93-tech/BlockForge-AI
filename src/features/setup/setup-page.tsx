import { usesClaude } from "@/domain/claude";
import { findModel } from "@/domain/models";
import { inApp } from "@/lib/host";
import { cancelSetup, useAi } from "@/stores/ai";
import { useSettings } from "@/stores/settings";
import { BrowserNotice } from "./browser-notice";
import { ClaudeSetup } from "./claude-setup";
import { ModelChoice } from "./model-choice";
import { SetupProgress } from "./setup-progress";

export function SetupPage() {
  const setup = useAi((s) => s.setup);
  const claude = useSettings(usesClaude);
  const unfinished = useSettings((s) => s.setupModel);

  if (!inApp) return <BrowserNotice />;
  if (claude) return <ClaudeSetup />;
  if (!setup) return <ModelChoice paused={findModel(unfinished) ? unfinished : null} />;
  return <SetupProgress job={setup} onPause={cancelSetup} />;
}
