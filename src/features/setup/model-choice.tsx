import { useState } from "react";
import { Page } from "@/components/page";
import { RadioGroup } from "@/components/ui/radio-group";
import { GIB } from "@/domain/format";
import { DEFAULT_MODEL, findModel, MODELS, modelName, recommendedModel } from "@/domain/models";
import { activateModel, useAi, useAiReady } from "@/stores/ai";
import { useSettings } from "@/stores/settings";
import { AiNotice } from "./ai-notice";
import { ExtraModels } from "./extra-models";
import { ModelCard, type ModelState } from "./model-card";
import { PcInfo } from "./pc-info";
import { SetupAction } from "./setup-action";

export function ModelChoice({ paused }: { paused: string | null }) {
  const info = useAi((s) => s.info);
  const models = useAi((s) => s.models);
  const current = useSettings((s) => s.model);
  const withAi = useSettings((s) => s.aiMode === "ollama");
  const ready = useAiReady() && withAi;
  const [picked, setPicked] = useState(paused);

  const vram = info?.pc.vram;
  const recommended = vram === undefined ? undefined : recommendedModel(vram)?.id;
  const selected = picked ?? (ready ? current : (recommended ?? DEFAULT_MODEL));
  const stateOf = (id: string): ModelState => {
    if (!models.some((m) => m.name === id)) return "missing";
    return ready && id === current ? "active" : "loaded";
  };

  return (
    <Page
      title={ready ? "Deine KI ist bereit" : "Wähle deine KI"}
      description={
        ready
          ? `Aktiv ist ${modelName(current)}. Du kannst hier jederzeit wechseln.`
          : "Ein Klick genügt. Die KI läuft komplett auf deinem PC, ohne Konto und ohne laufende Kosten."
      }
    >
      {info && <PcInfo pc={info.pc} />}
      <AiNotice />
      <div className="@container">
        <RadioGroup
          aria-label="KI auswählen"
          value={selected}
          onValueChange={setPicked}
          className="@2xl:grid-cols-2"
        >
          {MODELS.map((model) => (
            <ModelCard
              key={model.id}
              model={model}
              state={stateOf(model.id)}
              recommended={model.id === recommended}
              tooBig={vram !== undefined && vram / GIB < model.vram}
              deletable={stateOf(model.id) === "loaded" && model.id !== current}
            />
          ))}
        </RadioGroup>
      </div>
      <ExtraModels
        models={models.filter((m) => !findModel(m.name))}
        active={ready ? current : null}
        onUse={(id) => {
          activateModel(id);
          setPicked(null);
        }}
      />
      <SetupAction
        model={selected}
        state={stateOf(selected)}
        ready={ready}
        paused={paused === selected}
      />
    </Page>
  );
}
