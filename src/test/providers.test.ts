import { afterEach, expect, it, vi } from "vitest";

import { callModel } from "@/lib/providers.server";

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
