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

async function request(url: string, init: RequestInit): Promise<any> {
  let res: Response;
  try {
    res = await fetch(url, { ...init, signal: AbortSignal.timeout(TIMEOUT_MS) });
  } catch {
    throw new Error("មិនអាចភ្ជាប់ទៅសេវា AI បានទេ។");
  }
  const body = await res.text();
  let json: any = null;
  try {
    json = JSON.parse(body);
  } catch {
    // Non-JSON error pages fall through to the status message below.
  }
  if (!res.ok) {
    const detail = json?.error?.message ?? json?.message ?? json?.error ?? body.slice(0, 200);
    throw new Error(
      `${res.status}: ${typeof detail === "string" ? detail : JSON.stringify(detail)}`,
    );
  }
  return json;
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
  const j = await request(`${openAiBase(a)}/chat/completions`, {
    method: "POST",
    headers: { "content-type": "application/json", authorization: `Bearer ${a.key}` },
    body: JSON.stringify({
      model,
      messages: [
        { role: "system", content: system },
        { role: "user", content: prompt },
      ],
    }),
  });
  const text = j.choices?.[0]?.message?.content ?? "";
  const reported = typeof j.usage?.cost === "number" ? j.usage.cost : null;
  return {
    text,
    costUsd:
      reported ??
      estimateCostUsd(model, j.usage?.prompt_tokens ?? 0, j.usage?.completion_tokens ?? 0),
  };
}

/** Doubles as the connection test: a bad key fails here. */
export async function listModels(a: ProviderAccount): Promise<string[]> {
  if (a.provider === "claude") {
    const j = await request("https://api.anthropic.com/v1/models?limit=1000", {
      headers: { "x-api-key": a.key, "anthropic-version": "2023-06-01" },
    });
    return (j.data ?? []).map((m: any) => m.id as string);
  }
  if (a.provider === "gemini") {
    const j = await request(
      "https://generativelanguage.googleapis.com/v1beta/models?pageSize=1000",
      {
        headers: await geminiHeaders(a),
      },
    );
    return (j.models ?? [])
      .filter((m: any) => (m.supportedGenerationMethods ?? []).includes("generateContent"))
      .map((m: any) => String(m.name).replace(/^models\//, ""));
  }
  if (a.provider === "gateway" && /openrouter\.ai/.test(openAiBase(a))) {
    // OpenRouter's model list is public, so check the key itself first.
    await request(`${openAiBase(a)}/key`, { headers: { authorization: `Bearer ${a.key}` } });
  }
  const j = await request(`${openAiBase(a)}/models`, {
    headers: { authorization: `Bearer ${a.key}` },
  });
  const ids: string[] = (j.data ?? []).map((m: any) => m.id as string);
  // A gateway lists exactly what the key is allowed to use; show all of it.
  if (a.provider !== "openai") return ids;
  return ids
    .filter((id) => /^(gpt|o\d|chatgpt)/.test(id))
    .filter((id) => !/audio|realtime|image|tts|transcribe|embedding|search|instruct/.test(id))
    .sort()
    .reverse();
}
