import { describe, expect, it } from "vitest";

import {
  decideAction,
  meetingStopReason,
  nextSpeaker,
  parseActions,
  type AgentAction,
} from "@/lib/rules";

const small = { tool: "create_task", title: "Draft post", size: "small" } as const;
const big = { tool: "create_task", title: "Relaunch page", size: "big" } as const;
const click = { tool: "browser_click", text: "Post" } as const;

describe("meeting permissions", () => {
  it("advise only: agents never act", () => {
    expect(decideAction("advise", small)).toBe("skip");
    expect(decideAction("advise", big)).toBe("skip");
  });

  it("small tasks alone, big tasks ask for approval first", () => {
    expect(decideAction("small", small)).toBe("run");
    expect(decideAction("small", big)).toBe("ask");
    expect(decideAction("small", click)).toBe("ask");
  });

  it("full: agents decide and carry out everything", () => {
    expect(decideAction("full", big)).toBe("run");
    expect(decideAction("full", click)).toBe("run");
  });
});

describe("meeting stops", () => {
  const start = 1_000_000;
  const tenMinutes = { status: "running", endsAt: start + 10 * 60_000, budgetUsd: 1 };

  it("keeps working until the 10 minutes are over", () => {
    expect(meetingStopReason({ ...tenMinutes, now: start + 9 * 60_000, spentUsd: 0 })).toBeNull();
    expect(meetingStopReason({ ...tenMinutes, now: start + 10 * 60_000, spentUsd: 0 })).toBe(
      "time",
    );
  });

  it("stops when the spending limit is reached", () => {
    expect(meetingStopReason({ ...tenMinutes, now: start, spentUsd: 0.5 })).toBeNull();
    expect(meetingStopReason({ ...tenMinutes, now: start, spentUsd: 1 })).toBe("budget");
  });

  it("stops at once after an emergency stop", () => {
    expect(meetingStopReason({ ...tenMinutes, status: "stopped", now: start, spentUsd: 0 })).toBe(
      "stopped",
    );
  });
});

describe("agent turns", () => {
  it("agents take turns in order", () => {
    const roles = ["CEO", "HR", "Manager"];
    expect([0, 1, 2, 3].map((n) => nextSpeaker(roles, n))).toEqual(["CEO", "HR", "Manager", "CEO"]);
  });

  it("reads actions out of a reply and removes them from the message", () => {
    const r = parseActions('Plan.\n```action\n{"tool":"browser_open","url":"https://x.com"}\n```');
    expect(r.clean).toBe("Plan.");
    expect(r.actions).toEqual([{ tool: "browser_open", url: "https://x.com" }]);
  });
});

import { isAgentVisible } from "@/lib/rules";

it("keeps Somban's error and Auto notices out of what agents read", () => {
  expect(isAgentVisible("system", "⚠️ Ceo មិនទាន់មាន account ឬ model ទេ។")).toBe(false);
  expect(isAgentVisible("system", "Ceo · Auto → claude-sonnet-4-6 · សរសេរមាតិកា")).toBe(false);
  expect(isAgentVisible("system", "🌐 Ceo · browser_read\npage text")).toBe(true);
  expect(isAgentVisible("user", "⚠️ help")).toBe(true);
});

describe("website addresses", () => {
  it("opens the real site for a typed site name", async () => {
    const { normalizeUrl } = await import("@/lib/rules");
    expect(normalizeUrl("Facebook")).toBe("https://www.facebook.com");
    expect(normalizeUrl("Gg")).toBe("https://www.google.com");
    expect(normalizeUrl("x.com/home")).toBe("https://x.com/home");
    expect(normalizeUrl("https://m.facebook.com")).toBe("https://m.facebook.com");
  });
  it("searches Google for words that are not an address", async () => {
    const { normalizeUrl } = await import("@/lib/rules");
    expect(normalizeUrl("best phones 2026")).toBe(
      "https://www.google.com/search?q=best%20phones%202026",
    );
  });
});

describe("Ban Agent builds teams", () => {
  const team: AgentAction = { tool: "create_team", agents: [] };
  it("only Ban Agent may add agents, and never in advise-only mode", async () => {
    expect(decideAction("small", team, true)).toBe("run");
    expect(decideAction("full", team, true)).toBe("run");
    expect(decideAction("full", team)).toBe("skip");
    expect(decideAction("advise", team, true)).toBe("skip");
  });
  it("adds each named agent once with its skills, skipping ones that already exist", async () => {
    const { planTeam } = await import("@/lib/rules");
    const plan = planTeam(
      [
        {
          name: "Content",
          role: "Writes posts",
          instructions: "Plan a week.",
          skills: ["Caption", ""],
        },
        { name: "ceo", skills: ["x"] },
        { name: "content" },
        { skills: ["no name"] },
      ],
      ["Ceo", "Hr"],
    );
    expect(plan).toEqual([
      { name: "Content", instructions: "Writes posts\nPlan a week.", skills: ["Caption"] },
    ]);
  });
  it("adds at most 8 agents with at most 6 skills each", async () => {
    const { planTeam } = await import("@/lib/rules");
    const many = Array.from({ length: 12 }, (_, i) => ({
      name: `A${i}`,
      skills: Array.from({ length: 10 }, (_, k) => `s${k}`),
    }));
    const plan = planTeam(many, []);
    expect(plan).toHaveLength(8);
    expect(plan[0]?.skills).toHaveLength(6);
  });
  it("reads a team request from Ban Agent's reply", () => {
    const { actions } = parseActions(
      'OK\n```action\n{"tool":"create_team","team":"Shop","agents":[{"name":"Ads"}]}\n```',
    );
    expect(actions[0]?.tool).toBe("create_team");
  });
});
