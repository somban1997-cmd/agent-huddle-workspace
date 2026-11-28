import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";

import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";

import { cleanKey, keyProblem } from "./account-keys";

const id = z.string().uuid();

export const connectAccount = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator(
    z.object({
      provider: z.enum(["gemini", "claude", "openai", "gateway", "browserbase", "steel"]),
      label: z.string().max(60),
      apiKey: z.string().min(8).max(400),
      baseUrl: z.string().url().max(200).optional(),
      projectId: z.string().max(80).optional(),
    }),
  )
  .handler(async ({ data, context }) => {
    const problem = keyProblem(data.provider, cleanKey(data.apiKey));
    if (problem) return { ok: false as const, saved: false, error: problem };
    let accountId: string;
    try {
      const { createAccount } = await import("./accounts.server");
      accountId = await createAccount(context.userId, {
        provider: data.provider,
        label: data.label,
        apiKey: data.apiKey,
        baseUrl: data.baseUrl,
        extra: data.projectId ? { project_id: data.projectId } : {},
      });
    } catch (e) {
      // Says why the key was not stored instead of a general failure that blames the key.
      return { ok: false as const, saved: false, error: e instanceof Error ? e.message : "error" };
    }
    return { saved: true, ...(await runTest(context.userId, accountId)) };
  });

async function runTest(userId: string, accountId: string) {
  const { testAccountNow } = await import("./accounts.server");
  return testAccountNow(userId, accountId);
}

export const testAccount = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator(z.object({ accountId: id }))
  .handler(({ data, context }) => runTest(context.userId, data.accountId));

export const agentReply = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator(z.object({ chatId: id, agentId: id }))
  .handler(async ({ data, context }) => {
    const { runAgentTurn } = await import("./engine.server");
    try {
      const r = await runAgentTurn(context, data);
      return { ok: true as const, mentions: r.mentions, acted: r.acted };
    } catch (e) {
      const error = e instanceof Error ? e.message : "error";
      await context.supabase
        .from("messages")
        .insert({ chat_id: data.chatId, role: "system", content: `⚠️ ${error}` });
      return { ok: false as const, error, mentions: [] as string[], acted: false };
    }
  });

export const meetingTurn = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator(z.object({ meetingId: id }))
  .handler(async ({ data, context }) => {
    const { meetingTurn: turn } = await import("./engine.server");
    return turn(context, data.meetingId);
  });

export const finishMeeting = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator(
    z.object({ meetingId: id, reason: z.enum(["time", "budget", "stopped", "error"]) }),
  )
  .handler(async ({ data, context }) => {
    const { finishMeeting: finish } = await import("./engine.server");
    await finish(context, data.meetingId, data.reason);
    return { ok: true };
  });

export const resolveApproval = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator(z.object({ taskId: id, approve: z.boolean() }))
  .handler(async ({ data, context }) => {
    const { resolveApproval: resolve } = await import("./engine.server");
    try {
      await resolve(context, data.taskId, data.approve);
      return { ok: true as const };
    } catch (e) {
      return { ok: false as const, error: e instanceof Error ? e.message : "error" };
    }
  });

const browserError = (e: unknown) => {
  const msg = e instanceof Error ? e.message : "error";
  return msg === "NO_BROWSER_ACCOUNT"
    ? { ok: false as const, needsAccount: true, error: "" }
    : { ok: false as const, needsAccount: false, error: msg };
};

export const browserState = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator(z.object({ switchTo: id.optional() }))
  .handler(async ({ data, context }) => {
    const { listTabs } = await import("./browser.server");
    try {
      return { ok: true as const, ...(await listTabs(context.userId, data.switchTo)) };
    } catch (e) {
      return browserError(e);
    }
  });

export const browserTab = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator(
    z.union([
      z.object({ op: z.literal("open"), url: z.string().min(1).max(2000) }),
      z.object({ op: z.literal("close"), targetId: z.string().min(1).max(100) }),
      z.object({ op: z.literal("end") }),
    ]),
  )
  .handler(async ({ data, context }) => {
    const b = await import("./browser.server");
    try {
      let targetId: string | null = null;
      if (data.op === "open")
        targetId = await b.openTab(context.userId, data.url, { label: "ខ្ញុំ", agentId: null });
      else if (data.op === "close") await b.closeTab(context.userId, data.targetId);
      else await b.endSession(context.userId);
      await context.supabase.from("activity_log").insert({
        kind: `browser_${data.op}`,
        summary:
          data.op === "open"
            ? `បើក tab៖ ${data.url}`
            : data.op === "close"
              ? "បិទ tab"
              : "បិទ browser",
        agent_name: "ខ្ញុំ",
      });
      return { ok: true as const, targetId };
    } catch (e) {
      return browserError(e);
    }
  });

/** What the person types into the page they are controlling; the text is never stored or logged. */
export const browserInput = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator(
    z.object({
      targetId: z.string().min(1).max(100),
      text: z.string().max(2000).optional(),
      key: z.enum(["Enter", "Backspace", "Tab"]).optional(),
    }),
  )
  .handler(async ({ data, context }) => {
    const { sendInput } = await import("./browser.server");
    try {
      await sendInput(context.userId, data.targetId, { text: data.text, key: data.key });
      return { ok: true as const };
    } catch (e) {
      return browserError(e);
    }
  });

/** Starts "Sign in with Google" for Gemini; the link opens in a new tab and returns to the callback route. */
export const geminiSignInUrl = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator(z.object({ origin: z.string().url().max(200) }))
  .handler(async ({ data, context }) => {
    const { googleAuthUrl } = await import("./google-oauth.server");
    return googleAuthUrl(context.userId, data.origin);
  });
