import { describe, expect, it } from "vitest";

import { decideAction, meetingStopReason, nextSpeaker, parseActions } from "@/lib/rules";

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
