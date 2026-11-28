import { useQueryClient } from "@tanstack/react-query";
import { ArrowLeft, Check, Globe, OctagonX, Send, Users, X } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { toast } from "sonner";

import { resolveApproval } from "@/lib/somban.functions";

import {
  AGENT_COLORS,
  money,
  ui,
  useAgents,
  useChats,
  useMeetings,
  useMessages,
  useTasks,
  useUi,
  type Agent,
  type Meeting,
  type Report,
  type Task,
} from "./data";
import { emergencyStop, sendToChat, writeReport } from "./runner";

const PERMISSION_LABEL: Record<string, string> = {
  advise: "ណែនាំប៉ុណ្ណោះ",
  small: "តូចធ្វើឯង · ធំសុំជាមុន",
  full: "ធ្វើទាំងអស់ដោយខ្លួនឯង",
};
const STOP_LABEL: Record<string, string> = {
  time: "អស់ម៉ោង",
  budget: "ដល់ដែនកំណត់ចំណាយ",
  emergency: "បញ្ឈប់បន្ទាន់",
  stopped: "បានបញ្ឈប់",
  error: "មានបញ្ហាជាមួយ AI",
};

export function ChatPane({ chatId }: { chatId: string }) {
  const qc = useQueryClient();
  const { busy, browser } = useUi();
  const chat = (useChats().data ?? []).find((c) => c.id === chatId);
  const agents = useAgents().data ?? [];
  const messages = useMessages(chatId).data ?? [];
  const meeting = (useMeetings().data ?? []).find((m) => m.chat_id === chatId);
  const approvals = (useTasks().data ?? []).filter(
    (t) => t.chat_id === chatId && t.status === "needs_approval",
  );
  const [text, setText] = useState("");
  const end = useRef<HTMLDivElement>(null);
  const working = busy[chatId];

  useEffect(() => {
    end.current?.scrollIntoView({ block: "end" });
  }, [messages.length, working, meeting?.report]);

  if (!chat) return null;
  const members = agents.filter((a) => chat.agent_ids.includes(a.id));
  const live = meeting?.status === "running";

  function send() {
    const t = text.trim();
    if (!t || !chat) return;
    setText("");
    void sendToChat(qc, chat, agents, t, live);
  }

  return (
    <section className="flex min-w-0 flex-1 flex-col border-r bg-background last:border-r-0">
      <header className="flex h-[34px] shrink-0 items-center gap-2 border-b bg-panel pr-1.5 pl-3">
        <button
          className="text-muted-foreground md:hidden"
          aria-label="ត្រឡប់"
          onClick={() => ui.close(chatId)}
        >
          <ArrowLeft className="size-4" />
        </button>
        <span className="truncate font-semibold">
          {chat.title || members.map((m) => m.name).join(", ") || "Chat"}
        </span>
        <div className="flex min-w-0 items-center gap-1 overflow-hidden">
          {members.map((a) => (
            <button
              key={a.id}
              onClick={() => ui.set({ dialog: { type: "agent", id: a.id } })}
              className="tag shrink-0 gap-1 bg-secondary text-muted-foreground hover:text-foreground"
              title={a.model}
            >
              <span className={`size-1.5 rounded-full ${AGENT_COLORS[a.color] ?? "bg-primary"}`} />
              {a.name}
            </button>
          ))}
        </div>
        <div className="ml-auto flex items-center">
          <IconBtn
            label="បន្ទប់ប្រជុំ"
            onClick={() => ui.set({ dialog: { type: "meeting", agentIds: chat.agent_ids } })}
          >
            <Users className="size-3.5" />
          </IconBtn>
          <IconBtn label="Browser" active={browser} onClick={() => ui.set({ browser: !browser })}>
            <Globe className="size-3.5" />
          </IconBtn>
          <IconBtn label="បិទ" onClick={() => ui.close(chatId)}>
            <X className="size-3.5" />
          </IconBtn>
        </div>
      </header>

      {meeting && <MeetingBar meeting={meeting} />}

      <div className="min-h-0 flex-1 overflow-y-auto px-4 py-3">
        {messages.length === 0 && (
          <p className="mt-10 text-center text-muted-foreground">
            សរសេរសារដំបូងរបស់អ្នក។ ប្រើ @ឈ្មោះ ដើម្បីហៅ agent ជាក់លាក់។
          </p>
        )}
        {messages.map((m) => {
          if (m.role === "system") {
            return (
              <div
                key={m.id}
                className="my-2 rounded-md border border-dashed bg-sunken px-2.5 py-1.5 font-mono text-[11px] whitespace-pre-wrap text-muted-foreground"
              >
                {m.content}
              </div>
            );
          }
          const agent = agents.find((a) => a.id === m.agent_id);
          const role = meeting && roleOf(meeting, m.agent_id);
          return (
            <div key={m.id} className="mb-3">
              <div className="mb-0.5 flex items-center gap-1.5">
                <span
                  className={`size-2 rounded-full ${m.role === "user" ? "bg-muted-foreground" : (AGENT_COLORS[agent?.color ?? "blue"] ?? "bg-primary")}`}
                />
                <span className="font-semibold">
                  {m.role === "user" ? "ខ្ញុំ" : (m.agent_name ?? "Agent")}
                </span>
                {role && <span className="tag bg-violet-soft text-violet">{role}</span>}
                <span className="text-[11px] text-muted-foreground">
                  {new Date(m.created_at).toLocaleTimeString([], {
                    hour: "2-digit",
                    minute: "2-digit",
                  })}
                </span>
              </div>
              <div className="pl-3.5 leading-relaxed whitespace-pre-wrap">{m.content}</div>
            </div>
          );
        })}
        {working && (
          <div className="flex items-center gap-2 text-muted-foreground">
            <span className="size-2 animate-pulse rounded-full bg-primary" />
            {working} កំពុងធ្វើការ…
          </div>
        )}
        {meeting?.report && <ReportCard report={meeting.report as Report} />}
        <div ref={end} />
      </div>

      {approvals.map((t) => (
        <Approval key={t.id} task={t} agents={agents} />
      ))}

      <div className="shrink-0 border-t bg-panel p-2">
        <div className="flex items-end gap-2 rounded-md border bg-sunken p-1.5 focus-within:border-primary">
          <textarea
            value={text}
            onChange={(e) => setText(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === "Enter" && !e.shiftKey && !e.nativeEvent.isComposing) {
                e.preventDefault();
                send();
              }
            }}
            rows={2}
            placeholder={live ? "ចូលរួមនិយាយក្នុងការប្រជុំ…" : "សរសេរសារ… (Enter ដើម្បីផ្ញើ)"}
            className="min-h-0 flex-1 resize-none bg-transparent px-1 outline-none placeholder:text-muted-foreground"
          />
          {working && !live ? (
            <button
              onClick={() => emergencyStop(qc)}
              className="flex h-7 items-center gap-1 rounded-md bg-destructive px-2 text-destructive-foreground"
            >
              <OctagonX className="size-3.5" /> បញ្ឈប់
            </button>
          ) : (
            <button
              onClick={send}
              aria-label="ផ្ញើ"
              className="flex size-7 items-center justify-center rounded-md bg-primary text-primary-foreground"
            >
              <Send className="size-3.5" />
            </button>
          )}
        </div>
      </div>
    </section>
  );
}

function roleOf(m: Meeting, agentId: string | null) {
  return (m.roles as { agent_id: string; role: string }[]).find((r) => r.agent_id === agentId)
    ?.role;
}

function IconBtn({
  label,
  active,
  onClick,
  children,
}: {
  label: string;
  active?: boolean;
  onClick: () => void;
  children: React.ReactNode;
}) {
  return (
    <button
      title={label}
      aria-label={label}
      onClick={onClick}
      className={`flex size-6 items-center justify-center rounded-md hover:bg-accent ${active ? "text-primary" : "text-muted-foreground"}`}
    >
      {children}
    </button>
  );
}

function MeetingBar({ meeting }: { meeting: Meeting }) {
  const qc = useQueryClient();
  const [now, setNow] = useState(Date.now());
  const live = meeting.status === "running";
  useEffect(() => {
    if (!live) return;
    const t = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(t);
  }, [live]);
  const left = Math.max(0, Math.floor((new Date(meeting.ends_at).getTime() - now) / 1000));
  const spent = Number(meeting.spent_usd);
  const budget = Number(meeting.budget_usd);

  return (
    <div className="flex shrink-0 flex-wrap items-center gap-x-3 gap-y-1 border-b bg-sunken px-3 py-1.5">
      {live ? (
        <span className="tag bg-primary-soft font-mono text-primary">
          ● {Math.floor(left / 60)}:{String(left % 60).padStart(2, "0")}
        </span>
      ) : (
        <span
          className={`tag ${meeting.status === "done" ? "bg-green-soft text-green" : "bg-red-soft text-destructive"}`}
        >
          {STOP_LABEL[meeting.stop_reason ?? "stopped"] ?? "ចប់"}
        </span>
      )}
      <span className="tag bg-secondary text-muted-foreground">
        {PERMISSION_LABEL[meeting.permission]}
      </span>
      <div
        className="flex items-center gap-1.5 text-muted-foreground"
        title="ចំណាយ API (ប៉ាន់ស្មាន)"
      >
        <div className="h-1 w-20 overflow-hidden rounded-full bg-border">
          <div
            className={`h-full ${spent >= budget * 0.9 ? "bg-amber" : "bg-primary"}`}
            style={{ width: `${Math.min(100, (spent / budget) * 100)}%` }}
          />
        </div>
        <span className="font-mono text-[11px]">
          {money(spent)} / {money(budget)}
        </span>
      </div>
      <div className="ml-auto">
        {live ? (
          <button
            onClick={() => emergencyStop(qc)}
            className="flex h-6 items-center gap-1 rounded-md bg-destructive px-2 font-semibold text-destructive-foreground"
          >
            <OctagonX className="size-3.5" /> បញ្ឈប់បន្ទាន់
          </button>
        ) : (
          !meeting.report && (
            <button
              onClick={() => writeReport(qc, meeting)}
              className="h-6 rounded-md border bg-panel px-2 hover:bg-accent"
            >
              បង្កើត report
            </button>
          )
        )}
      </div>
    </div>
  );
}

function ReportCard({ report }: { report: Report }) {
  if (report.error) {
    return (
      <div className="mt-3 rounded-md border bg-red-soft p-3">
        សរសេរ report មិនបានទេ៖ {report.error}
      </div>
    );
  }
  const List = ({ title, items }: { title: string; items?: string[] | undefined }) =>
    items?.length ? (
      <div>
        <div className="label-caps mb-1">{title}</div>
        <ul className="list-disc space-y-0.5 pl-4">
          {items.map((x, i) => (
            <li key={i}>{x}</li>
          ))}
        </ul>
      </div>
    ) : null;
  return (
    <div className="mt-3 space-y-3 rounded-lg border bg-panel p-3.5 leading-relaxed">
      <div className="text-[15px] font-semibold">Report សរុបការប្រជុំ</div>
      {report.summary && <p className="text-muted-foreground">{report.summary}</p>}
      <List title="មូលហេតុ" items={report.causes} />
      {!!report.solutions?.length && (
        <div>
          <div className="label-caps mb-1">ដំណោះស្រាយ</div>
          <ol className="space-y-1.5">
            {report.solutions.map((s, i) => (
              <li key={i} className="flex gap-2">
                <span className="flex size-5 shrink-0 items-center justify-center rounded-full bg-primary font-mono text-[11px] text-primary-foreground">
                  {i + 1}
                </span>
                <div>
                  <span className="font-semibold">{s.title}</span>
                  {s.owner && (
                    <span className="tag ml-1.5 bg-secondary text-muted-foreground">{s.owner}</span>
                  )}
                  <div className="text-muted-foreground">{s.detail}</div>
                </div>
              </li>
            ))}
          </ol>
        </div>
      )}
      <List title="ហានិភ័យ" items={report.risks} />
      <List title="ចំណុចដែលគួរយក" items={report.takeaways} />
    </div>
  );
}

export function Approval({ task, agents }: { task: Task; agents: Agent[] }) {
  const qc = useQueryClient();
  const [busy, setBusy] = useState(false);
  async function decide(approve: boolean) {
    setBusy(true);
    const r = await resolveApproval({ data: { taskId: task.id, approve } }).catch(() => ({
      ok: false as const,
      error: "",
    }));
    if (!r.ok) toast.error(r.error || "ធ្វើមិនបានទេ។");
    setBusy(false);
    qc.invalidateQueries();
  }
  return (
    <div className="mx-2 mb-2 flex shrink-0 items-center gap-2 rounded-md border border-amber/45 bg-amber-soft px-3 py-2">
      <div className="min-w-0 flex-1">
        <div className="label-caps text-amber">
          {agents.find((a) => a.id === task.agent_id)?.name ?? task.created_by} សុំការអនុញ្ញាត
        </div>
        <div className="truncate font-semibold">{task.title}</div>
        {task.detail && <div className="line-clamp-2 text-muted-foreground">{task.detail}</div>}
      </div>
      <button
        disabled={busy}
        onClick={() => decide(false)}
        className="h-7 rounded-md border bg-panel px-2 hover:bg-accent disabled:opacity-50"
      >
        បដិសេធ
      </button>
      <button
        disabled={busy}
        onClick={() => decide(true)}
        className="flex h-7 items-center gap-1 rounded-md bg-primary px-2 text-primary-foreground disabled:opacity-50"
      >
        <Check className="size-3.5" /> អនុញ្ញាត
      </button>
    </div>
  );
}
