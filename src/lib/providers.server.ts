/* eslint-disable @typescript-eslint/no-explicit-any -- provider responses are untyped JSON */
import { estimateCostUsd } from "./rules";

export type ProviderAccount = {
  provider: string;
  base_url: string | null;
  key: string;
  /** Gemini connected with Google sign-in: `key` then holds the stored refresh token. */
  oauth?: boolean;
};
export type ModelReply = { text: string; costUsd: number };

const TIMEOUT_MS = 120_000;
/** A streamed reply that goes quiet this long is treated as stuck. Some gateways think silently for a minute or more. */
const IDLE_MS = 100_000;
/** Upper bound for one streamed reply, so a turn can never hang forever. */
const STREAM_MAX_MS = 150_000;

const hostOf = (url: string) => {
  try {
    return new URL(url).host;
  } catch {
    return "សេវា AI";
  }
};

function failure(url: string, e: unknown): Error {
  const name = e instanceof Error ? e.name : "";
  return name === "TimeoutError" || name === "AbortError"
    ? new Error(`${hostOf(url)} ឆ្លើយយឺតពេក ហើយមិនទាន់ឆ្លើយទេ។ សូមសាកម្តងទៀត។`)
    : new Error(`មិនអាចភ្ជាប់ទៅ ${hostOf(url)} បានទេ។ សូមពិនិត្យអ៊ីនធឺណិត ឬ Base URL។`);
}

async function errorFrom(res: Response): Promise<Error> {
  const body = await res.text();
  let json: any = null;
  try {
    json = JSON.parse(body);
  } catch {
    // Non-JSON error pages fall through to the raw text.
  }
  const detail = json?.error?.message ?? json?.message ?? json?.error ?? body.slice(0, 200);
  return new Error(
    `${res.status}: ${typeof detail === "string" ? detail : JSON.stringify(detail)}`,
  );
}

async function request(url: string, init: RequestInit, retried = false): Promise<any> {
  let res: Response;
  try {
    res = await fetch(url, { ...init, signal: AbortSignal.timeout(TIMEOUT_MS) });
  } catch (e) {
    // A dropped connection gets one more try; a timeout does not, so a slow service is not waited on twice.
    if (!retried && e instanceof TypeError) return request(url, init, true);
    throw failure(url, e);
  }
  if (!res.ok) throw await errorFrom(res);
  const body = await res.text();
  try {
    return JSON.parse(body);
  } catch {
    return null;
  }
}

/**
 * OpenAI-compatible chat, streamed so slow gateways keep the connection busy and a stuck one
 * is noticed after a minute of silence instead of at the end. Plain JSON replies also work.
 */
async function streamChat(
  url: string,
  headers: Record<string, string>,
  body: object,
): Promise<{ text: string; usage: any }> {
  const ctrl = new AbortController();
  const total = setTimeout(() => ctrl.abort(), STREAM_MAX_MS);
  let idle = setTimeout(() => ctrl.abort(), IDLE_MS);
  const touch = () => {
    clearTimeout(idle);
    idle = setTimeout(() => ctrl.abort(), IDLE_MS);
  };
  try {
    const res = await fetch(url, {
      method: "POST",
      headers,
      body: JSON.stringify({ ...body, stream: true, stream_options: { include_usage: true } }),
      signal: ctrl.signal,
    });
    if (!res.ok) throw await errorFrom(res);
    if (!(res.headers.get("content-type") ?? "").includes("event-stream") || !res.body) {
      const j = JSON.parse(await res.text());
      return { text: j.choices?.[0]?.message?.content ?? "", usage: j.usage };
    }
    const reader = res.body.getReader();
    const decoder = new TextDecoder();
    let buffer = "";
    let text = "";
    let usage: any = null;
    for (;;) {
      const { done, value } = await reader.read();
      if (done) break;
      touch();
      buffer += decoder.decode(value, { stream: true });
      const lines = buffer.split("\n");
      buffer = lines.pop() ?? "";
      for (const line of lines) {
        const data = line.trim().replace(/^data:\s*/, "");
        if (!line.trim().startsWith("data:") || data === "[DONE]") continue;
        try {
          const chunk = JSON.parse(data);
          if (chunk.error) throw new Error(chunk.error.message ?? JSON.stringify(chunk.error));
          text += chunk.choices?.[0]?.delta?.content ?? "";
          if (chunk.usage) usage = chunk.usage;
        } catch (e) {
          if (e instanceof SyntaxError) continue;
          throw e;
        }
      }
    }
    return { text, usage };
  } catch (e) {
    if (e instanceof Error && /^\d{3}: /.test(e.message)) throw e;
    if (e instanceof Error && !["TimeoutError", "AbortError", "TypeError"].includes(e.name))
      throw e;
    throw failure(url, e);
  } finally {
    clearTimeout(total);
    clearTimeout(idle);
  }
}

/** Gemini accepts either an API key or a Google sign-in token billed to the app's own project. */
async function geminiHeaders(a: ProviderAccount): Promise<Record<string, string>> {
  if (!a.oauth) return { "x-goog-api-key": a.key };
  const clientId = process.env["GOOGLE_OAUTH_CLIENT_ID"];
  const clientSecret = process.env["GOOGLE_OAUTH_CLIENT_SECRET"];
  if (!clientId || !clientSecret) throw new Error("Google sign-in មិនទាន់បានកំណត់ទេ។");
  const j = await request("https://oauth2.googleapis.com/token", {
    method: "POST",
    headers: { "content-type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({
      client_id: clientId,
      client_secret: clientSecret,
      refresh_token: a.key,
      grant_type: "refresh_token",
    }),
  });
  return {
    authorization: `Bearer ${j.access_token}`,
    "x-goog-user-project": clientId.split("-")[0] ?? "",
  };
}

function openAiBase(a: ProviderAccount): string {
  if (a.provider === "openai") return "https://api.openai.com/v1";
  return (a.base_url || "https://openrouter.ai/api/v1").replace(/\/+$/, "");
}

export async function callModel(
  a: ProviderAccount,
  model: string,
  system: string,
  prompt: string,
): Promise<ModelReply> {
  if (a.provider === "claude") {
    const j = await request("https://api.anthropic.com/v1/messages", {
      method: "POST",
      headers: {
        "content-type": "application/json",
        "x-api-key": a.key,
        "anthropic-version": "2023-06-01",
      },
      body: JSON.stringify({
        model,
        max_tokens: 2000,
        system,
        messages: [{ role: "user", content: prompt }],
      }),
    });
    const text = (j.content ?? []).map((c: any) => c.text ?? "").join("");
    return {
      text,
      costUsd: estimateCostUsd(model, j.usage?.input_tokens ?? 0, j.usage?.output_tokens ?? 0),
    };
  }
  if (a.provider === "gemini") {
    const j = await request(
      `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:generateContent`,
      {
        method: "POST",
        headers: { "content-type": "application/json", ...(await geminiHeaders(a)) },
        body: JSON.stringify({
          systemInstruction: { parts: [{ text: system }] },
          contents: [{ role: "user", parts: [{ text: prompt }] }],
        }),
      },
    );
    const text = (j.candidates?.[0]?.content?.parts ?? []).map((p: any) => p.text ?? "").join("");
    return {
      text,
      costUsd: estimateCostUsd(
        model,
        j.usageMetadata?.promptTokenCount ?? 0,
        (j.usageMetadata?.candidatesTokenCount ?? 0) + (j.usageMetadata?.thoughtsTokenCount ?? 0),
      ),
    };
  }
  // OpenAI Codex models require Responses rather than Chat Completions.
  if (a.provider === "openai" && /codex/i.test(model)) {
    const j = await request(`${openAiBase(a)}/responses`, {
      method: "POST",
      headers: { "content-type": "application/json", authorization: `Bearer ${a.key}` },
      body: JSON.stringify({ model, instructions: system, input: prompt, store: false }),
    });
    const text = (j.output ?? [])
      .flatMap((item: any) => item.content ?? [])
      .filter((item: any) => item.type === "output_text")
      .map((item: any) => item.text ?? "")
      .join("");
    return {
      text,
      costUsd: estimateCostUsd(model, j.usage?.input_tokens ?? 0, j.usage?.output_tokens ?? 0),
    };
  }
  const url = `${openAiBase(a)}/chat/completions`;
  const headers = { "content-type": "application/json", authorization: `Bearer ${a.key}` };
  const body = {
    model,
    messages: [
      { role: "system", content: system },
      { role: "user", content: prompt },
    ],
  };
  let reply: { text: string; usage: any };
  try {
    reply = await streamChat(url, headers, body);
  } catch (e) {
    // A dropped connection gets one more try; a slow reply or a provider error (bad key, quota) does not.
    if (!(e instanceof Error) || !e.message.startsWith("មិនអាចភ្ជាប់")) throw e;
    reply = await streamChat(url, headers, body);
  }
  const { text, usage } = reply;
  // OpenRouter reports `cost` in USD; xAI-style gateways report `cost_in_usd_ticks` (1e-10 USD).
  const reported =
    typeof usage?.cost === "number"
      ? usage.cost
      : typeof usage?.cost_in_usd_ticks === "number"
        ? usage.cost_in_usd_ticks / 1e10
        : null;
  // Without reported usage, estimate tokens from length (Khmer text uses more tokens per letter).
  const inTokens = usage?.prompt_tokens ?? Math.ceil((system.length + prompt.length) / 3);
  const outTokens = usage?.completion_tokens ?? Math.ceil(text.length / 2);
  return { text, costUsd: reported ?? estimateCostUsd(model, inTokens, outTokens) };
}

/** Doubles as the connection test: a bad key fails here. */
export async function listModels(a: ProviderAccount): Promise<string[]> {
  // Providers page their lists; read every page so nothing the account allows is left out.
  if (a.provider === "claude") {
    const ids: string[] = [];
    let after = "";
    for (let page = 0; page < 20; page++) {
      const j = await request(
        `https://api.anthropic.com/v1/models?limit=1000${after ? `&after_id=${encodeURIComponent(after)}` : ""}`,
        { headers: { "x-api-key": a.key, "anthropic-version": "2023-06-01" } },
      );
      ids.push(...(j.data ?? []).map((m: any) => m.id as string));
      if (!j.has_more || !j.last_id) break;
      after = j.last_id;
    }
    return ids;
  }
  if (a.provider === "gemini") {
    const headers = await geminiHeaders(a);
    const ids: string[] = [];
    let token = "";
    for (let page = 0; page < 20; page++) {
      const j = await request(
        `https://generativelanguage.googleapis.com/v1beta/models?pageSize=1000${token ? `&pageToken=${encodeURIComponent(token)}` : ""}`,
        { headers },
      );
      ids.push(
        ...(j.models ?? [])
          // Models that cannot generate a reply at all are not usable by an agent.
          .filter((m: any) => (m.supportedGenerationMethods ?? []).includes("generateContent"))
          .map((m: any) => String(m.name).replace(/^models\//, "")),
      );
      if (!j.nextPageToken) break;
      token = j.nextPageToken;
    }
    return ids;
  }
  if (a.provider === "gateway" && /openrouter\.ai/.test(openAiBase(a))) {
    // OpenRouter's model list is public, so check the key itself first.
    await request(`${openAiBase(a)}/key`, { headers: { authorization: `Bearer ${a.key}` } });
  }
  const j = await request(`${openAiBase(a)}/models`, {
    headers: { authorization: `Bearer ${a.key}` },
  });
  const ids: string[] = (j.data ?? []).map((m: any) => m.id as string);
  // The list is exactly what the key is allowed to use; show all of it, newest names first.
  return a.provider === "openai" ? ids.sort().reverse() : ids;
}
