import { useQueryClient } from "@tanstack/react-query";
import { Check, Circle, Play, Trash2 } from "lucide-react";
import { useRef, useState } from "react";
import { toast } from "sonner";
import { useWebMCP } from "use-webmcp-tool";

import { supabase } from "@/integrations/supabase/client";
import { AUTO_MODEL } from "@/lib/model-selection";
import { runWebMCPTool } from "@/lib/webmcp-telemetry";

import { Approval } from "./ChatPane";
import {
  AGENT_COLORS,
  PROVIDER_NAMES,
  isAi,
  money,
  ui,
  useAccounts,
  useActivity,
  useAgents,
  useChats,
  useTasks,
  type Task,
} from "./data";
import { sendToChat } from "./runner";

const STATUS: Record<string, [string, string]> = {
  todo: ["ត្រូវធ្វើ", "bg-secondary text-muted-foreground"],
  doing: ["កំពុងធ្វើ", "bg-primary-soft text-primary"],
  done: ["រួចរាល់", "bg-green-soft text-green"],
  rejected: ["បដិសេធ", "bg-red-soft text-destructive"],
};

export function TasksView() {
  const qc = useQueryClient();
  const tasksQuery = useTasks();
  const tasks = tasksQuery.data ?? [];
  const agents = useAgents().data ?? [];
  const chats = useChats().data ?? [];
  const [title, setTitle] = useState("");
  const waiting = tasks.filter((t) => t.status === "needs_approval");
  const rest = tasks.filter((t) => t.status !== "needs_approval");
  const refresh = () => qc.invalidateQueries({ queryKey: ["tasks"] });

  /** One way to add a task, shared by the form and the browser-agent tool. */
  const adding = useRef(false);
  async function addTask(value: string): Promise<string> {
    if (typeof value !== "string" || !value.trim()) throw new Error("Title is required.");
    if (adding.current) throw new Error("A task is already being added; try again.");
    adding.current = true;
    try {
      const { error } = await supabase.from("tasks").insert({ title: value.trim() });
      if (error) throw new Error("The task could not be saved.");
      await refresh();
      return value.trim();
    } finally {
      adding.current = false;
    }
  }
  async function add(e: React.FormEvent): Promise<void> {
    e.preventDefault();
    if (!title.trim()) return;
    try {
      await addTask(title);
      setTitle("");
    } catch {
      toast.error("បន្ថែម task មិនបានទេ។");
    }
  }

  useWebMCP({
    name: "list_tasks",
    description: "List the tasks shown on the Somban task screen with their status and agent.",
    inputSchema: { type: "object", properties: {}, additionalProperties: false },
    annotations: { readOnlyHint: true, untrustedContentHint: true },
    execute: () =>
      runWebMCPTool("list_tasks", () => {
        if (tasksQuery.isPending) return "Tasks are still loading.";
        return tasks.length === 0
          ? "No tasks shown."
          : tasks
              .map((t) => {
                const agent = agents.find((a) => a.id === t.agent_id)?.name;
                return `${t.id}: [${t.status}] ${t.title}${agent ? ` — ${agent}` : ""}`;
              })
              .join("\n");
      }),
  });
  useWebMCP({
    name: "add_task",
    description: "Add a task with the given title to the Somban task list.",
    annotations: { untrustedContentHint: true },
    inputSchema: {
      type: "object",
      properties: { title: { type: "string", description: "Task title." } },
      required: ["title"],
      additionalProperties: false,
    },
    execute: ({ title: value }: { title: string }) =>
      runWebMCPTool("add_task", async () => `Added "${await addTask(value)}".`),
  });

  async function patch(id: string, row: Partial<Task>) {
    await supabase
      .from("tasks")
      .update({ ...row, updated_at: new Date().toISOString() })
      .eq("id", id);
    refresh();
  }
  /** Hands the task to its agent in that agent's own chat. */
  async function handOver(t: Task): Promise<void> {
    const agent = agents.find((a) => a.id === t.agent_id);
    if (!agent) return void toast.error("សូមជ្រើស agent សម្រាប់ task នេះជាមុន។");
    let chat = chats.find(
      (c) => c.kind === "direct" && c.agent_ids.length === 1 && c.agent_ids[0] === agent.id,
    );
    if (!chat) {
      const { data } = await supabase
        .from("chats")
        .insert({ title: agent.name, kind: "direct", agent_ids: [agent.id] })
        .select("*")
        .single();
      if (!data) return void toast.error("បើក chat មិនបានទេ។");
      chat = data;
      await qc.invalidateQueries({ queryKey: ["chats"] });
    }
    await patch(t.id, { status: "doing", chat_id: chat.id });
    ui.open(chat.id);
    void sendToChat(
      qc,
      chat,
      agents,
      `Task៖ ${t.title}${t.detail ? `\n\n${t.detail}` : ""}`,
      false,
    );
  }

  return (
    <div className="min-w-0 flex-1 overflow-y-auto">
      <div className="mx-auto max-w-4xl p-5">
        <h1 className="text-[15px] font-semibold">Task</h1>
        <form onSubmit={add} className="mt-3 flex gap-2">
          <input
            className="field"
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            placeholder="Task ថ្មី…"
          />
          <button className="h-7 shrink-0 rounded-md bg-primary px-3 text-primary-foreground">
            បន្ថែម
          </button>
        </form>
        {waiting.length > 0 && (
          <div className="mt-5">
            <div className="label-caps mb-2">រង់ចាំការអនុញ្ញាតពីអ្នក</div>
            <div className="-mx-2">
              {waiting.map((t) => (
                <Approval key={t.id} task={t} agents={agents} />
              ))}
            </div>
          </div>
        )}
        <div className="mt-5 divide-y rounded-lg border bg-panel">
          {rest.length === 0 && (
            <p className="p-6 text-center text-muted-foreground">មិនទាន់មាន task ទេ។</p>
          )}
          {rest.map((t) => (
            <div key={t.id} className="flex min-h-9 flex-wrap items-center gap-2 px-3 py-1.5">
              <button
                aria-label="សម្គាល់ថារួច"
                onClick={() => patch(t.id, { status: t.status === "done" ? "todo" : "done" })}
                className={t.status === "done" ? "text-green" : "text-muted-foreground"}
              >
                {t.status === "done" ? <Check className="size-4" /> : <Circle className="size-4" />}
              </button>
              <div className="min-w-40 flex-1">
                <div
                  className={
                    t.status === "done" ? "text-muted-foreground line-through" : "font-semibold"
                  }
                >
                  {t.title}
                </div>
                {t.detail && <div className="line-clamp-2 text-muted-foreground">{t.detail}</div>}
              </div>
              {t.created_by !== "user" && (
                <span className="text-[11px] text-muted-foreground">ពី {t.created_by}</span>
              )}
              <span className={`tag ${STATUS[t.status]?.[1]}`}>{STATUS[t.status]?.[0]}</span>
              <select
                className="field h-6 w-32"
                value={t.agent_id ?? ""}
                onChange={(e) => patch(t.id, { agent_id: e.target.value || null })}
              >
                <option value="">គ្មាន agent</option>
                {agents.map((a) => (
                  <option key={a.id} value={a.id}>
                    {a.name}
                  </option>
                ))}
              </select>
              <button
                title="ប្រគល់ឲ្យ agent"
                aria-label="ប្រគល់ឲ្យ agent"
                onClick={() => handOver(t)}
                className="flex size-6 items-center justify-center rounded-md text-primary hover:bg-accent"
              >
                <Play className="size-3.5" />
              </button>
              <button
                aria-label="លុប"
                onClick={async () => {
                  await supabase.from("tasks").delete().eq("id", t.id);
                  refresh();
                }}
                className="flex size-6 items-center justify-center rounded-md text-muted-foreground hover:bg-accent"
              >
                <Trash2 className="size-3.5" />
              </button>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}

const KIND: Record<string, string> = {
  message: "សារ",
  create_task: "Task",
  browser_open: "Browser",
  browser_read: "Browser",
  browser_click: "Browser",
  browser_type: "Browser",
  browser_close: "Browser",
  browser_end: "Browser",
  approval_requested: "សុំអនុញ្ញាត",
  approved: "អនុញ្ញាត",
  rejected: "បដិសេធ",
  report: "Report",
  follow_through: "ធ្វើតាម",
  meeting_start: "ប្រជុំ",
  emergency_stop: "បញ្ឈប់",
  account_switched: "ប្ដូរ account",
  create_team: "ក្រុម",
};

export function ActivityView() {
  const log = useActivity().data ?? [];
  const agents = useAgents().data ?? [];
  return (
    <div className="min-w-0 flex-1 overflow-y-auto">
      <div className="mx-auto max-w-4xl p-5">
        <h1 className="text-[15px] font-semibold">ប្រវត្តិសកម្មភាព</h1>
        <p className="mt-0.5 text-muted-foreground">
          រាល់អ្វីដែល agent បានធ្វើ ថ្មីបំផុតនៅខាងលើ។ ចំណាយជាការប៉ាន់ស្មាន។
        </p>
        <div className="mt-4 divide-y rounded-lg border bg-panel">
          {log.length === 0 && (
            <p className="p-6 text-center text-muted-foreground">មិនទាន់មានសកម្មភាពទេ។</p>
          )}
          {log.map((r) => {
            const agent = agents.find((a) => a.id === r.agent_id);
            return (
              <div key={r.id} className="flex min-h-[30px] items-start gap-2 px-3 py-1.5">
                <span className="w-28 shrink-0 font-mono text-[11px] text-muted-foreground">
                  {new Date(r.created_at).toLocaleString([], {
                    month: "short",
                    day: "numeric",
                    hour: "2-digit",
                    minute: "2-digit",
                  })}
                </span>
                <span className="flex w-24 shrink-0 items-center gap-1.5 truncate">
                  <span
                    className={`size-1.5 shrink-0 rounded-full ${agent ? (AGENT_COLORS[agent.color] ?? "bg-primary") : "bg-muted-foreground"}`}
                  />
                  {r.agent_name ?? "—"}
                </span>
                <span
                  className={`tag shrink-0 ${r.kind === "emergency_stop" ? "bg-red-soft text-destructive" : "bg-secondary text-muted-foreground"}`}
                >
                  {KIND[r.kind] ?? r.kind}
                </span>
                <span className="line-clamp-2 min-w-0 flex-1">{r.summary}</span>
                {Number(r.cost_usd) > 0 && (
                  <span className="shrink-0 font-mono text-[11px] text-muted-foreground">
                    {money(r.cost_usd)}
                  </span>
                )}
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
}

const STARTER: Record<string, [string, string]> = {
  claude: ["Claude", "violet"],
  gemini: ["Gemini", "blue"],
  openai: ["Codex", "green"],
  gateway: ["Gateway", "amber"],
};

/** First-run guide: connect an AI account, make an agent, start talking. */
export function Guide() {
  const qc = useQueryClient();
  const accounts = (useAccounts().data ?? []).filter(isAi);
  const agents = useAgents().data ?? [];

  async function starters(): Promise<void> {
    const rows = accounts
      .filter((a) => !agents.some((g) => g.account_id === a.id))
      .map((a) => ({
        name: STARTER[a.provider]?.[0] ?? PROVIDER_NAMES[a.provider] ?? "Agent",
        color: STARTER[a.provider]?.[1] ?? "blue",
        account_id: a.id,
        model: AUTO_MODEL,
        instructions: "",
      }));
    if (!rows.length) return ui.set({ dialog: { type: "agent" } });
    const { error } = await supabase.from("agents").insert(rows);
    if (error) return void toast.error("បង្កើត agent មិនបានទេ។");
    qc.invalidateQueries({ queryKey: ["agents"] });
  }

  const steps = [
    {
      done: accounts.length > 0,
      title: "ភ្ជាប់ account AI យ៉ាងហោចណាស់មួយ",
      text: "Claude, Gemini, Codex/OpenAI ឬ Gateway API។ អ្នកប្រើ key របស់អ្នកផ្ទាល់។",
      action: "បើក AI Accounts",
      run: () => ui.set({ view: "settings" }),
    },
    {
      done: agents.length > 0,
      title: "បង្កើត agent",
      text: "Agent មួយសម្រាប់ account នីមួយៗ រួចកែឈ្មោះ និង model តាមចិត្ត។",
      action: "បង្កើត agent ឲ្យខ្ញុំ",
      run: starters,
    },
    {
      done: false,
      title: "ចាប់ផ្តើម chat ឬបើកបន្ទប់ប្រជុំ",
      text: "ជ្រើស agent ច្រើនដើម្បីឲ្យពួកគេជជែក និងចែកការងារគ្នា។",
      action: "Chat ថ្មី",
      run: () => ui.set({ dialog: { type: "chat" } }),
    },
  ];
  const current = steps.findIndex((s) => !s.done);

  return (
    <div className="flex min-w-0 flex-1 items-center justify-center overflow-y-auto p-6">
      <div className="w-full max-w-md">
        <div className="font-mono text-[11px] text-primary">somban</div>
        <h1 className="mt-1 text-xl font-semibold">សូមស្វាគមន៍</h1>
        <p className="mt-1 mb-4 text-muted-foreground">បីជំហានដើម្បីចាប់ផ្តើម។</p>
        <div className="divide-y rounded-lg border bg-panel">
          {steps.map((s, i) => (
            <div key={i} className={`flex gap-3 p-3 ${i > current ? "opacity-50" : ""}`}>
              <span
                className={`flex size-5 shrink-0 items-center justify-center rounded-full font-mono text-[11px] ${s.done ? "bg-green-soft text-green" : i === current ? "bg-primary text-primary-foreground" : "bg-secondary text-muted-foreground"}`}
              >
                {s.done ? <Check className="size-3" /> : i + 1}
              </span>
              <div className="min-w-0 flex-1">
                <div className="font-semibold">{s.title}</div>
                <div className="text-muted-foreground">{s.text}</div>
                {i === current && (
                  <button
                    onClick={s.run}
                    className="mt-2 h-7 rounded-md bg-primary px-3 text-primary-foreground"
                  >
                    {s.action}
                  </button>
                )}
              </div>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
