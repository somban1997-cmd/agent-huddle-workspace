// Pure rules shared by server and browser. Keep free of I/O so they stay testable.

export type Permission = "advise" | "small" | "full";
export type StopReason = "time" | "budget" | "stopped";

export type AgentAction =
  | { tool: "create_task"; title: string; detail?: string; size?: "small" | "big" }
  | { tool: "browser_open"; url: string }
  | { tool: "browser_read" }
  | { tool: "browser_click"; text: string }
  | { tool: "browser_type"; text: string; into?: string }
  | { tool: "browser_close" }
  | { tool: "create_team"; team?: string; agents: TeamMember[] };

export type TeamMember = { name: string; instructions: string; skills: string[] };
/** Most agents Ban Agent may add in one go, and most skills one agent carries. */
export const MAX_TEAM = 8;
export const MAX_SKILLS = 6;

export type Decision = "skip" | "run" | "ask";

/** Share of a meeting's spending limit kept back to pay for the final report. */
export const REPORT_RESERVE = 0.1;
export const MAX_ACTIONS_PER_TURN = 3;

export function isBigAction(a: AgentAction): boolean {
  if (a.tool === "create_task") return a.size === "big";
  return a.tool === "browser_click" || a.tool === "browser_type";
}

/** advise: never act. small: small things alone, big things ask first. full: act on everything. */
export function decideAction(permission: Permission, a: AgentAction, isBan = false): Decision {
  // Only Ban Agent may add agents; from anyone else the request is ignored.
  if (a.tool === "create_team" && !isBan) return "skip";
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
  "create_team",
]);

const text = (v: unknown, max: number) => (typeof v === "string" ? v.trim().slice(0, max) : "");

/**
 * What a create_team request really adds: named agents only, none that already exist or repeat,
 * at most MAX_TEAM of them, each with at most MAX_SKILLS skills.
 */
export function planTeam(agents: unknown, existingNames: string[]): TeamMember[] {
  const taken = new Set(existingNames.map((n) => n.trim().toLowerCase()));
  const team: TeamMember[] = [];
  for (const raw of Array.isArray(agents) ? agents : []) {
    if (team.length >= MAX_TEAM) break;
    const a = (raw ?? {}) as Record<string, unknown>;
    const name = text(a["name"], 40);
    if (!name || taken.has(name.toLowerCase())) continue;
    taken.add(name.toLowerCase());
    const skills = (Array.isArray(a["skills"]) ? a["skills"] : [])
      .map((k) => text(k, 160))
      .filter(Boolean)
      .slice(0, MAX_SKILLS);
    const role = text(a["role"], 200);
    const instructions = text(a["instructions"], 2000);
    team.push({ name, instructions: [role, instructions].filter(Boolean).join("\n"), skills });
  }
  return team;
}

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
    case "create_team":
      return `បង្កើតក្រុម${a.team ? ` «${String(a.team).slice(0, 60)}»` : ""}`;
  }
}

const KNOWN_SITES: Record<string, string> = {
  facebook: "https://www.facebook.com",
  fb: "https://www.facebook.com",
  google: "https://www.google.com",
  gg: "https://www.google.com",
  youtube: "https://www.youtube.com",
  yt: "https://www.youtube.com",
  instagram: "https://www.instagram.com",
  ig: "https://www.instagram.com",
  tiktok: "https://www.tiktok.com",
  telegram: "https://web.telegram.org",
  gmail: "https://mail.google.com",
  x: "https://x.com",
  twitter: "https://x.com",
  linkedin: "https://www.linkedin.com",
};

/** Turns what a person or agent typed ("Facebook", "gg", "x.com", "best phones") into an address a browser can open. */
export function normalizeUrl(input: string): string {
  const text = input.trim();
  if (!text) return "about:blank";
  if (/^(https?:\/\/|about:)/i.test(text)) return text;
  const site = KNOWN_SITES[text.toLowerCase().replace(/\s+/g, "")];
  if (site) return site;
  if (!/\s/.test(text) && /^[^/]+\.[a-z]{2,}(?:[/:?#].*)?$/i.test(text)) return `https://${text}`;
  return `https://www.google.com/search?q=${encodeURIComponent(text)}`;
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
  return !content.startsWith("⚠️") && !content.startsWith("🔁") && !content.includes("· Auto → ");
}
