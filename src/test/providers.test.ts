import { afterEach, expect, it, vi } from "vitest";

import { callModel, listModels } from "@/lib/providers.server";

afterEach(() => vi.unstubAllGlobals());

it("sends OpenAI Codex to Responses and reads its text", async () => {
  const fetchMock = vi.fn().mockResolvedValue(
    new Response(
      JSON.stringify({
        output: [{ type: "message", content: [{ type: "output_text", text: "Code result" }] }],
        usage: { input_tokens: 10, output_tokens: 20 },
      }),
    ),
  );
  vi.stubGlobal("fetch", fetchMock);
  const reply = await callModel(
    { provider: "openai", base_url: null, key: "test-only" },
    "gpt-5-codex",
    "Developer",
    "Debug this code",
  );
  expect(fetchMock.mock.calls[0]?.[0]).toBe("https://api.openai.com/v1/responses");
  expect(reply.text).toBe("Code result");
  expect(reply.costUsd).toBeGreaterThan(0);
});

it("lists every model a gateway allows, however many", async () => {
  const data = Array.from({ length: 650 }, (_, i) => ({ id: `vendor/model-${i}` }));
  vi.stubGlobal("fetch", vi.fn().mockResolvedValue(new Response(JSON.stringify({ data }))));
  const models = await listModels({
    provider: "gateway",
    base_url: "https://gateway.test/v1",
    key: "test-only",
  });
  expect(models).toHaveLength(650);
});

it("reads every page of a Claude account's model list", async () => {
  const fetchMock = vi
    .fn()
    .mockResolvedValueOnce(
      new Response(
        JSON.stringify({ data: [{ id: "claude-a" }], has_more: true, last_id: "claude-a" }),
      ),
    )
    .mockResolvedValueOnce(
      new Response(JSON.stringify({ data: [{ id: "claude-b" }], has_more: false })),
    );
  vi.stubGlobal("fetch", fetchMock);
  expect(await listModels({ provider: "claude", base_url: null, key: "test-only" })).toEqual([
    "claude-a",
    "claude-b",
  ]);
});
