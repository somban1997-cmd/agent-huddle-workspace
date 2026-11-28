import { beforeEach, expect, it, vi } from "vitest";

const callModel = vi.fn();
vi.mock("@/lib/providers.server", () => ({ callModel, listModels: vi.fn() }));
vi.mock("@/lib/browser.server", () => ({}));
vi.mock("@/lib/accounts.server", () => ({
  loadAccount: async (_user: string, id: string) => ({
    account: { id, provider: id, label: id, base_url: null, extra: { models: MODELS[id] } },
    key: "test-only",
  }),
  toProvider: (a: { provider: string }) => ({ provider: a.provider, base_url: null, key: "k" }),
}));

const MODELS: Record<string, string[]> = {
  claude: ["claude-sonnet-4-6"],
  gemini: ["gemini-2.5-pro"],
  gateway: ["openai/gpt-5"],
};
const inserted: { table: string; row: Record<string, unknown> }[] = [];

/** A stand-in database: every read chain resolves to the rows of its table. */
function fakeDb(tables: Record<string, unknown[]>) {
  return {
    from(table: string) {
      const rows = tables[table] ?? [];
      const chain: Record<string, unknown> = {
        insert: async (row: Record<string, unknown>) => void inserted.push({ table, row }),
        maybeSingle: async () => ({ data: rows[0] ?? null }),
        single: async () => ({ data: rows[0] ?? null }),
        then: (ok: (v: unknown) => unknown) => ok({ data: rows }),
      };
      for (const m of ["select", "eq", "in", "order", "limit", "update"]) chain[m] = () => chain;
      return chain;
    },
  };
}

const tables = {
  chats: [{ id: "c1", agent_ids: ["a1"] }],
  agents: [
    {
      id: "a1",
      name: "Ceo",
      instructions: "",
      account_id: "claude",
      model: "claude-sonnet-4-6",
      kind: "agent",
      skills: [],
    },
  ],
  messages: [{ role: "user", agent_name: null, content: "Hello" }],
  ai_accounts: ["claude", "gemini", "gateway"].map((id) => ({
    id,
    provider: id,
    label: id,
    status: "ok",
  })),
};

beforeEach(() => {
  callModel.mockReset();
  inserted.length = 0;
});

const run = async () => {
  const { runAgentTurn } = await import("@/lib/engine.server");
  return runAgentTurn(
    { supabase: fakeDb(tables) as never, userId: "u1" },
    {
      chatId: "c1",
      agentId: "a1",
    },
  );
};

it("an agent whose Claude account fails answers through Gemini and says it switched", async () => {
  callModel
    .mockRejectedValueOnce(new Error("429: quota"))
    .mockResolvedValueOnce({ text: "Hi", costUsd: 0.01 });
  await run();
  expect(callModel.mock.calls.map((c) => [c[0].provider, c[1]])).toEqual([
    ["claude", "claude-sonnet-4-6"],
    ["gemini", "gemini-2.5-pro"],
  ]);
  const notes = inserted.filter((i) => i.table === "messages").map((i) => String(i.row["content"]));
  expect(notes.some((n) => n.startsWith("🔁 Ceo · claude") && n.includes("gemini"))).toBe(true);
  expect(notes).toContain("Hi");
});

it("stays on its own account while that account works", async () => {
  callModel.mockResolvedValueOnce({ text: "Hi", costUsd: 0.01 });
  await run();
  expect(callModel).toHaveBeenCalledTimes(1);
  expect(inserted.some((i) => String(i.row["content"]).startsWith("🔁"))).toBe(false);
});

it("reports the first failure when no account works", async () => {
  callModel.mockRejectedValue(new Error("429: quota"));
  await expect(run()).rejects.toThrow("claude: 429: quota");
  expect(callModel).toHaveBeenCalledTimes(3);
});

it("an agent set to Auto account uses the first account that works", async () => {
  const agent = tables.agents[0]!;
  const saved = { ...agent };
  Object.assign(agent, { account_id: null, model: "auto" });
  callModel
    .mockRejectedValueOnce(new Error("401: bad key"))
    .mockResolvedValueOnce({ text: "Hi", costUsd: 0.01 });
  await run();
  Object.assign(agent, saved);
  expect(callModel.mock.calls.map((c) => [c[0].provider, c[1]])).toEqual([
    ["claude", "claude-sonnet-4-6"],
    ["gemini", "gemini-2.5-pro"],
  ]);
});
