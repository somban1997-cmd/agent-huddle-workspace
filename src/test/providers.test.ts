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

const sse = (parts: string[]) =>
  new Response(parts.map((p) => `data: ${p}\n\n`).join("") + "data: [DONE]\n\n", {
    headers: { "content-type": "text/event-stream" },
  });

it("reads a gateway reply that arrives piece by piece", async () => {
  vi.stubGlobal(
    "fetch",
    vi
      .fn()
      .mockResolvedValue(
        sse([
          JSON.stringify({ choices: [{ delta: { content: "សួស្តី" } }] }),
          JSON.stringify({ choices: [{ delta: { content: "!" } }] }),
        ]),
      ),
  );
  const reply = await callModel(
    { provider: "gateway", base_url: "https://gateway.test/v1", key: "test-only" },
    "claude-haiku-5-5",
    "s",
    "p",
  );
  expect(reply.text).toBe("សួស្តី!");
  expect(reply.costUsd).toBeGreaterThan(0);
});

it("tries once more when the gateway connection drops", async () => {
  const fetchMock = vi
    .fn()
    .mockRejectedValueOnce(new TypeError("fetch failed"))
    .mockResolvedValueOnce(sse([JSON.stringify({ choices: [{ delta: { content: "OK" } }] })]));
  vi.stubGlobal("fetch", fetchMock);
  const reply = await callModel(
    { provider: "gateway", base_url: "https://gateway.test/v1", key: "test-only" },
    "m",
    "s",
    "p",
  );
  expect(fetchMock).toHaveBeenCalledTimes(2);
  expect(reply.text).toBe("OK");
});

it("does not retry a quota error and shows it", async () => {
  const fetchMock = vi
    .fn()
    .mockResolvedValue(
      new Response(JSON.stringify({ error: { message: "quota" } }), { status: 429 }),
    );
  vi.stubGlobal("fetch", fetchMock);
  await expect(
    callModel({ provider: "gateway", base_url: "https://g.test/v1", key: "k" }, "m", "s", "p"),
  ).rejects.toThrow("429: quota");
  expect(fetchMock).toHaveBeenCalledTimes(1);
});

it("tries Claude once more when the connection drops", async () => {
  const fetchMock = vi
    .fn()
    .mockRejectedValueOnce(new TypeError("fetch failed"))
    .mockResolvedValueOnce(
      new Response(
        JSON.stringify({ content: [{ text: "OK" }], usage: { input_tokens: 1, output_tokens: 1 } }),
      ),
    );
  vi.stubGlobal("fetch", fetchMock);
  const reply = await callModel(
    { provider: "claude", base_url: null, key: "k" },
    "claude-sonnet-4-6",
    "s",
    "p",
  );
  expect(fetchMock).toHaveBeenCalledTimes(2);
  expect(reply.text).toBe("OK");
});
