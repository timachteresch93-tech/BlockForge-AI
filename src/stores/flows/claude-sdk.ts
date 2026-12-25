import { createAnthropic } from "@ai-sdk/anthropic";
import {
  APICallError,
  dynamicTool,
  isStepCount,
  jsonSchema,
  type ModelMessage,
  RetryError,
  streamText,
  type ToolSet,
} from "ai";
import { type Content, explainApiError, explainFinish, requestCost } from "@/domain/claude";
import { claudeFetch } from "@/lib/claude-fetch";
import { type AgentOutput, type AgentTool, host, toHostError } from "@/lib/host";
import { abortError } from "../abort";

// Den echten Schlüssel ergänzt erst Rust
const anthropic = createAnthropic({ apiKey: "in-rust", fetch: claudeFetch });

/** Bremse gegen Endlosschleifen, zusätzlich zur Kostengrenze */
const MAX_STEPS = 150;
const MAX_OUTPUT_TOKENS = 32_000;

export type AgentEvents = {
  onText: (text: string) => void;
  onTool: (name: string, input: unknown) => void;
};

function toTools(definitions: AgentTool[]): ToolSet {
  const entries = definitions.map(({ name, description, inputSchema }) => [
    name,
    dynamicTool({
      description,
      inputSchema: jsonSchema(inputSchema),
      execute: async (input): Promise<AgentOutput> => {
        try {
          return await host.agentCall(name, input);
        } catch (error) {
          const { cancelled, message } = toHostError(error);
          throw cancelled ? abortError() : new Error(message);
        }
      },
      toModelOutput: ({ output }) => {
        const { text, image } = output as AgentOutput;
        const parts = [{ type: "text" as const, text }];
        if (!image) return { type: "content", value: parts };
        const data = { type: "data" as const, data: image };
        return {
          type: "content",
          value: [...parts, { type: "file", mediaType: "image/png", data }],
        };
      },
    }),
  ]);
  return Object.fromEntries(entries);
}

function explain(error: unknown): Error {
  const cause = RetryError.isInstance(error) ? error.lastError : error;
  if (APICallError.isInstance(cause))
    return new Error(
      cause.statusCode === undefined
        ? toHostError(cause.cause ?? cause).message
        : explainApiError(cause.statusCode, cause.responseBody ?? ""),
    );
  return cause instanceof Error ? cause : new Error(String(cause));
}

/** Lässt Claude über die API mit den Werkzeugen von BlockForge arbeiten. Liefert die Kosten. */
export async function runWithSdk({
  model,
  system,
  history,
  content,
  budget,
  signal,
  onText,
  onTool,
}: AgentEvents & {
  model: string;
  system: string;
  history: { role: "user" | "assistant"; text: string }[];
  content: Content[];
  /** Dollar */
  budget: number;
  signal: AbortSignal;
}): Promise<{ cost: number; note: string | null }> {
  let cost = 0;
  let finish = "";
  const messages: ModelMessage[] = [
    ...history.map(({ role, text }) => ({ role, content: text })),
    {
      role: "user",
      content: content.map((part) =>
        part.type === "text"
          ? part
          : {
              type: "file" as const,
              mediaType: "image/jpeg",
              data: { type: "data" as const, data: part.data },
            },
      ),
    },
  ];
  const { stream } = streamText({
    model: anthropic(model),
    instructions: system,
    messages,
    tools: toTools(await host.agentTools()),
    maxOutputTokens: MAX_OUTPUT_TOKENS,
    stopWhen: [isStepCount(MAX_STEPS), () => cost >= budget],
    abortSignal: signal,
    providerOptions: {
      anthropic: {
        effort: "medium",
        // Ein Klick nach dem anderen, Werkzeuge bauen aufeinander auf
        disableParallelToolUse: true,
        cacheControl: { type: "ephemeral" },
      },
    },
    onError: () => {},
  });
  for await (const part of stream) {
    if (part.type === "text-start") onText("\n\n");
    else if (part.type === "text-delta") onText(part.text);
    else if (part.type === "tool-call") onTool(part.toolName, part.input);
    else if (part.type === "abort") throw abortError();
    else if (part.type === "error") throw signal.aborted ? abortError() : explain(part.error);
    else if (part.type === "finish-step") {
      const { inputTokenDetails: input, outputTokens } = part.usage;
      cost += requestCost(model, {
        input: input.noCacheTokens ?? part.usage.inputTokens ?? 0,
        cacheRead: input.cacheReadTokens ?? 0,
        cacheWrite: input.cacheWriteTokens ?? 0,
        output: outputTokens ?? 0,
      });
      finish = part.finishReason;
    }
  }
  if (signal.aborted) throw abortError();
  const stopped =
    finish === "tool-calls"
      ? cost >= budget
        ? "Angehalten: Die Kostengrenze für eine Aufgabe ist erreicht. Schreibe „Mach weiter“ oder erhöhe sie unter „Einstellungen › KI“."
        : "Angehalten: Claude hat sehr viele Schritte gebraucht. Schreibe „Mach weiter“, wenn das so passt."
      : null;
  return { cost, note: stopped ?? explainFinish(finish) };
}
