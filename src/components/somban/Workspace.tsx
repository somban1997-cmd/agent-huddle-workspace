import { useQueryClient } from "@tanstack/react-query";
import {
  Columns2,
  Globe,
  GitBranch,
  History,
  ListTodo,
  MessageSquare,
  Moon,
  OctagonX,
  Pencil,
  Plus,
  Settings,
  Sparkles,
  Sun,
  Trash2,
  User,
  Users,
} from "lucide-react";
import { useEffect } from "react";
import { toast } from "sonner";

import { supabase } from "@/integrations/supabase/client";
import { Button } from "@/components/ui/button";

import { Avatar } from "./Avatar";
import { BrowserPanel } from "./BrowserPanel";
import { ChatPane } from "./ChatPane";
import { Dialogs } from "./Dialogs";
import { GitHubView } from "./GitHubView";
import {
  AGENT_COLORS,
  BAN_AGENT,
  banFirst,
  isAi,
  isBan,
  money,
  ui,
  useAccounts,
  useActivity,
  useAgents,
  useChats,
  useMeetings,
  useTasks,
  useUi,
  type Agent,
  type View,
  modelLabel,
} from "./data";
import { driveMeeting, emergencyStop } from "./runner";
import { SettingsView, applyTheme } from "./SettingsView";
import { ActivityView, Guide, TasksView } from "./Views";

export function Workspace({ email }: { email: string }) {
  const qc = useQueryClient();
  const { view, panes, browser, busy } = useUi();
  const chats = useChats().data ?? [];
  const meetings = useMeetings().data ?? [];
  const tasks = useTasks().data ?? [];
  const activity = useActivity().data ?? [];
  const running = meetings.filter((m) => m.status === "running");
  const approvals = tasks.filter((t) => t.status === "needs_approval").length;
  const active = running.length > 0 || Object.keys(busy).length > 0;

  // Running meetings keep going (and resume after a reload) for as long as Somban is open.
  useEffect(() => {
    for (const m of running) void driveMeeting(qc, m);
  }, [running.map((m) => m.id).join(","), qc]);

  const today = new Date().toDateString();
  const spentToday = activity
    .filter((a) => new Date(a.created_at).toDateString() === today)
    .reduce((s, a) => s + Number(a.cost_usd), 0);
  const openPanes = panes.filter((id) => chats.some((c) => c.id === id));
  const showMain = view !== "chats" || openPanes.length > 0 || browser;

  return (
    <div className="flex h-dvh flex-col bg-background text-[13px] leading-normal">
      <div className="flex min-h-0 flex-1">
        <nav className="flex w-12 shrink-0 flex-col items-center gap-1 border-r bg-background py-2">
          <Rail view="chats" label="Chat" icon={<MessageSquare className="size-[18px]" />} />
          <Rail
            view="tasks"
            label="Task"
            icon={<ListTodo className="size-[18px]" />}
            badge={approvals}
          />
          <Rail
            view="activity"
            label="ប្រវត្តិសកម្មភាព"
            icon={<History className="size-[18px]" />}
          />
          <Rail
            view="github"
            label="GitHub · Commit ថ្មីៗ"
            icon={<GitBranch className="size-[18px]" />}
          />
          <RailButton
            label="Browser"
            active={browser}
            onClick={() => ui.set({ browser: !browser, view: "chats" })}
          >
            <Globe className="size-[18px]" />
          </RailButton>
          <div className="mt-auto flex flex-col items-center gap-1">
            <RailButton
              label="Theme"
              onClick={() =>
                applyTheme(document.documentElement.classList.contains("dark") ? "light" : "dark")
              }
            >
              <Sun className="hidden size-[18px] dark:block" />
              <Moon className="size-[18px] dark:hidden" />
            </RailButton>
            <Rail view="settings" label="Settings" icon={<Settings className="size-[18px]" />} />
          </div>
        </nav>

        {view === "chats" && <Sidebar hiddenOnMobile={showMain} />}

        <main
          className={`min-w-0 flex-1 ${showMain ? "flex" : "hidden md:flex"} ${browser ? "max-md:[&>section:not(:last-of-type)]:hidden" : "max-md:[&>section:nth-of-type(n+2)]:hidden"}`}
        >
          {view === "chats" && (
            <>
              {openPanes.map((id) => (
                <ChatPane key={id} chatId={id} />
              ))}
              {openPanes.length === 0 && !browser && <Guide />}
              {browser && <BrowserPanel />}
            </>
          )}
          {view === "tasks" && <TasksView />}
          {view === "activity" && <ActivityView />}
          {view === "github" && <GitHubView />}
          {view === "settings" && <SettingsView email={email} />}
        </main>
      </div>

      <footer className="flex h-[22px] shrink-0 items-center gap-3 bg-status px-2.5 text-[11px] text-status-foreground">
        <span className="truncate">
          {running.length > 0
            ? `● ការប្រជុំ ${running.length} កំពុងដំណើរការ`
            : active
              ? "● Agent កំពុងធ្វើការ"
              : "រួចរាល់"}
        </span>
        {active && (
          <button
            onClick={() => emergencyStop(qc)}
            className="flex h-[18px] items-center gap-1 rounded bg-destructive px-2 font-semibold text-destructive-foreground"
          >
            <OctagonX className="size-3" /> បញ្ឈប់បន្ទាន់
          </button>
        )}
        <span className="ml-auto hidden font-mono sm:inline" title="ចំណាយ API ថ្ងៃនេះ (ប៉ាន់ស្មាន)">
          ថ្ងៃនេះ {money(spentToday)}
        </span>
        <span className="hidden truncate sm:inline">{email}</span>
      </footer>
      <Dialogs />
    </div>
  );
}

function RailButton({
  label,
  active,
  onClick,
  children,
  badge,
}: {
  label: string;
  active?: boolean;
  onClick: () => void;
  children: React.ReactNode;
  badge?: number | undefined;
}) {
  return (
    <Button
      variant="ghost"
      size="icon"
      title={label}
      aria-label={label}
      onClick={onClick}
      className={`relative flex size-9 items-center justify-center rounded-md hover:bg-accent ${active ? "bg-accent text-foreground" : "text-muted-foreground"}`}
    >
      {children}
      {!!badge && (
        <span className="absolute top-0.5 right-0.5 flex h-3.5 min-w-3.5 items-center justify-center rounded-full bg-amber px-1 text-[9px] font-bold text-background">
          {badge}
        </span>
      )}
    </Button>
  );
}

function Rail({
  view,
  label,
  icon,
  badge,
}: {
  view: View;
  label: string;
  icon: React.ReactNode;
  badge?: number | undefined;
}) {
  const current = useUi().view;
  return (
    <RailButton
      label={label}
      active={current === view}
      badge={badge}
      onClick={() =>
        // On a phone, tapping Chat again leads back to the list, out of any open chat or browser.
        ui.set(
          view === "chats" && current === "chats" && window.matchMedia("(max-width: 767px)").matches
            ? { view, browser: false, panes: [] }
            : { view },
        )
      }
    >
      {icon}
    </RailButton>
  );
}

function Sidebar({ hiddenOnMobile }: { hiddenOnMobile: boolean }) {
  const qc = useQueryClient();
  const { panes, busy } = useUi();
  const chats = useChats().data ?? [];
  const agentsQuery = useAgents();
  const agents = banFirst(agentsQuery.data ?? []);
  const meetings = useMeetings().data ?? [];
  const accounts = useAccounts();
  // Everyone has one Ban Agent. The database allows only one, so a second attempt is harmless.
  const missingBan = agentsQuery.isSuccess && !agentsQuery.data.some(isBan);
  useEffect(() => {
    if (!missingBan) return;
    void supabase
      .from("agents")
      .insert({ ...BAN_AGENT })
      .then(() => qc.invalidateQueries({ queryKey: ["agents"] }));
  }, [missingBan, qc]);
  const needsAccount = accounts.isSuccess && !accounts.data.some(isAi);

  /** Opens the agent's personal chat, creating it the first time. */
  async function talkTo(a: Agent): Promise<void> {
    const existing = chats.find(
      (c) => c.kind === "direct" && c.agent_ids.length === 1 && c.agent_ids[0] === a.id,
    );
    if (existing) return ui.open(existing.id);
    const { data, error } = await supabase
      .from("chats")
      .insert({ title: a.name, kind: "direct", agent_ids: [a.id] })
      .select("id")
      .single();
    if (error || !data) return void toast.error("បើក chat មិនបានទេ។");
    await qc.invalidateQueries({ queryKey: ["chats"] });
    ui.open(data.id);
  }
  async function removeChat(id: string, title: string) {
    if (!window.confirm(`លុប chat "${title}"?`)) return;
    await supabase.from("chats").delete().eq("id", id);
    ui.close(id);
    qc.invalidateQueries();
  }

  return (
    <aside
      className={`min-w-0 flex-1 flex-col border-r bg-panel md:flex md:w-[280px] md:flex-none ${hiddenOnMobile ? "hidden" : "flex"}`}
    >
      <div className="flex h-[34px] shrink-0 items-center gap-1 border-b pr-1.5 pl-3">
        <span className="font-semibold">Somban</span>
        <div className="ml-auto flex">
          <button
            title="បន្ទប់ប្រជុំ"
            aria-label="បន្ទប់ប្រជុំ"
            onClick={() => ui.set({ dialog: { type: "meeting" } })}
            className="flex size-6 items-center justify-center rounded-md text-muted-foreground hover:bg-accent"
          >
            <Users className="size-3.5" />
          </button>
          <button
            title="Chat ថ្មី"
            aria-label="Chat ថ្មី"
            onClick={() => ui.set({ dialog: { type: "chat" } })}
            className="flex size-6 items-center justify-center rounded-md text-muted-foreground hover:bg-accent"
          >
            <Plus className="size-4" />
          </button>
        </div>
      </div>
      <div className="min-h-0 flex-1 overflow-y-auto py-1.5">
        {needsAccount && (
          <div className="px-3 pt-1 pb-2 md:hidden">
            <button
              onClick={() => ui.set({ view: "settings" })}
              className="w-full rounded-md border border-dashed border-primary/60 p-2.5 text-left"
            >
              <span className="block font-semibold">ភ្ជាប់ account AI ជាមុន</span>
              <span className="block text-muted-foreground">
                Agent ត្រូវការ account យ៉ាងហោចណាស់មួយ ដើម្បីឆ្លើយ។
              </span>
            </button>
          </div>
        )}
        <div className="label-caps px-3 py-1">Chat</div>
        {chats.length === 0 && (
          <p className="px-3 py-1 text-muted-foreground">មិនទាន់មាន chat ទេ។</p>
        )}
        {chats.map((c) => {
          const live = meetings.some((m) => m.chat_id === c.id && m.status === "running");
          const title =
            c.title ||
            agents
              .filter((a) => c.agent_ids.includes(a.id))
              .map((a) => a.name)
              .join(", ") ||
            "Chat";
          return (
            <div
              key={c.id}
              className={`group flex h-[30px] items-center pr-1.5 pl-2.5 ${panes.includes(c.id) ? "bg-selected" : "hover:bg-accent"}`}
            >
              <button
                onClick={() => ui.open(c.id)}
                className="flex min-w-0 flex-1 items-center gap-2 text-left"
              >
                {c.kind === "direct" ? (
                  <User className="size-3.5 shrink-0 text-muted-foreground" />
                ) : c.kind === "group" ? (
                  <MessageSquare className="size-3.5 shrink-0 text-muted-foreground" />
                ) : (
                  <Users className={`size-3.5 shrink-0 ${live ? "text-primary" : "text-violet"}`} />
                )}
                <span className="truncate">{title}</span>
                {live && (
                  <span className="size-1.5 shrink-0 animate-pulse rounded-full bg-primary" />
                )}
              </button>
              <button
                title="បើកក្បែរគ្នា"
                aria-label="បើកក្បែរគ្នា"
                onClick={() => ui.open(c.id, true)}
                className="hidden size-5 items-center justify-center rounded text-muted-foreground hover:text-foreground md:group-hover:flex"
              >
                <Columns2 className="size-3.5" />
              </button>
              <button
                title="លុប"
                aria-label="លុប chat"
                onClick={() => removeChat(c.id, title)}
                className="flex size-7 items-center justify-center rounded text-muted-foreground hover:text-destructive md:hidden md:size-5 md:group-hover:flex"
              >
                <Trash2 className="size-3.5" />
              </button>
            </div>
          );
        })}

        <div className="label-caps mt-3 flex items-center px-3 py-1">
          Agent
          <button
            aria-label="Agent ថ្មី"
            onClick={() => ui.set({ dialog: { type: "agent" } })}
            className="ml-auto text-muted-foreground hover:text-foreground"
          >
            <Plus className="size-3.5" />
          </button>
        </div>
        {agents.length === 0 && (
          <p className="px-3 py-1 text-muted-foreground">មិនទាន់មាន agent ទេ។</p>
        )}
        {agents.map((a) => {
          const atWork = Object.values(busy).includes(a.name);
          return (
            <div key={a.id} className="group flex h-12 items-center pr-1.5 pl-3 hover:bg-accent">
              <button
                onClick={() => talkTo(a)}
                className="flex min-w-0 flex-1 items-center gap-2.5 text-left"
              >
                <Avatar name={a.name} color={a.color} working={atWork} />
                <span className="min-w-0">
                  <span className="flex items-center gap-1 font-semibold">
                    <span className="truncate">{a.name}</span>
                    {isBan(a) && <Sparkles className="size-3 shrink-0 text-violet" />}
                  </span>
                  <span className="block truncate text-[11px] text-muted-foreground">
                    {atWork
                      ? "កំពុងធ្វើការ"
                      : isBan(a)
                        ? "បង្កើតក្រុម Agent ឲ្យអ្នក"
                        : a.skills.length
                          ? `${a.skills.length} skill · ${modelLabel(a.model)}`
                          : `ទំនេរ · ${modelLabel(a.model)}`}
                  </span>
                </span>
              </button>
              <button
                aria-label="កែ agent"
                onClick={() => ui.set({ dialog: { type: "agent", id: a.id } })}
                className="flex size-7 items-center justify-center rounded text-muted-foreground hover:text-foreground md:hidden md:size-6 md:group-hover:flex"
              >
                <Pencil className="size-3.5" />
              </button>
            </div>
          );
        })}
      </div>
    </aside>
  );
}
