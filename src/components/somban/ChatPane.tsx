import { useQueryClient } from "@tanstack/react-query";
import {
  ArrowLeft,
  ArrowUp,
  Check,
  Globe,
  Mic,
  MicOff,
  OctagonX,
  Plus,
  Users,
  X,
} from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { toast } from "sonner";

import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { supabase } from "@/integrations/supabase/client";
import { resolveApproval } from "@/lib/somban.functions";

import { Avatar } from "./Avatar";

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
  modelLabel,
} from "./data";
import { emergencyStop, sendToChat, writeReport } from "./runner";
import { appendSpoken, useDictation } from "./useDictation";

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
  /** Agents picked at the message box to answer the next message; empty means everyone here. */
  const [targets, setTargets] = useState<string[]>([]);
  const end = useRef<HTMLDivElement>(null);
  const working = busy[chatId];
  const voice = useDictation((phrase) => setText((t) => appendSpoken(t, phrase)));
  const stopVoice = voice.cancel;

  // Speech belongs to the chat it was started in.
  useEffect(() => stopVoice, [chatId, stopVoice]);

  useEffect(() => {
    end.current?.scrollIntoView({ block: "end" });
  }, [messages.length, working, meeting?.report]);

  if (!chat) return null;
  const members = agents.filter((a) => chat.agent_ids.includes(a.id));
  const live = meeting?.status === "running";
  const fixed = chat.kind === "meeting";

  async function setMembers(ids: string[]) {
    if (!chat) return;
    const { error } = await supabase
      .from("chats")
      .update({ agent_ids: ids, kind: fixed ? "meeting" : ids.length > 1 ? "group" : "direct" })
      .eq("id", chat.id);
    if (error) toast.error("ប្តូរ agent មិនបានទេ។");
    setTargets((t) => t.filter((id) => ids.includes(id)));
    qc.invalidateQueries({ queryKey: ["chats"] });
  }

  /** At the message box: an agent outside the chat joins it; one inside is picked to answer. */
  function pick(a: Agent) {
    if (!chat) return;
    if (!chat.agent_ids.includes(a.id)) {
      void setMembers([...chat.agent_ids, a.id]);
      // Joining keeps "everyone answers" unless specific agents were already picked.
      setTargets((t) => (t.length ? [...t, a.id] : t));
      return;
    }
    setTargets((t) => (t.includes(a.id) ? t.filter((x) => x !== a.id) : [...t, a.id]));
  }

  function send() {
    const t = text.trim();
    if (!t || !chat) return;
    if (!members.length) return void toast.error("សូមជ្រើស agent យ៉ាងហោចណាស់មួយនៅខាងក្រោម។");
    voice.cancel();
    setText("");
    void sendToChat(qc, chat, agents, t, live, targets);
  }

  const answering = targets.length ? members.filter((m) => targets.includes(m.id)) : members;

  return (
    <section className="flex min-w-0 flex-1 flex-col border-r bg-background last:border-r-0">
      <header className="flex h-11 shrink-0 items-center gap-2 border-b bg-panel pr-2 pl-4">
        <button
          className="text-muted-foreground md:hidden"
          aria-label="ត្រឡប់"
          onClick={() => ui.close(chatId)}
        >
          <ArrowLeft className="size-4" />
        </button>
        <span className="truncate text-[15px] font-semibold">
          {chat.title || members.map((m) => m.name).join(", ") || "Chat ថ្មី"}
        </span>
        <span className="shrink-0 text-muted-foreground">{members.length} agent</span>
        <div className="ml-auto flex items-center gap-0.5">
          <IconBtn
            label="បន្ទប់ប្រជុំ"
            onClick={() => ui.set({ dialog: { type: "meeting", agentIds: chat.agent_ids } })}
          >
            <Users className="size-4" />
          </IconBtn>
          <IconBtn label="Browser" active={browser} onClick={() => ui.set({ browser: !browser })}>
            <Globe className="size-4" />
          </IconBtn>
          <IconBtn label="បិទ" onClick={() => ui.close(chatId)}>
            <X className="size-4" />
          </IconBtn>
        </div>
      </header>

      <div className="flex shrink-0 flex-wrap items-center gap-1.5 border-b bg-panel px-4 py-2">
        {members.map((a) => {
          const atWork = working === a.name;
          return (
            <span
              key={a.id}
              className="flex h-7 items-center gap-1.5 rounded-full border bg-sunken pr-1 pl-2.5"
            >
              <span
                className={`size-2 rounded-full ${atWork ? "animate-pulse bg-primary" : "bg-green"}`}
              />
              <button
                className="font-semibold hover:underline"
                title={modelLabel(a.model)}
                onClick={() => ui.set({ dialog: { type: "agent", id: a.id } })}
              >
                {a.name}
              </button>
              <span className="text-muted-foreground">{atWork ? "កំពុងធ្វើការ" : "ទំនេរ"}</span>
              {!fixed && (
                <button
                  aria-label={`ដក ${a.name} ចេញ`}
                  onClick={() => setMembers(chat.agent_ids.filter((id) => id !== a.id))}
                  className="flex size-5 items-center justify-center rounded-full text-muted-foreground hover:bg-accent hover:text-foreground"
                >
                  <X className="size-3" />
                </button>
              )}
            </span>
          );
        })}
        {!fixed && (
          <DropdownMenu>
            <DropdownMenuTrigger className="flex h-7 items-center gap-1 rounded-full border border-dashed px-2.5 text-muted-foreground hover:bg-accent hover:text-foreground">
              <Plus className="size-3.5" /> បន្ថែម agent
            </DropdownMenuTrigger>
            <DropdownMenuContent align="start" className="min-w-48">
              {agents
                .filter((a) => !chat.agent_ids.includes(a.id))
                .map((a) => (
                  <DropdownMenuItem
                    key={a.id}
                    onClick={() => setMembers([...chat.agent_ids, a.id])}
                  >
                    <Avatar name={a.name} color={a.color} size={20} />
                    {a.name}
                    <span className="ml-auto font-mono text-[11px] text-muted-foreground">
                      {modelLabel(a.model)}
                    </span>
                  </DropdownMenuItem>
                ))}
              <DropdownMenuItem onClick={() => ui.set({ dialog: { type: "agent" } })}>
                <Plus className="size-4" /> បង្កើត agent ថ្មី
              </DropdownMenuItem>
            </DropdownMenuContent>
          </DropdownMenu>
        )}
      </div>

      {meeting && <MeetingBar meeting={meeting} />}

      <div className="min-h-0 flex-1 overflow-y-auto">
        <div className="mx-auto w-full max-w-3xl px-4 py-5 text-[14px]">
          {messages.length === 0 && (
            <div className="mt-16 text-center text-muted-foreground">
              <div className="flex justify-center -space-x-2">
                {members.map((a) => (
                  <Avatar key={a.id} name={a.name} color={a.color} size={40} />
                ))}
              </div>
              <p className="mt-3">
                {members.length
                  ? "សរសេរសារដំបូងរបស់អ្នក។ ជ្រើស agent ខាងក្រោម ឬប្រើ @ឈ្មោះ ដើម្បីហៅអ្នកណាម្នាក់។"
                  : "ជ្រើស agent ខាងក្រោម ដើម្បីឲ្យចូលធ្វើការក្នុង chat នេះ។"}
              </p>
            </div>
          )}
          {messages.map((m) => {
            if (m.role === "system") {
              return (
                <div
                  key={m.id}
                  className="mx-auto my-3 max-w-xl rounded-lg bg-sunken px-3 py-2 text-center text-[12px] whitespace-pre-wrap text-muted-foreground"
                >
                  {m.content}
                </div>
              );
            }
            const time = new Date(m.created_at).toLocaleTimeString([], {
              hour: "2-digit",
              minute: "2-digit",
            });
            if (m.role === "user") {
              return (
                <div key={m.id} className="my-4 flex justify-end">
                  <div className="max-w-[80%] rounded-2xl rounded-br-md bg-selected px-4 py-2.5">
                    <div className="leading-relaxed whitespace-pre-wrap">{m.content}</div>
                    <div className="mt-1 text-right text-[11px] text-muted-foreground">{time}</div>
                  </div>
                </div>
              );
            }
            const agent = agents.find((a) => a.id === m.agent_id);
            const role = meeting && roleOf(meeting, m.agent_id);
            return (
              <div key={m.id} className="my-4 flex gap-3">
                <Avatar name={m.agent_name ?? "Agent"} color={agent?.color ?? "blue"} />
                <div className="min-w-0 flex-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="font-semibold text-primary">{m.agent_name ?? "Agent"}</span>
                    {role && <span className="tag bg-violet-soft text-violet">{role}</span>}
                    <span className="text-[11px] text-muted-foreground">{time}</span>
                  </div>
                  <div className="mt-1 leading-relaxed whitespace-pre-wrap">{m.content}</div>
                </div>
              </div>
            );
          })}
          {working && (
            <div className="my-4 flex items-center gap-3 text-muted-foreground">
              <Avatar
                name={working}
                color={members.find((a) => a.name === working)?.color ?? "blue"}
              />
              <span className="flex gap-1">
                {[0, 1, 2].map((i) => (
                  <span
                    key={i}
                    className="size-1.5 animate-bounce rounded-full bg-muted-foreground"
                    style={{ animationDelay: `${i * 120}ms` }}
                  />
                ))}
              </span>
              {working} កំពុងធ្វើការ…
            </div>
          )}
          {meeting?.report && <ReportCard report={meeting.report as Report} />}
          <div ref={end} />
        </div>
      </div>

      {approvals.length > 0 && (
        <div className="mx-auto w-full max-w-3xl px-2">
          {approvals.map((t) => (
            <Approval key={t.id} task={t} agents={agents} />
          ))}
        </div>
      )}

      <div className="shrink-0 px-4 pt-1 pb-3">
        <div className="mx-auto w-full max-w-3xl">
          <div className="flex items-end gap-2 rounded-2xl border bg-panel py-2 pr-2 pl-4 shadow-sm transition-colors focus-within:border-primary">
            <textarea
              value={text}
              onChange={(e) => setText(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === "Enter" && !e.shiftKey && !e.nativeEvent.isComposing) {
                  e.preventDefault();
                  send();
                }
              }}
              rows={1}
              placeholder={
                live
                  ? "ចូលរួមនិយាយក្នុងការប្រជុំ…"
                  : answering.length
                    ? `សរសេរទៅ ${answering.map((a) => a.name).join(", ")}…`
                    : "ជ្រើស agent ខាងក្រោមជាមុន…"
              }
              className="field-sizing-content max-h-40 min-h-8 flex-1 resize-none bg-transparent py-1.5 text-[14px] outline-none placeholder:text-muted-foreground"
            />
            <button
              onClick={voice.toggle}
              aria-label={voice.listening ? "ឈប់ស្តាប់" : "បញ្ចូលសំឡេង"}
              title={voice.listening ? "ឈប់ស្តាប់" : "បញ្ចូលសំឡេង (ភាសាខ្មែរ)"}
              aria-pressed={voice.listening}
              className={`flex size-8 shrink-0 items-center justify-center rounded-full transition-colors ${voice.listening ? "animate-pulse bg-destructive text-destructive-foreground motion-reduce:animate-none" : "text-muted-foreground hover:bg-accent hover:text-foreground"}`}
            >
              {voice.listening ? <MicOff className="size-4" /> : <Mic className="size-4" />}
            </button>
            {working && !live ? (
              <button
                onClick={() => emergencyStop(qc)}
                className="flex h-8 shrink-0 items-center gap-1 rounded-full bg-destructive px-3 text-destructive-foreground"
              >
                <OctagonX className="size-4" /> បញ្ឈប់
              </button>
            ) : (
              <button
                onClick={send}
                aria-label="ផ្ញើ"
                disabled={!text.trim()}
                className="flex size-8 shrink-0 items-center justify-center rounded-full bg-primary text-primary-foreground disabled:opacity-40"
              >
                <ArrowUp className="size-4" />
              </button>
            )}
          </div>

          {voice.listening && (
            <p className="mt-1 truncate px-4 text-muted-foreground" aria-live="polite">
              {voice.interim || "កំពុងស្តាប់… សូមនិយាយ"}
            </p>
          )}

          {!live && (
            <div className="mt-2 flex flex-wrap items-center gap-1.5">
              <span className="label-caps mr-0.5">Agent</span>
              {agents.length === 0 && (
                <button
                  onClick={() => ui.set({ dialog: { type: "agent" } })}
                  className="text-primary hover:underline"
                >
                  បង្កើត agent ដំបូង
                </button>
              )}
              {agents.map((a) => {
                const inChat = chat.agent_ids.includes(a.id);
                const on = inChat && (targets.length === 0 || targets.includes(a.id));
                if (fixed && !inChat) return null;
                return (
                  <button
                    key={a.id}
                    onClick={() => pick(a)}
                    aria-pressed={on}
                    title={
                      inChat
                        ? `${a.name} · ${modelLabel(a.model)}`
                        : `បន្ថែម ${a.name} ចូល chat នេះ`
                    }
                    className={`flex h-7 items-center gap-1.5 rounded-full border pr-2.5 pl-1 transition-colors ${on ? "border-primary bg-primary-soft text-foreground" : inChat ? "bg-panel text-muted-foreground hover:text-foreground" : "border-dashed text-muted-foreground hover:bg-accent hover:text-foreground"}`}
                  >
                    <Avatar name={a.name} color={a.color} size={20} />
                    {a.name}
                    {!inChat && <Plus className="size-3" />}
                  </button>
                );
              })}
              {targets.length > 0 && (
                <button
                  onClick={() => setTargets([])}
                  className="text-muted-foreground hover:text-foreground hover:underline"
                >
                  ទាំងអស់
                </button>
              )}
            </div>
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
      className={`flex size-7 items-center justify-center rounded-md hover:bg-accent ${active ? "text-primary" : "text-muted-foreground"}`}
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
