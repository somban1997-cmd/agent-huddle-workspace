/* eslint-disable @typescript-eslint/no-explicit-any -- provider responses are untyped JSON */
// Cloud browser (Browserbase or Steel). One long-lived session per user; logins persist through
// the provider's saved profile, so a new session starts already signed in.
import { supabaseAdmin } from "@/integrations/supabase/client.server";

import { loadAccount } from "./accounts.server";
import { normalizeUrl } from "./rules";
import { previewUrl } from "./browser-preview";

const BB = "https://api.browserbase.com/v1";
const STEEL = "https://api.steel.dev/v1";

export type BrowserTab = {
  id: string;
  url: string;
  title: string;
  liveUrl: string;
  label: string;
  agentId: string | null;
};

type Ctx = {
  userId: string;
  provider: "browserbase" | "steel";
  key: string;
  projectId?: string | undefined;
  sessionId: string;
  wsUrl: string;
};

async function api(provider: string, key: string, path: string, init: RequestInit = {}) {
  const base = provider === "steel" ? STEEL : BB;
  const res = await fetch(base + path, {
    ...init,
    headers: {
      "content-type": "application/json",
      ...(provider === "steel" ? { "steel-api-key": key } : { "x-bb-api-key": key }),
    },
    signal: AbortSignal.timeout(30_000),
  });
  const text = await res.text();
  let json: any = null;
  try {
    json = JSON.parse(text);
  } catch {
    // keep null
  }
  if (!res.ok) {
    throw new Error(`Browser ${res.status}: ${json?.message ?? json?.error ?? text.slice(0, 160)}`);
  }
  return json;
}

function wsUrlFor(provider: string, key: string, sessionId: string) {
  const host = provider === "steel" ? "connect.steel.dev" : "connect.browserbase.com";
  return `wss://${host}?apiKey=${encodeURIComponent(key)}&sessionId=${sessionId}`;
}

async function pickAccount(userId: string, preferred?: string | null) {
  const { data } = await supabaseAdmin
    .from("ai_accounts")
    .select("id,provider,created_at")
    .eq("user_id", userId)
    .in("provider", ["browserbase", "steel"])
    .order("created_at", { ascending: false });
  const rows = data ?? [];
  return rows.find((r) => r.id === preferred) ?? rows[0] ?? null;
}

export async function testBrowserKey(provider: string, key: string) {
  await api(provider, key, provider === "steel" ? "/sessions?limit=1" : "/projects");
}

async function isAlive(provider: string, key: string, sessionId: string) {
  try {
    const s = await api(provider, key, `/sessions/${sessionId}`);
    return provider === "steel" ? s.status === "live" : s.status === "RUNNING";
  } catch {
    return false;
  }
}

/** Returns the running session, starting a new one (with saved logins) when none is alive. */
export async function ensureSession(userId: string, switchTo?: string): Promise<Ctx> {
  const { data: row } = await supabaseAdmin
    .from("browser_sessions")
    .select("account_id,context_id,session_id")
    .eq("user_id", userId)
    .maybeSingle();
  const acct = await pickAccount(userId, switchTo ?? row?.account_id);
  if (!acct) throw new Error("NO_BROWSER_ACCOUNT");
  const { account, key } = await loadAccount(userId, acct.id);
  const provider = account.provider as Ctx["provider"];
  const projectId = (account.extra["project_id"] as string | undefined) || undefined;
  const sameAccount = row?.account_id === acct.id;
  let contextId = sameAccount ? row?.context_id : null;

  if (sameAccount && row?.session_id && (await isAlive(provider, key, row.session_id))) {
    return {
      userId,
      provider,
      key,
      projectId,
      sessionId: row.session_id,
      wsUrl: wsUrlFor(provider, key, row.session_id),
    };
  }

  let sessionId: string;
  if (provider === "browserbase") {
    if (!contextId) {
      contextId = (
        await api(provider, key, "/contexts", {
          method: "POST",
          body: JSON.stringify(projectId ? { projectId } : {}),
        })
      ).id as string;
    }
    const body = {
      ...(projectId ? { projectId } : {}),
      timeout: 21_600,
      browserSettings: { context: { id: contextId, persist: true } },
    };
    let s: any;
    try {
      s = await api(provider, key, "/sessions", {
        method: "POST",
        body: JSON.stringify({ ...body, keepAlive: true }),
      });
    } catch {
      // Plans without keep-alive reject the flag; the session then lives only while watched.
      s = await api(provider, key, "/sessions", { method: "POST", body: JSON.stringify(body) });
    }
    sessionId = s.id;
  } else {
    let s: any;
    try {
      s = await api(provider, key, "/sessions", {
        method: "POST",
        body: JSON.stringify({
          timeout: 3_600_000,
          persistProfile: true,
          ...(contextId ? { profileId: contextId } : {}),
        }),
      });
    } catch {
      s = await api(provider, key, "/sessions", {
        method: "POST",
        body: JSON.stringify({ timeout: 3_600_000 }),
      });
    }
    sessionId = s.id;
    contextId = s.profileId ?? contextId ?? null;
  }

  await supabaseAdmin.from("browser_tabs").delete().eq("user_id", userId);
  await supabaseAdmin.from("browser_sessions").upsert({
    user_id: userId,
    account_id: acct.id,
    context_id: contextId,
    session_id: sessionId,
    updated_at: new Date().toISOString(),
  });
  return { userId, provider, key, projectId, sessionId, wsUrl: wsUrlFor(provider, key, sessionId) };
}

type Send = (method: string, params?: object, sessionId?: string) => Promise<any>;

async function withCdp<T>(wsUrl: string, fn: (send: Send) => Promise<T>): Promise<T> {
  const ws = new WebSocket(wsUrl);
  const pending = new Map<number, { resolve: (v: any) => void; reject: (e: Error) => void }>();
  let seq = 0;
  await new Promise<void>((resolve, reject) => {
    const timer = setTimeout(() => reject(new Error("Browser មិនឆ្លើយតបទេ។")), 20_000);
    ws.addEventListener("open", () => {
      clearTimeout(timer);
      resolve();
    });
    ws.addEventListener("error", () => {
      clearTimeout(timer);
      reject(new Error("មិនអាចភ្ជាប់ទៅ browser បានទេ។"));
    });
  });
  ws.addEventListener("message", (ev: MessageEvent) => {
    if (typeof ev.data !== "string") return;
    const msg = JSON.parse(ev.data) as {
      id?: number;
      result?: unknown;
      error?: { message: string };
    };
    if (msg.id == null) return;
    const p = pending.get(msg.id);
    if (!p) return;
    pending.delete(msg.id);
    if (msg.error) p.reject(new Error(msg.error.message));
    else p.resolve(msg.result);
  });
  const send: Send = (method, params = {}, sessionId) =>
    new Promise((resolve, reject) => {
      const id = ++seq;
      pending.set(id, { resolve, reject });
      ws.send(JSON.stringify({ id, method, params, ...(sessionId ? { sessionId } : {}) }));
      setTimeout(() => {
        if (pending.delete(id)) reject(new Error("Browser មិនឆ្លើយតបទេ។"));
      }, 30_000);
    });
  try {
    return await fn(send);
  } finally {
    ws.close();
  }
}

async function pageTargets(send: Send) {
  const r = await send("Target.getTargets");
  return (r.targetInfos as { targetId: string; type: string; url: string; title: string }[]).filter(
    (t) => t.type === "page",
  );
}

export async function listTabs(userId: string, switchTo?: string) {
  const ctx = await ensureSession(userId, switchTo);
  let pages: { id: string; url: string; title: string; liveUrl: string }[];
  if (ctx.provider === "browserbase") {
    const d = await api(ctx.provider, ctx.key, `/sessions/${ctx.sessionId}/debug`);
    pages = (d.pages ?? []).map((p: any) => ({
      id: p.id,
      url: p.url,
      title: p.title,
      liveUrl: previewUrl(p.debuggerFullscreenUrl, "browserbase"),
    }));
  } else {
    const s = await api(ctx.provider, ctx.key, `/sessions/${ctx.sessionId}`);
    const targets = await withCdp(ctx.wsUrl, pageTargets);
    pages = targets.map((t) => ({
      id: t.targetId,
      url: t.url,
      title: t.title,
      liveUrl: previewUrl(s.debugUrl, "steel", t.targetId),
    }));
  }
  const { data: labels } = await supabaseAdmin
    .from("browser_tabs")
    .select("target_id,label,agent_id")
    .eq("user_id", userId);
  const tabs: BrowserTab[] = pages.map((p) => {
    const l = labels?.find((x) => x.target_id === p.id);
    return { ...p, label: l?.label ?? "", agentId: l?.agent_id ?? null };
  });
  return { provider: ctx.provider, tabs };
}

export async function openTab(
  userId: string,
  url: string,
  owner: { label: string; agentId: string | null },
) {
  const ctx = await ensureSession(userId);
  const target = normalizeUrl(url);
  const r = await withCdp(ctx.wsUrl, (send) => send("Target.createTarget", { url: target }));
  await supabaseAdmin
    .from("browser_tabs")
    .upsert(
      { user_id: userId, target_id: r.targetId, label: owner.label, agent_id: owner.agentId },
      { onConflict: "user_id,target_id" },
    );
  return r.targetId as string;
}

/** Closing the last tab would end the browser, so a blank tab is opened first. */
export async function closeTab(userId: string, targetId: string) {
  const ctx = await ensureSession(userId);
  await withCdp(ctx.wsUrl, async (send) => {
    const pages = await pageTargets(send);
    if (pages.length <= 1) await send("Target.createTarget", { url: "about:blank" });
    await send("Target.closeTarget", { targetId });
  });
  await supabaseAdmin.from("browser_tabs").delete().eq("user_id", userId).eq("target_id", targetId);
}

export async function agentTabId(userId: string, agentId: string): Promise<string | null> {
  const { data } = await supabaseAdmin
    .from("browser_tabs")
    .select("target_id")
    .eq("user_id", userId)
    .eq("agent_id", agentId)
    .order("created_at", { ascending: false })
    .limit(1);
  return data?.[0]?.target_id ?? null;
}

async function inPage<T>(
  userId: string,
  targetId: string,
  fn: (send: Send, sid: string) => Promise<T>,
) {
  const ctx = await ensureSession(userId);
  return withCdp(ctx.wsUrl, async (send) => {
    const { sessionId } = await send("Target.attachToTarget", { targetId, flatten: true });
    return fn(send, sessionId);
  });
}

async function evaluate(send: Send, sid: string, expression: string) {
  const r = await send(
    "Runtime.evaluate",
    { expression, returnByValue: true, awaitPromise: true },
    sid,
  );
  if (r.exceptionDetails) throw new Error("ទំព័រមិនអនុញ្ញាតសកម្មភាពនេះទេ។");
  return r.result?.value;
}

export async function readPage(userId: string, targetId: string): Promise<string> {
  return inPage(userId, targetId, async (send, sid) =>
    String(
      await evaluate(
        send,
        sid,
        `document.title + "\\n" + location.href + "\\n\\n" + (document.body ? document.body.innerText : "").slice(0, 5000)`,
      ),
    ),
  );
}

// Shows a labelled pointer moving to the element so the person watching sees what the agent does.
const POINTER = `(label, el) => new Promise((done) => {
  const r = el.getBoundingClientRect();
  let c = document.getElementById("__somban_pointer");
  if (!c) {
    c = document.createElement("div");
    c.id = "__somban_pointer";
    c.style.cssText = "position:fixed;z-index:2147483647;left:0;top:0;pointer-events:none;transition:transform .5s ease;font:600 11px system-ui;color:#fff;background:#2563eb;padding:2px 6px;border-radius:0 8px 8px 8px;box-shadow:0 2px 8px rgba(0,0,0,.4)";
    document.documentElement.appendChild(c);
  }
  c.textContent = label;
  requestAnimationFrame(() => {
    c.style.transform = "translate(" + (r.left + r.width / 2) + "px," + (r.top + r.height / 2) + "px)";
    setTimeout(done, 650);
  });
})`;

export async function clickText(userId: string, targetId: string, text: string, label: string) {
  return inPage(userId, targetId, async (send, sid) => {
    const expr = `(async () => {
      const want = ${JSON.stringify(text.toLowerCase())};
      const all = [...document.querySelectorAll('a,button,[role=button],input[type=submit],input[type=button],[onclick],label,summary')];
      const txt = (e) => (e.innerText || e.value || e.getAttribute('aria-label') || '').trim().toLowerCase();
      const vis = (e) => { const r = e.getBoundingClientRect(); return r.width > 0 && r.height > 0; };
      const el = all.find((e) => vis(e) && txt(e) === want) || all.find((e) => vis(e) && txt(e).includes(want));
      if (!el) return "រកមិនឃើញ: " + want;
      el.scrollIntoView({ block: "center" });
      await (${POINTER})(${JSON.stringify(label)}, el);
      el.click();
      return "បានចុច: " + txt(el).slice(0, 60);
    })()`;
    return String(await evaluate(send, sid, expr));
  });
}

export async function typeText(
  userId: string,
  targetId: string,
  text: string,
  into: string | undefined,
  label: string,
) {
  return inPage(userId, targetId, async (send, sid) => {
    const expr = `(async () => {
      const want = ${JSON.stringify((into ?? "").toLowerCase())};
      const all = [...document.querySelectorAll('input:not([type=hidden]):not([type=submit]):not([type=button]):not([type=checkbox]):not([type=radio]),textarea,[contenteditable=true]')]
        .filter((e) => { const r = e.getBoundingClientRect(); return r.width > 0 && r.height > 0; });
      const hint = (e) => [e.placeholder, e.name, e.id, e.getAttribute('aria-label'), e.labels && e.labels[0] && e.labels[0].innerText].filter(Boolean).join(' ').toLowerCase();
      const el = (want && all.find((e) => hint(e).includes(want))) || (all.includes(document.activeElement) ? document.activeElement : all[0]);
      if (!el) return "";
      el.scrollIntoView({ block: "center" });
      await (${POINTER})(${JSON.stringify(label)}, el);
      el.focus();
      return "ok";
    })()`;
    if ((await evaluate(send, sid, expr)) !== "ok") return "រកមិនឃើញកន្លែងវាយទេ";
    await send("Input.insertText", { text }, sid);
    return "បានវាយរួច";
  });
}

const KEYS = {
  Enter: { code: "Enter", vk: 13, text: "\r" },
  Backspace: { code: "Backspace", vk: 8, text: "" },
  Tab: { code: "Tab", vk: 9, text: "" },
} as const;
export type BrowserKey = keyof typeof KEYS;

/** The person's own typing, for phones where the live view cannot raise a keyboard. Never logged. */
export async function sendInput(
  userId: string,
  targetId: string,
  input: { text?: string | undefined; key?: BrowserKey | undefined },
) {
  await inPage(userId, targetId, async (send, sid) => {
    if (input.text) await send("Input.insertText", { text: input.text }, sid);
    if (input.key) {
      const k = KEYS[input.key];
      const base = { key: input.key, code: k.code, windowsVirtualKeyCode: k.vk };
      await send(
        "Input.dispatchKeyEvent",
        { type: k.text ? "keyDown" : "rawKeyDown", ...base, ...(k.text ? { text: k.text } : {}) },
        sid,
      );
      await send("Input.dispatchKeyEvent", { type: "keyUp", ...base }, sid);
    }
  });
}

export async function endSession(userId: string) {
  const { data: row } = await supabaseAdmin
    .from("browser_sessions")
    .select("account_id,session_id")
    .eq("user_id", userId)
    .maybeSingle();
  if (!row?.session_id || !row.account_id) return;
  const { account, key } = await loadAccount(userId, row.account_id);
  const projectId = account.extra["project_id"] as string | undefined;
  if (account.provider === "steel") {
    await api("steel", key, `/sessions/${row.session_id}/release`, { method: "POST" });
  } else {
    await api("browserbase", key, `/sessions/${row.session_id}`, {
      method: "POST",
      body: JSON.stringify({ status: "REQUEST_RELEASE", ...(projectId ? { projectId } : {}) }),
    });
  }
  await supabaseAdmin.from("browser_sessions").update({ session_id: null }).eq("user_id", userId);
  await supabaseAdmin.from("browser_tabs").delete().eq("user_id", userId);
}
