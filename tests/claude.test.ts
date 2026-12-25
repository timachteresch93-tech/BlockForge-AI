import { beforeEach, describe, expect, test } from "bun:test";
import {
  agentPrompt,
  chatHistory,
  clientPlan,
  explainApiError,
  formatCost,
  readCliEvent,
  requestCost,
} from "@/domain/claude";
import { parseBackup } from "@/domain/db";
import { DEFAULT_SETTINGS } from "@/domain/settings";
import { connectAi, describeAi, isAiReady, setEngine, useAi } from "@/stores/ai";
import { getBanner } from "@/stores/banner";
import { getDraft, setDraftText } from "@/stores/composer";
import { useDialogs } from "@/stores/dialogs";
import { sendMessage } from "@/stores/flows/chat";
import { wipeData } from "@/stores/persistence";
import { createProject, getCurrentProject } from "@/stores/projects";
import { stopRun } from "@/stores/run";
import { getSettings, setSetting } from "@/stores/settings";
import { fake, resetHost } from "./host-mock";

const until = async (ready: () => unknown) => {
  for (let i = 0; i < 400 && !ready(); i++) await Bun.sleep(5);
  if (!ready()) throw new Error("Zeit abgelaufen");
};
const answerDialog = async (value: boolean) => {
  await until(() => useDialogs.getState().queue.length);
  const [dialog] = useDialogs.getState().queue;
  if (dialog?.kind === "confirm") dialog.answer(value);
};
const lastMessage = () => getCurrentProject()?.chat.at(-1);
const type = (text: string) => setDraftText(getCurrentProject()?.id ?? "", text);

const sse = (...events: object[]) =>
  events.map((e) => `event: ${Reflect.get(e, "type")}\ndata: ${JSON.stringify(e)}\n\n`).join("");
const usage = { input_tokens: 1000, output_tokens: 1 };
const reply = (block: object, delta: object, stop_reason: string) =>
  sse(
    {
      type: "message_start",
      message: {
        id: "m",
        type: "message",
        role: "assistant",
        model: "claude-sonnet-5-6",
        content: [],
        stop_reason: null,
        stop_sequence: null,
        usage,
      },
    },
    { type: "content_block_start", index: 0, content_block: block },
    { type: "content_block_delta", index: 0, delta },
    { type: "content_block_stop", index: 0 },
    {
      type: "message_delta",
      delta: { stop_reason, stop_sequence: null },
      usage: { output_tokens: 100 },
    },
    { type: "message_stop" },
  );
const say = (text: string) =>
  reply({ type: "text", text: "" }, { type: "text_delta", text }, "end_turn");
const use = (name: string, input: object) =>
  reply(
    { type: "tool_use", id: `t_${name}`, name, input: {} },
    { type: "input_json_delta", partial_json: JSON.stringify(input) },
    "tool_use",
  );
/** Claude API, die nacheinander die gegebenen Antworten liefert */
const api = (...answers: string[]) => {
  const requests: { messages: { role: string; content: unknown }[]; [key: string]: unknown }[] = [];
  fake.claudeMessages = async (_id, body, _beta, onPart) => {
    const text = answers[requests.length] ?? say("Ende");
    requests.push(JSON.parse(body));
    onPart({ type: "head", status: 200, contentType: "text/event-stream", retryAfter: null });
    onPart({ type: "data", text: text.slice(0, 50) });
    onPart({ type: "data", text: text.slice(50) });
    onPart({ type: "end" });
  };
  return requests;
};

beforeEach(async () => {
  resetHost();
  await stopRun();
  await wipeData();
  setSetting("claudeConsent", true);
  createProject({ name: "Test", sw: "Paper", ver: "26.3" });
  fake.agentFiles = async () => ({ ...getCurrentProject()?.files });
});

describe("API mit AI SDK", () => {
  beforeEach(() => setEngine("claude-api").then(connectAi));

  test("benutzt Werkzeuge, zeigt Claude das Bild und übernimmt Dateien", async () => {
    const calls: unknown[] = [];
    let ended = false;
    fake.agentTools = async () => [
      { name: "screenshot", description: "Bild", inputSchema: { type: "object", properties: {} } },
    ];
    fake.agentCall = async (name, args) => {
      calls.push([name, args]);
      return { text: "854x480", image: "iVBORw0KGgo=" };
    };
    fake.agentFiles = async () => ({ ...getCurrentProject()?.files, "neu.txt": "hallo" });
    fake.agentEnd = async () => {
      ended = true;
    };
    const requests = api(use("screenshot", { target: "minecraft" }), say("Alles **fertig**."));
    type("Teste es");
    await sendMessage();

    expect(calls).toEqual([["screenshot", { target: "minecraft" }]]);
    expect(requests).toHaveLength(2);
    expect(requests[0]?.model).toBe("claude-sonnet-5-6");
    expect(JSON.stringify(requests[0])).toContain('"cache_control"');
    expect(JSON.stringify(requests[0])).not.toContain('"thinking":{"type":"disabled"');
    expect(JSON.stringify(requests[1]?.messages.at(-1))).toContain("iVBORw0KGgo=");
    expect(getCurrentProject()?.files["neu.txt"]).toBe("hallo");
    expect(lastMessage()?.text).toContain("Alles **fertig**.");
    expect(lastMessage()?.text).toContain("Diese Aufgabe:");
    expect(lastMessage()?.changed).toEqual(["neu.txt"]);
    expect(ended).toBe(true);
  });

  test("hält an der Kostengrenze an", async () => {
    setSetting("claudeBudget", 1);
    fake.agentTools = async () => [
      { name: "build_project", description: "Bauen", inputSchema: { type: "object" } },
    ];
    const expensive = use("build_project", {}).replaceAll(
      '"input_tokens":1000',
      '"input_tokens":600000',
    );
    const requests = api(expensive, expensive, expensive);
    type("Los");
    await sendMessage();
    expect(requests).toHaveLength(1);
    expect(lastMessage()?.text).toContain("Kostengrenze");
  });

  test("falscher Schlüssel ergibt eine verständliche Meldung", async () => {
    fake.claudeMessages = async (_id, _body, _beta, onPart) => {
      onPart({ type: "head", status: 401, contentType: "application/json", retryAfter: null });
      const error = { type: "authentication_error", message: "invalid x-api-key" };
      onPart({ type: "data", text: JSON.stringify({ type: "error", error }) });
      onPart({ type: "end" });
    };
    type("Los");
    await sendMessage();
    expect(lastMessage()?.text).toContain("API-Schlüssel wird nicht angenommen");
  });

  test("Stoppen behält, was Claude schon geändert hat", async () => {
    let cancelled = false;
    let fail: (error: unknown) => void = () => {};
    fake.claudeMessages = (_id, _body, _beta, onPart) => {
      onPart({ type: "head", status: 200, contentType: "text/event-stream", retryAfter: null });
      return new Promise((_, reject) => {
        fail = reject;
      });
    };
    fake.cancelAiRequest = async () => fail({ cancelled: true, message: "abgebrochen" });
    fake.agentCancel = async () => {
      cancelled = true;
    };
    fake.agentFiles = async () => ({ "halb.txt": "x" });
    type("Los");
    const sending = sendMessage();
    await Bun.sleep(50);
    await stopRun();
    await sending;
    expect(cancelled).toBe(true);
    expect(getCurrentProject()?.files).toEqual({ "halb.txt": "x" });
    expect(lastMessage()?.text).toBe("Gestoppt.");
  });
});

test("Claude Code setzt die Sitzung fort und meldet Fehler", async () => {
  await setEngine("claude-cli");
  await connectAi();
  const sessions: (string | null)[] = [];
  let ok = true;
  fake.claudeCliChat = async ({ session }, onEvent) => {
    sessions.push(session);
    onEvent({ type: "system", subtype: "init", session_id: "s1" });
    onEvent({
      type: "stream_event",
      event: { type: "content_block_delta", delta: { type: "text_delta", text: "Hallo" } },
    });
    onEvent(
      ok
        ? { type: "result", subtype: "success", is_error: false, total_cost_usd: 0.1 }
        : { type: "result", subtype: "success", is_error: true, result: "Not logged in" },
    );
  };
  for (const good of [true, false, true]) {
    ok = good;
    type("Los");
    await sendMessage();
    expect(lastMessage()?.text).toContain(good ? "Hallo" : "nicht angemeldet");
    // Mit Abo wäre eine Kostenangabe irreführend
    expect(lastMessage()?.text).not.toContain("$");
  }
  expect(sessions).toEqual([null, "s1", null]);
});

test("Claude braucht eine Zustimmung und einen Schlüssel", async () => {
  setSetting("claudeConsent", false);
  const refused = setEngine("claude-api");
  await answerDialog(false);
  await refused;
  expect(getSettings().engine).toBe("eigen");

  fake.hasClaudeKey = async () => false;
  const accepted = setEngine("claude-api");
  await answerDialog(true);
  await accepted;
  await connectAi();
  expect(isAiReady()).toBe(false);
  expect(describeAi(useAi.getState(), getSettings()).tone).toBe("missing");
  type("Los");
  await sendMessage();
  expect(getDraft(getCurrentProject()?.id ?? "").text).toBe("Los");
  expect(getBanner()?.text).toContain("API-Schlüssel");
});

test("fremde Sicherung schaltet Claude keine Rechte frei", () => {
  const settings = { ...DEFAULT_SETTINGS, agentAccess: "full", claudeConsent: true };
  const db = parseBackup(JSON.stringify({ projects: [], settings }));
  expect(db.settings.agentAccess).toBe("ask");
  expect(db.settings.claudeConsent).toBe(false);
});

test("Kosten, Fehlertexte und Verlauf", () => {
  const usage = { input: 1e6, cacheRead: 0, cacheWrite: 0, output: 1e6 };
  expect(requestCost("claude-sonnet-5-6", usage)).toBeCloseTo(12);
  expect(requestCost("claude-haiku-5-5", usage)).toBeCloseTo(3);
  expect(explainApiError(529, "")).toContain("überlastet");
  expect(explainApiError(400, '{"error":{"message":"Your credit balance is too low"}}')).toContain(
    "Guthaben",
  );
  const at = { id: "1", ts: 0, src: "", changed: [], atts: [] };
  expect(
    chatHistory([
      { ...at, role: "ai", text: "Hi" },
      { ...at, role: "user", text: "A" },
      { ...at, role: "ai", text: `B\n\n*Diese Aufgabe: ${formatCost(0.5)}*` },
    ]).map((m) => m.text),
  ).toEqual(["A", "B"]);
  expect(readCliEvent({ type: "unbekannt" })).toEqual([]);
});

test("Mods starten selbst, Plugins über einen leeren Client derselben Version", () => {
  expect(clientPlan({ sw: "Fabric", ver: "26.3" }).files).toBeNull();
  const plan = clientPlan({ sw: "Paper", ver: "26.3" });
  expect(plan.ver).toBe("26.3");
  expect(plan.files?.["build.gradle"]).toContain("loom");
  const prompt = agentPrompt({ name: "T", sw: "Paper", ver: "26.3" }, DEFAULT_SETTINGS);
  expect(prompt).toContain("Paper 26.3");
});
