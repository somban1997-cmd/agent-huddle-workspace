// Runs agent turns, carries out the actions agents ask for, and writes the meeting report.
import type { SupabaseClient } from "@supabase/supabase-js";

import type { Database } from "@/integrations/supabase/types";

import { loadAccount, toProvider } from "./accounts.server";
import * as browser from "./browser.server";
import {
  accountOrder,
  assertSupportedTask,
  AUTO_MODEL,
  modelOnAccount,
  selectModel,
  TASK_LABELS,
  type ModelSelection,
} from "./model-selection";
import { callModel, listModels } from "./providers.server";
import {
  decideAction,
  describeAction,
  isAgentVisible,
  meetingStopReason,
  mentionedIds,
  nextSpeaker,
  parseActions,
  planTeam,
  type AgentAction,
  type Permission,
  type StopReason,
} from "./rules";

type Db = SupabaseClient<Database>;
export type Ctx = { supabase: Db; userId: string };
type Role = { agent_id: string; role: string };
type Agent = {
  id: string;
  name: string;
  instructions: string;
  account_id: string | null;
  model: string;
  kind: string;
  skills: string[];
};

const TEAM_COLORS = ["blue", "green", "amber", "red", "violet"];

/** Outside a meeting the person is steering directly: small things run, big things ask first. */
const CHAT_PERMISSION: Permission = "small";

async function log(
  ctx: Ctx,
  row: {
    kind: string;
    summary: string;
    agent?: Agent | undefined;
    chatId?: string | undefined;
    meetingId?: string | undefined;
    cost?: number;
  },
) {
  await ctx.supabase.from("activity_log").insert({
    kind: row.kind,
    summary: row.summary.slice(0, 500),
    agent_id: row.agent?.id ?? null,
    agent_name: row.agent?.name ?? null,
    chat_id: row.chatId ?? null,
    meeting_id: row.meetingId ?? null,
    cost_usd: row.cost ?? 0,
  });
}

const TOOL_GUIDE = `
You can act by adding fenced blocks to your reply, at most 3 per reply, each exactly like:
\`\`\`action
{"tool":"create_task","title":"...","detail":"...","size":"small"}
\`\`\`
Tools:
- create_task {title, detail, size: "small"|"big"} — record work to be done. Use "big" for anything costly, public or hard to undo.
- browser_open {url} — open your own tab in the shared cloud browser.
- browser_read {} — read the text of your tab; the text arrives in the conversation.
- browser_click {text} — click the link or button showing that text.
- browser_type {text, into} — type into the field whose label or placeholder contains "into".
- browser_close {} — close your tab.
When the person asks you to open, check, log in to or post on a website, do it with these tools in this reply rather than describing it. browser_open accepts a site name ("facebook") or search words too.
You see an action's result only in your next turn, as a 🌐 line. Never say you opened, logged in, posted or finished something unless a 🌐 line in the conversation shows it happened.
If a page needs a login, a password or a captcha, open it, then ask the person to take control in the browser panel and sign in themselves; never ask for passwords in chat.`;

const TEAM_GUIDE = `
You are Ban Agent, the person's chief of staff, and the only one who can add agents:
- create_team {team, agents: [{name, role, instructions, skills: [...]}]} — add up to 8 new agents at once and open a group chat with them.
When the person asks for a team or for help running something (a shop, a page, a project), do not ask them to design it: work out which roles the work needs and create them in this reply. Give each agent one clear focus that does not overlap the others, a short one-word name, instructions of 2 to 4 sentences describing its job and how it works with the others, and 3 to 5 concrete skills (each a short phrase for something it does well, fitted to the person's business). Write instructions and skills in the person's language. Do not create an agent that already exists; hand work to existing agents instead. After creating a team, say in a few lines who does what and what the person can ask them first.`;

function systemPrompt(o: {
  agent: Agent;
  /** Names of every agent the person already has; given to Ban Agent only. */
  roster?: string[];
  teammates: { name: string; role?: string | undefined }[];
  meeting?:
    { topic: string; role: string; permission: Permission; minutesLeft: number } | undefined;
  permission: Permission;
}) {
  const parts = [
    `You are ${o.agent.name}, an AI agent in the Somban workspace. You are connected and working; never say you lack an account or a model.`,
    o.agent.instructions,
    o.agent.skills.length
      ? `Your skills, which you apply to the work without being asked:\n${o.agent.skills.map((k) => `- ${k}`).join("\n")}`
      : "",
    o.teammates.length
      ? `Teammates in this conversation: ${o.teammates.map((t) => (t.role ? `${t.name} (${t.role})` : t.name)).join(", ")}. To hand work to one of them or ask them something, write @Name followed by the request. Divide the work instead of repeating each other.`
      : "",
    o.meeting
      ? `This is a meeting. Topic: "${o.meeting.topic}". Your role: ${o.meeting.role}. About ${o.meeting.minutesLeft} minute(s) remain. Speak from your role: what causes the problem, how to solve it, what the risks are. Build on or challenge what others said, add something new each turn, and keep it under 150 words.`
      : "",
    o.permission === "advise"
      ? "You may only advise. Do not attempt any action."
      : TOOL_GUIDE +
        (o.agent.kind === "ban"
          ? TEAM_GUIDE +
            `\nAgents that already exist: ${o.roster?.length ? o.roster.join(", ") : "none yet"}.`
          : "") +
        (o.permission === "small"
          ? "\nSmall actions run at once. Big actions, clicks and typing wait for the person's approval."
          : "\nYou are trusted to decide and carry out everything yourself."),
    "Reply in the language the person uses, in short, clear and natural sentences. Answer the person's latest request first. Write only your own message, without your name in front.",
    "Somban supports text replies and the listed actions only. It cannot render image, audio or video files. Never claim to have generated a video or invent a download link; you can write scripts and storyboards instead.",
  ];
  return parts.filter(Boolean).join("\n\n");
}

async function transcript(ctx: Ctx, chatId: string) {
  const { data } = await ctx.supabase
    .from("messages")
    .select("role,agent_name,content")
    .eq("chat_id", chatId)
    .order("created_at", { ascending: false })
    .limit(80);
  return (data ?? [])
    .filter((m) => isAgentVisible(m.role, m.content))
    .slice(0, 40)
    .reverse()
    .map((m) => {
      const who =
        m.role === "user" ? "Person" : m.role === "system" ? "System" : (m.agent_name ?? "Agent");
      return `[${who}]: ${m.content}`;
    })
    .join("\n\n");
}

export async function executeAction(
  ctx: Ctx,
  agent: Agent,
  a: AgentAction,
  where: { chatId?: string | undefined; meetingId?: string | undefined },
): Promise<string> {
  if (a.tool === "create_task") {
    await ctx.supabase.from("tasks").insert({
      title: a.title.slice(0, 200),
      detail: a.detail ?? "",
      agent_id: agent.id,
      chat_id: where.chatId ?? null,
      meeting_id: where.meetingId ?? null,
      created_by: agent.name,
    });
    return "បានបង្កើត task";
  }
  if (a.tool === "create_team") {
    const { data: all } = await ctx.supabase.from("agents").select("name");
    const existing = (all ?? []).map((x) => x.name);
    const team = planTeam(a.agents, existing);
    if (!team.length) return "មិនបានបង្កើត Agent ថ្មីទេ (ឈ្មោះមានរួចហើយ ឬគ្មានឈ្មោះ)";
    const { data: made, error } = await ctx.supabase
      .from("agents")
      .insert(
        team.map((t, i) => ({
          name: t.name,
          instructions: t.instructions,
          skills: t.skills,
          // New agents work on the same account as Ban Agent and pick their model per task.
          account_id: agent.account_id,
          model: AUTO_MODEL,
          color: TEAM_COLORS[(existing.length + i) % TEAM_COLORS.length] ?? "blue",
        })),
      )
      .select("id,name");
    if (error || !made) throw new Error("រក្សាទុក Agent មិនបានទេ");
    const title = (typeof a.team === "string" && a.team.trim().slice(0, 48)) || "ក្រុមការងារ";
    await ctx.supabase
      .from("chats")
      .insert({ title, kind: "group", agent_ids: [agent.id, ...made.map((m) => m.id)] });
    return `បានបង្កើត Agent ${made.length}៖ ${team.map((t) => `${t.name} (${t.skills.length} skill)`).join(", ")}។ បានបើក chat ក្រុម «${title}»។`;
  }
  if (a.tool === "browser_open") {
    await browser.openTab(ctx.userId, a.url, { label: agent.name, agentId: agent.id });
    return "បានបើក tab";
  }
  const tab = await browser.agentTabId(ctx.userId, agent.id);
  if (!tab) return "Agent នេះមិនទាន់មាន tab ទេ";
  if (a.tool === "browser_read") {
    await new Promise((r) => setTimeout(r, 1500));
    return (await browser.readPage(ctx.userId, tab)).slice(0, 3000);
  }
  if (a.tool === "browser_click") return browser.clickText(ctx.userId, tab, a.text, agent.name);
  if (a.tool === "browser_type")
    return browser.typeText(ctx.userId, tab, a.text, a.into, agent.name);
  await browser.closeTab(ctx.userId, tab);
  return "បានបិទ tab";
}

async function loadAgents(ctx: Ctx, ids: string[]): Promise<Agent[]> {
  if (!ids.length) return [];
  const { data } = await ctx.supabase
    .from("agents")
    .select("id,name,instructions,account_id,model,kind,skills")
    .in("id", ids);
  return (data ?? []) as Agent[];
}

type Switch = { from: string; to: string; reason: string };

/**
 * Gets one reply for an agent. Its own account is tried first; when that fails (bad key, quota,
 * no answer) the person's other AI accounts are tried in turn, so the agent keeps working.
 */
async function askModel(ctx: Ctx, agent: Agent, task: string, system: string, prompt: string) {
  assertSupportedTask(task, agent.instructions);
  const { data } = await ctx.supabase
    .from("ai_accounts")
    .select("id,provider,label,status")
    .order("created_at");
  const accounts = data ?? [];
  const order = accountOrder(agent.account_id, accounts);
  if (!order.length) {
    throw new Error(`${agent.name} មិនទាន់មាន account AI ទេ។ សូមភ្ជាប់ account ក្នុង Settings។`);
  }
  const labelOf = (id: string) => {
    const a = accounts.find((x) => x.id === id);
    return a?.label || a?.provider || "account";
  };
  let failed: { label: string; reason: string } | null = null;
  for (const id of order) {
    try {
      const { account, key } = await loadAccount(ctx.userId, id);
      const provider = toProvider(account, key);
      const cached = account.extra["models"];
      const models = Array.isArray(cached)
        ? cached.filter((m): m is string => typeof m === "string")
        : [];
      // An agent saved without a model behaves as Auto rather than being unable to answer.
      const configured = modelOnAccount(agent.model, id === agent.account_id, models);
      // Old accounts can discover their catalog without the person having to re-connect.
      const available =
        configured === AUTO_MODEL && models.length === 0 ? await listModels(provider) : models;
      const selection = selectModel({
        configured,
        provider: account.provider,
        models: available,
        task,
        instructions: agent.instructions,
      });
      const reply = await callModel(provider, selection.model, system, prompt);
      const switched: Switch | null = failed
        ? { from: failed.label, to: labelOf(id), reason: failed.reason }
        : null;
      return { reply, selection, switched };
    } catch (e) {
      failed ??= { label: labelOf(id), reason: e instanceof Error ? e.message : "error" };
    }
  }
  const others = order.length - 1;
  throw new Error(
    others > 0
      ? `${failed?.label}: ${failed?.reason} (បានសាក account ផ្សេង ${others} ទៀត តែមិនដើរដែរ)`
      : (failed?.reason ?? "error"),
  );
}

async function recordSelection(
  ctx: Ctx,
  agent: Agent,
  selection: ModelSelection,
  switched: Switch | null,
  chatId: string,
  meetingId?: string,
) {
  if (switched) {
    const summary = `🔁 ${agent.name} · ${switched.from} មិនដើរ → ប្ដូរទៅ ${switched.to} · ${selection.model}`;
    await ctx.supabase.from("messages").insert({
      chat_id: chatId,
      role: "system",
      content: `${summary}\n${switched.reason.slice(0, 200)}`,
    });
    await log(ctx, { kind: "account_switched", summary, agent, chatId, meetingId });
    return;
  }
  if (!selection.automatic) return;
  const summary = `${agent.name} · Auto → ${selection.model} · ${TASK_LABELS[selection.task]}`;
  await ctx.supabase.from("messages").insert({ chat_id: chatId, role: "system", content: summary });
  await log(ctx, { kind: "model_selected", summary, agent, chatId, meetingId });
}

/** One agent speaks once in a chat. Returns the cost and any teammates it handed work to. */
export async function runAgentTurn(
  ctx: Ctx,
  o: {
    chatId: string;
    agentId: string;
    meeting?: { id: string; topic: string; roles: Role[]; permission: Permission; endsAt: number };
  },
) {
  const { data: chat } = await ctx.supabase
    .from("chats")
    .select("id,agent_ids")
    .eq("id", o.chatId)
    .maybeSingle();
  if (!chat) throw new Error("រកមិនឃើញ chat ទេ។");
  const agents = await loadAgents(ctx, [...new Set([...chat.agent_ids, o.agentId])]);
  const agent = agents.find((a) => a.id === o.agentId);
  if (!agent) throw new Error("រកមិនឃើញ agent ទេ។");
  const { data: latest } = await ctx.supabase
    .from("messages")
    .select("content")
    .eq("chat_id", o.chatId)
    .eq("role", "user")
    .order("created_at", { ascending: false })
    .limit(1)
    .maybeSingle();
  const permission = o.meeting?.permission ?? CHAT_PERMISSION;
  const roleOf = (id: string) => o.meeting?.roles.find((r) => r.agent_id === id)?.role;
  let roster: string[] = [];
  if (agent.kind === "ban") {
    const { data: all } = await ctx.supabase.from("agents").select("name").neq("kind", "ban");
    roster = (all ?? []).map((x) => x.name);
  }
  const system = systemPrompt({
    agent,
    roster,
    permission,
    teammates: agents
      .filter((a) => a.id !== agent.id)
      .map((a) => ({ name: a.name, role: roleOf(a.id) })),
    meeting: o.meeting && {
      topic: o.meeting.topic,
      role: roleOf(agent.id) ?? "participant",
      permission,
      minutesLeft: Math.max(0, Math.ceil((o.meeting.endsAt - Date.now()) / 60_000)),
    },
  });
  const prompt = `Conversation so far:\n\n${(await transcript(ctx, o.chatId)) || "(empty)"}\n\nNow write your next message as ${agent.name}.`;
  const { reply, selection, switched } = await askModel(
    ctx,
    agent,
    latest?.content ?? o.meeting?.topic ?? "",
    system,
    prompt,
  );
  const { clean, actions } = parseActions(reply.text);
  await recordSelection(ctx, agent, selection, switched, o.chatId, o.meeting?.id);

  await ctx.supabase.from("messages").insert({
    chat_id: o.chatId,
    role: "agent",
    agent_id: agent.id,
    agent_name: agent.name,
    content: clean || "…",
  });
  await ctx.supabase
    .from("chats")
    .update({ updated_at: new Date().toISOString() })
    .eq("id", o.chatId);
  const where = { chatId: o.chatId, meetingId: o.meeting?.id };
  await log(ctx, {
    kind: "message",
    summary: clean.slice(0, 200) || "…",
    agent,
    cost: reply.costUsd,
    ...where,
  });

  if (o.meeting) {
    const { data: m } = await ctx.supabase
      .from("meetings")
      .select("spent_usd,turn_count,status")
      .eq("id", o.meeting.id)
      .single();
    await ctx.supabase
      .from("meetings")
      .update({
        spent_usd: Number(m?.spent_usd ?? 0) + reply.costUsd,
        turn_count: (m?.turn_count ?? 0) + 1,
      })
      .eq("id", o.meeting.id);
    // An emergency stop that landed while the model was thinking cancels this turn's actions.
    if (m?.status !== "running")
      return { costUsd: reply.costUsd, mentions: [] as string[], acted: false };
  }

  let acted = false;
  for (const action of actions) {
    const decision = decideAction(permission, action, agent.kind === "ban");
    if (decision === "skip") continue;
    if (decision === "ask") {
      await ctx.supabase.from("tasks").insert({
        title: describeAction(action),
        detail: action.tool === "create_task" ? (action.detail ?? "") : "",
        status: "needs_approval",
        agent_id: agent.id,
        chat_id: o.chatId,
        meeting_id: o.meeting?.id ?? null,
        action: action as never,
        created_by: agent.name,
      });
      await log(ctx, {
        kind: "approval_requested",
        summary: describeAction(action),
        agent,
        ...where,
      });
      continue;
    }
    let result: string;
    try {
      result = await executeAction(ctx, agent, action, where);
    } catch (e) {
      result =
        e instanceof Error && e.message === "NO_BROWSER_ACCOUNT"
          ? "មិនទាន់ភ្ជាប់ browser ទេ"
          : `បរាជ័យ: ${e instanceof Error ? e.message : ""}`;
    }
    await log(ctx, {
      kind: action.tool,
      summary: `${describeAction(action)} → ${result.slice(0, 160)}`,
      agent,
      ...where,
    });
    if (action.tool === "create_team") {
      await ctx.supabase.from("messages").insert({
        chat_id: o.chatId,
        role: "system",
        content: `👥 ${agent.name} · ${result}`,
      });
    }
    if (action.tool.startsWith("browser_")) {
      if (action.tool !== "browser_close") acted = true;
      await ctx.supabase.from("messages").insert({
        chat_id: o.chatId,
        role: "system",
        content: `🌐 ${agent.name} · ${describeAction(action)}\n${result}`,
      });
    }
  }
  return {
    costUsd: reply.costUsd,
    /** A browser step ran, so the agent should look at the result and carry on. */
    acted,
    mentions: mentionedIds(
      clean,
      agents.filter((a) => a.id !== agent.id),
    ),
  };
}

async function loadMeeting(ctx: Ctx, id: string) {
  const { data } = await ctx.supabase.from("meetings").select("*").eq("id", id).maybeSingle();
  if (!data) throw new Error("រកមិនឃើញការប្រជុំទេ។");
  return { ...data, roles: (data.roles ?? []) as unknown as Role[] };
}

export async function meetingTurn(
  ctx: Ctx,
  meetingId: string,
): Promise<{ stop: StopReason | null; error?: string }> {
  const m = await loadMeeting(ctx, meetingId);
  const endsAt = new Date(m.ends_at).getTime();
  const check = () =>
    meetingStopReason({
      status: m.status,
      endsAt,
      now: Date.now(),
      spentUsd: Number(m.spent_usd),
      budgetUsd: Number(m.budget_usd),
    });
  const before = check();
  if (before) return { stop: before };
  const speaker = nextSpeaker(m.roles, m.turn_count);
  if (!speaker) return { stop: "stopped" };
  try {
    const r = await runAgentTurn(ctx, {
      chatId: m.chat_id,
      agentId: speaker.agent_id,
      meeting: {
        id: m.id,
        topic: m.topic,
        roles: m.roles,
        permission: m.permission as Permission,
        endsAt,
      },
    });
    m.spent_usd = Number(m.spent_usd) + r.costUsd;
    return { stop: check() };
  } catch (e) {
    const msg = e instanceof Error ? e.message : "error";
    await ctx.supabase
      .from("messages")
      .insert({ chat_id: m.chat_id, role: "system", content: `⚠️ ${msg}` });
    await ctx.supabase
      .from("meetings")
      .update({ turn_count: m.turn_count + 1 })
      .eq("id", m.id);
    return { stop: null, error: msg };
  }
}

type Report = {
  summary: string;
  causes: string[];
  solutions: { title: string; detail: string; owner?: string | undefined }[];
  risks: string[];
  takeaways: string[];
};

/** Writes the final report. Unless stopped by hand, follows through according to the permission. */
export async function finishMeeting(ctx: Ctx, meetingId: string, reason: StopReason | "error") {
  const m = await loadMeeting(ctx, meetingId);
  const agents = await loadAgents(
    ctx,
    m.roles.map((r) => r.agent_id),
  );
  const writer = agents.find((a) => a.account_id) ?? agents[0];
  let report: Report | { error: string };
  let cost = 0;
  try {
    if (!writer) throw new Error("គ្មាន agent ណាអាចសរសេរ report បានទេ។");
    const {
      reply: r,
      selection,
      switched,
    } = await askModel(
      ctx,
      writer,
      "Write a meeting report and analysis",
      'You write meeting reports. Answer with one JSON object only, no prose and no code fence, shaped as {"summary": string, "causes": string[], "solutions": [{"title": string, "detail": string, "owner": string}], "risks": string[], "takeaways": string[]}. Give 3 to 5 numbered-quality solutions, most important first; "owner" is the participant best placed to do it. Write in the language of the meeting.',
      `Meeting topic: ${m.topic}\nParticipants: ${m.roles.map((x) => `${agents.find((a) => a.id === x.agent_id)?.name} (${x.role})`).join(", ")}\n\nTranscript:\n\n${await transcript(ctx, m.chat_id)}`,
    );
    await recordSelection(ctx, writer, selection, switched, m.chat_id, m.id);
    cost = r.costUsd;
    const json = r.text.slice(r.text.indexOf("{"), r.text.lastIndexOf("}") + 1);
    const p = JSON.parse(json) as Partial<Report>;
    report = {
      summary: String(p.summary ?? ""),
      causes: (p.causes ?? []).map(String),
      solutions: (p.solutions ?? []).map((s) => ({
        title: String(s.title),
        detail: String(s.detail ?? ""),
        owner: s.owner,
      })),
      risks: (p.risks ?? []).map(String),
      takeaways: (p.takeaways ?? []).map(String),
    };
  } catch (e) {
    report = { error: e instanceof Error ? e.message : "report failed" };
  }
  const byHand = reason === "stopped";
  await ctx.supabase
    .from("meetings")
    .update({
      status: byHand ? "stopped" : "done",
      stop_reason: m.stop_reason ?? reason,
      report: report as never,
      spent_usd: Number(m.spent_usd) + cost,
    })
    .eq("id", m.id);
  await log(ctx, {
    kind: "report",
    summary: `Report៖ ${m.topic}`,
    agent: writer,
    chatId: m.chat_id,
    meetingId: m.id,
    cost,
  });

  // A meeting that already has a report was followed through once; never do it twice.
  if (!byHand && !m.report && "solutions" in report && m.permission !== "advise") {
    for (const s of report.solutions) {
      const owner = agents.find((a) => s.owner && a.name.toLowerCase() === s.owner.toLowerCase());
      await ctx.supabase.from("tasks").insert({
        title: s.title.slice(0, 200),
        detail: s.detail,
        status: m.permission === "full" ? "todo" : "needs_approval",
        agent_id: owner?.id ?? null,
        chat_id: m.chat_id,
        meeting_id: m.id,
        created_by: owner?.name ?? "meeting",
      });
    }
    await log(ctx, {
      kind: "follow_through",
      summary: `${report.solutions.length} task ពីការប្រជុំ (${m.permission === "full" ? "ចាប់ផ្តើមភ្លាម" : "រង់ចាំការអនុញ្ញាត"})`,
      chatId: m.chat_id,
      meetingId: m.id,
    });
  }
}

export async function resolveApproval(ctx: Ctx, taskId: string, approve: boolean) {
  const { data: t } = await ctx.supabase.from("tasks").select("*").eq("id", taskId).maybeSingle();
  if (!t || t.status !== "needs_approval") throw new Error("Task នេះមិនរង់ចាំការអនុញ្ញាតទេ។");
  const agent = t.agent_id ? (await loadAgents(ctx, [t.agent_id]))[0] : undefined;
  const where = { chatId: t.chat_id ?? undefined, meetingId: t.meeting_id ?? undefined };
  if (!approve) {
    await ctx.supabase.from("tasks").update({ status: "rejected" }).eq("id", taskId);
    await log(ctx, { kind: "rejected", summary: t.title, agent, ...where });
    return;
  }
  const action = t.action as unknown as AgentAction | null;
  let status = "todo";
  let note = "";
  if (action && action.tool !== "create_task" && agent) {
    note = await executeAction(ctx, agent, action, where);
    status = "done";
    // The agent learns what really happened from this line, as with steps it runs itself.
    if (action.tool.startsWith("browser_") && t.chat_id) {
      await ctx.supabase.from("messages").insert({
        chat_id: t.chat_id,
        role: "system",
        content: `🌐 ${agent.name} · ${describeAction(action)}\n${note}`,
      });
    }
  }
  await ctx.supabase.from("tasks").update({ status }).eq("id", taskId);
  await log(ctx, {
    kind: "approved",
    summary: `${t.title}${note ? ` → ${note.slice(0, 160)}` : ""}`,
    agent,
    ...where,
  });
}
