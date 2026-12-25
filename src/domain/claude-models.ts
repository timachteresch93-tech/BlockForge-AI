type ClaudeModel = {
  id: string;
  name: string;
  hint: string;
  /** Dollar je Million Tokens. Quelle: platform.claude.com/docs/en/about-claude/pricing */
  input: number;
  output: number;
  cacheRead: number;
  /** Ab so vielen Eingabe-Tokens je Anfrage gilt der Aufschlag */
  longPrompt?: { above: number; factor: number };
};
export const CLAUDE_MODELS = [
  {
    id: "claude-sonnet-5-6",
    name: "Claude Sonnet 5.6",
    hint: "ausgewogen",
    input: 2,
    output: 10,
    cacheRead: 0.1,
  },
  {
    id: "claude-opus-5-6",
    name: "Claude Opus 5.6",
    hint: "stark",
    input: 4,
    output: 20,
    cacheRead: 0.2,
  },
  {
    id: "claude-haiku-5-5",
    name: "Claude Haiku 5.5",
    hint: "günstig",
    input: 0.1,
    output: 0.5,
    cacheRead: 0.01,
    longPrompt: { above: 100_000, factor: 5 },
  },
] as const satisfies ClaudeModel[];
export const CLAUDE_IDS: readonly string[] = CLAUDE_MODELS.map((m) => m.id);
export const DEFAULT_CLAUDE_MODEL = CLAUDE_MODELS[0].id;
export const findClaude = (id: string): ClaudeModel | undefined =>
  CLAUDE_MODELS.find((m) => m.id === id);
export const claudeName = (id: string) => findClaude(id)?.name ?? id;
