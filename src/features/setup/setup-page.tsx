import { useState } from "react";
import { inApp } from "@/lib/host";
import { cancelSetup, useAi } from "@/stores/ai";
import { BrowserNotice } from "./browser-notice";
import { ModelChoice } from "./model-choice";
import { SetupProgress } from "./setup-progress";

export function SetupPage() {
  const setup = useAi((s) => s.setup);
  const [paused, setPaused] = useState<string | null>(null);

  if (!inApp) return <BrowserNotice />;
  if (!setup) return <ModelChoice paused={paused} />;
  return (
    <SetupProgress
      job={setup}
      onPause={() => {
        setPaused(setup.model);
        cancelSetup();
      }}
    />
  );
}
