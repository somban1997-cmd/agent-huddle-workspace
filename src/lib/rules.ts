// Pure rules shared by server and browser. Keep free of I/O so they stay testable.

export type Permission = "advise" | "small" | "full";
export type StopReason = "time" | "budget" | "stopped";

export type AgentAction =
  | { tool: "create_task"; title: string; detail?: string; size?: "small" | "big" }
  | { tool: "browser_open"; url: string }
  | { tool: "browser_read" }
  | { tool: "browser_click"; text: string }
  | { tool: "browser_type"; text: string; into?: string }
  | { tool: "browser_close" };

export type Decision = "skip" | "run" | "ask";

/** Share of a meeting's spending limit kept back to pay for the final report. */
export const REPORT_RESERVE = 0.1;
export const MAX_ACTIONS_PER_TURN = 3;

export function isBigAction(a: AgentAction): boolean {
  if (a.tool === "create_task") return a.size === "big";
  return a.tool === "browser_click" || a.tool === "browser_type";
}

/** advise: never act. small: small things alone, big things ask first. full: act on everything. */
export function decideAction(permission: Permission, a: AgentAction): Decision {
  if (permission === "advise") return "skip";
  if (permission === "full") return "run";
  return isBigAction(a) ? "ask" : "run";
}

export function meetingStopReason(m: {
  status: string;
  endsAt: number;
  now: number;
  spentUsd: number;
  budgetUsd: number;
}): StopReason | null {
  if (m.status !== "running") return "stopped";
  if (m.spentUsd >= m.budgetUsd * (1 - REPORT_RESERVE)) return "budget";
  if (m.now >= m.endsAt) return "time";
  return null;
}

export function nextSpeaker<T>(roles: T[], turnCount: number): T | undefined {
  if (roles.length === 0) return undefined;
  return roles[turnCount % roles.length];
}

const TOOLS = new Set([
  "create_task",
  "browser_open",
  "browser_read",
  "browser_click",
  "browser_type",
  "browser_close",
]);

/** Agents request actions as fenced ```action {json}``` blocks; everything else is their message. */
export function parseActions(text: string): { clean: string; actions: AgentAction[] } {
  const actions: AgentAction[] = [];
  const clean = text
    .replace(/```action\s*([\s\S]*?)```/g, (_m, body: string) => {
      try {
        const parsed = JSON.parse(body.trim()) as { tool?: unknown };
        if (typeof parsed.tool === "string" && TOOLS.has(parsed.tool)) {
          actions.push(parsed as AgentAction);
        }
      } catch {
        // A malformed block is dropped rather than shown as noise.
      }
      return "";
    })
    .replace(/\n{3,}/g, "\n\n")
    .trim();
  return { clean, actions: actions.slice(0, MAX_ACTIONS_PER_TURN) };
}

/** Names written as @Name hand the conversation to that teammate. */
export function mentionedIds(text: string, agents: { id: string; name: string }[]): string[] {
  const lower = text.toLowerCase();
  return agents.filter((a) => lower.includes("@" + a.name.toLowerCase())).map((a) => a.id);
}

// USD per million tokens [input, output]; first match wins. Estimates only.
const PRICES: [RegExp, number, number][] = [
  [/opus/i, 15, 75],
  [/sonnet/i, 3, 15],
  [/haiku/i, 1, 5],
  [/flash-lite/i, 0.1, 0.4],
  [/flash/i, 0.3, 2.5],
  [/gemini/i, 1.25, 10],
  [/nano/i, 0.05, 0.4],
  [/mini/i, 0.25, 2],
  [/gpt-4o|gpt-4\.1/i, 2.5, 10],
  [/gpt|o\d/i, 1.25, 10],
];

export function estimateCostUsd(model: string, inTokens: number, outTokens: number): number {
  const row = PRICES.find(([re]) => re.test(model));
  const [inP, outP] = row ? [row[1], row[2]] : [3, 15];
  return (inTokens * inP + outTokens * outP) / 1_000_000;
}

export function describeAction(a: AgentAction): string {
  switch (a.tool) {
    case "create_task":
      return `បង្កើត task៖ ${a.title}`;
    case "browser_open":
      return `បើក tab៖ ${a.url}`;
    case "browser_read":
      return "អានទំព័រ";
    case "browser_click":
      return `ចុច "${a.text}"`;
    case "browser_type":
      return `វាយ "${a.text}"${a.into ? ` ក្នុង ${a.into}` : ""}`;
    case "browser_close":
      return "បិទ tab";
  }
}

export const AI_PROVIDERS = ["claude", "gemini", "openai", "gateway"] as const;
export type AiProvider = (typeof AI_PROVIDERS)[number];

export function pickDefaultModel(provider: string, models: string[]): string {
  const prefs: Record<string, RegExp[]> = {
    claude: [/sonnet/i, /opus/i, /haiku/i],
    gemini: [/^gemini-[\d.]+-flash$/i, /^gemini-[\d.]+-pro$/i, /flash/i],
    openai: [/^gpt-5(\.\d)?$/i, /^gpt-4\.1$/i, /^gpt-4o$/i, /^gpt/i],
    gateway: [/claude.*sonnet/i, /gpt-5/i, /gemini.*flash/i],
  };
  for (const re of prefs[provider] ?? []) {
    const hit = models.find((m) => re.test(m));
    if (hit) return hit;
  }
  return models[0] ?? "";
}

/** Somban's own notices (errors, Auto model notes) are for the person; agents must not read them as conversation. */
export function isAgentVisible(role: string, content: string): boolean {
  if (role !== "system") return true;
  return !content.startsWith("⚠️") && !content.includes("· Auto → ");
}
