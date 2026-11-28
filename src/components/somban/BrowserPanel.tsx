import { useQuery, useQueryClient } from "@tanstack/react-query";
import {
  ArrowUp,
  CornerDownLeft,
  Delete,
  Hand,
  Keyboard,
  Loader2,
  Plus,
  Power,
  RefreshCw,
  X,
  ZoomIn,
  ZoomOut,
} from "lucide-react";
import { useState } from "react";
import { toast } from "sonner";

import { browserInput, browserState, browserTab } from "@/lib/somban.functions";
import {
  ZOOM_MAX,
  ZOOM_MIN,
  previewOwner,
  selectPreviewTab,
  stepZoom,
} from "@/lib/browser-preview";
import { Button } from "@/components/ui/button";

import {
  AGENT_COLORS,
  PROVIDER_NAMES,
  ui,
  useAccounts,
  useAgents,
  useChats,
  useMeetings,
  useMessages,
  useTasks,
  useUi,
} from "./data";
import { sendToChat } from "./runner";
import { BrowserLiveView } from "./BrowserLiveView";
import { Approval } from "./ChatPane";

export function BrowserPanel() {
  const qc = useQueryClient();
  const agents = useAgents().data ?? [];
  const services = (useAccounts().data ?? []).filter(
    (a) => a.provider === "browserbase" || a.provider === "steel",
  );
  const [switchTo, setSwitchTo] = useState<string | undefined>();
  const state = useQuery({
    queryKey: ["browser", switchTo],
    queryFn: () => browserState({ data: switchTo ? { switchTo } : {} }),
    refetchInterval: 5000,
    enabled: services.length > 0,
  });
  const [active, setActive] = useState<string | null>(null);
  const [url, setUrl] = useState("");
  const [control, setControl] = useState(false);
  const [working, setWorking] = useState(false);
  const [revision, setRevision] = useState(0);
  const [disconnected, setDisconnected] = useState(false);
  const [zoom, setZoom] = useState(1);

  const tabs = state.data?.ok ? state.data.tabs : [];
  const current = selectPreviewTab(tabs, active);

  async function reloadPreview() {
    await state.refetch();
    setDisconnected(false);
    setRevision((value) => value + 1);
  }

  async function act(input: Parameters<typeof browserTab>[0]["data"]) {
    setWorking(true);
    const r = await browserTab({ data: input }).catch(() => ({
      ok: false as const,
      error: "",
      needsAccount: false,
    }));
    if (!r.ok) toast.error(r.error || "Browser ធ្វើមិនបានទេ។");
    else if (r.targetId) setActive(r.targetId);
    setWorking(false);
    qc.invalidateQueries({ queryKey: ["browser"] });
    qc.invalidateQueries({ queryKey: ["activity"] });
  }

  return (
    <section className="flex w-full min-w-0 flex-col bg-background md:w-[46%] md:shrink-0 md:only:flex-1">
      <header className="flex h-[34px] shrink-0 items-center gap-1.5 border-b bg-panel pr-1.5 pl-3">
        <span className="font-semibold">Browser</span>
        {services.length > 1 ? (
          <select
            className="field h-6 w-auto"
            value={switchTo ?? ""}
            onChange={(e) => {
              setSwitchTo(e.target.value || undefined);
              setActive(null);
              setDisconnected(false);
              setRevision((value) => value + 1);
            }}
          >
            <option value="">សេវា</option>
            {services.map((s) => (
              <option key={s.id} value={s.id}>
                {PROVIDER_NAMES[s.provider]}
              </option>
            ))}
          </select>
        ) : (
          state.data?.ok && (
            <span className="tag bg-green-soft text-green">
              {PROVIDER_NAMES[state.data.provider]}
            </span>
          )
        )}
        <div className="ml-auto flex items-center gap-1">
          <Button
            variant="ghost"
            size="icon"
            className="size-6"
            aria-label="ផ្ទុក preview ឡើងវិញ"
            title="ផ្ទុក preview ឡើងវិញ"
            disabled={state.isFetching || working}
            onClick={() => void reloadPreview()}
          >
            <RefreshCw className={state.isFetching ? "size-3.5 animate-spin" : "size-3.5"} />
          </Button>
          <button
            aria-label="បង្រួម"
            title="បង្រួម"
            disabled={zoom <= ZOOM_MIN}
            onClick={() => setZoom((z) => stepZoom(z, -1))}
            className="flex size-6 items-center justify-center rounded-md text-muted-foreground hover:bg-accent disabled:opacity-40"
          >
            <ZoomOut className="size-3.5" />
          </button>
          <button
            aria-label="ពង្រីក"
            title="ពង្រីក"
            disabled={zoom >= ZOOM_MAX}
            onClick={() => setZoom((z) => stepZoom(z, 1))}
            className="flex size-6 items-center justify-center rounded-md text-muted-foreground hover:bg-accent disabled:opacity-40"
          >
            <ZoomIn className="size-3.5" />
          </button>
          <button
            onClick={() => setControl((c) => !c)}
            className={`flex h-6 items-center gap-1 rounded-md px-2 ${control ? "bg-amber-soft text-amber" : "border bg-panel hover:bg-accent"}`}
            title="ចូលបញ្ជាដោយខ្លួនឯង ពេលត្រូវ login ឬដោះ captcha"
          >
            <Hand className="size-3.5" />
            <span className="whitespace-nowrap">{control ? "កំពុងបញ្ជា" : "ចូលបញ្ជា"}</span>
          </button>
          <button
            title="បិទ browser (login នៅរក្សាទុក)"
            aria-label="បិទ browser"
            onClick={() =>
              window.confirm("បិទ browser? Login របស់អ្នកនៅរក្សាទុក។") && act({ op: "end" })
            }
            className="flex size-6 items-center justify-center rounded-md text-muted-foreground hover:bg-accent"
          >
            <Power className="size-3.5" />
          </button>
          <button
            aria-label="លាក់"
            onClick={() => ui.set({ browser: false })}
            className="flex size-6 items-center justify-center rounded-md text-muted-foreground hover:bg-accent"
          >
            <X className="size-3.5" />
          </button>
        </div>
      </header>

      {services.length === 0 ? (
        <Empty text="ភ្ជាប់ Browserbase ឬ Steel ជាមុន ដើម្បីបើក browser លើ cloud។">
          <button
            onClick={() => ui.set({ view: "settings" })}
            className="mt-3 h-7 rounded-md bg-primary px-3 text-primary-foreground"
          >
            បើក Settings
          </button>
        </Empty>
      ) : state.isLoading ? (
        <Empty text="កំពុងបើក browser…">
          <Loader2 className="mt-3 size-4 animate-spin" />
        </Empty>
      ) : !state.data?.ok ? (
        <Empty text={state.data?.error || state.error?.message || "បើក browser មិនបានទេ។"}>
          <button
            onClick={() => state.refetch()}
            className="mt-3 h-7 rounded-md border bg-panel px-3 hover:bg-accent"
          >
            ព្យាយាមម្តងទៀត
          </button>
        </Empty>
      ) : (
        <>
          <div className="flex h-[34px] shrink-0 items-stretch overflow-x-auto border-b bg-sunken">
            {tabs.map((t) => {
              const agent = agents.find((a) => a.id === t.agentId);
              const owner = previewOwner(t, agents);
              return (
                <div
                  key={t.id}
                  className={`flex max-w-52 shrink-0 items-center gap-1.5 border-r pr-1 pl-2.5 ${t.id === current?.id ? "bg-panel" : "text-muted-foreground"}`}
                >
                  <Button
                    variant="ghost"
                    title={`${owner.name} · ${t.title || t.url}`}
                    onClick={() => {
                      setActive(t.id);
                      setDisconnected(false);
                    }}
                    className="h-full min-w-0 gap-1.5 rounded-none px-0 text-xs"
                  >
                    <span className="tag min-w-0 max-w-28 gap-1 bg-secondary">
                      <span
                        className={`size-1.5 rounded-full ${agent ? (AGENT_COLORS[agent.color] ?? "bg-primary") : "bg-muted-foreground"}`}
                      />
                      <span className="truncate">{owner.name}</span>
                    </span>
                    <span className="truncate">{t.title || t.url}</span>
                  </Button>
                  <button
                    aria-label="បិទ tab"
                    disabled={working}
                    onClick={() => act({ op: "close", targetId: t.id })}
                    className="flex size-5 shrink-0 items-center justify-center rounded hover:bg-accent"
                  >
                    <X className="size-3" />
                  </button>
                </div>
              );
            })}
          </div>
          {current && (
            <div className="flex min-w-0 items-center gap-2 border-b bg-panel px-2.5 py-1 text-xs">
              <span className="shrink-0 text-muted-foreground">អ្នកបើក tab៖</span>
              <span className="truncate font-semibold">{previewOwner(current, agents).name}</span>
            </div>
          )}
          <form
            className="flex shrink-0 gap-1.5 border-b bg-panel p-1.5"
            onSubmit={(e) => {
              e.preventDefault();
              if (!url.trim()) return;
              void act({ op: "open", url: url.trim() });
              setUrl("");
            }}
          >
            <input
              className="field font-mono"
              value={url}
              onChange={(e) => setUrl(e.target.value)}
              placeholder="វាយអាសយដ្ឋាន រួចបើក tab ថ្មី"
            />
            <button
              disabled={working}
              aria-label="បើក tab ថ្មី"
              className="flex size-7 shrink-0 items-center justify-center rounded-md bg-primary text-primary-foreground disabled:opacity-50"
            >
              {working ? (
                <Loader2 className="size-3.5 animate-spin" />
              ) : (
                <Plus className="size-3.5" />
              )}
            </button>
          </form>
          <div className="relative min-h-0 flex-1 bg-sunken">
            {current ? (
              <div className="absolute inset-0 overflow-auto overscroll-contain">
                <div
                  className="relative"
                  style={{ width: `${zoom * 100}%`, height: `${zoom * 100}%` }}
                >
                  <BrowserLiveView
                    key={`${current.id}:${revision}`}
                    url={current.liveUrl}
                    title={current.title}
                    onDisconnect={() => setDisconnected(true)}
                  />
                  {!control && (
                    <div
                      className="absolute inset-0"
                      title="កំពុងមើលតែប៉ុណ្ណោះ — ចុច «ចូលបញ្ជា» ដើម្បីប្រើដោយខ្លួនឯង"
                    />
                  )}
                </div>
              </div>
            ) : (
              <Empty text="មិនមាន tab ទេ។ បើកមួយខាងលើ។" />
            )}
            {zoom > 1 && (
              <span className="tag pointer-events-none absolute top-1.5 right-1.5 bg-panel shadow">
                {zoom * 100}%{control ? " · បិទ «បញ្ជា» ដើម្បីអូសមើល" : ""}
              </span>
            )}
            {disconnected && (
              <div className="absolute inset-0 flex items-center justify-center bg-background">
                <Empty text="Preview ដាច់ការភ្ជាប់។">
                  <Button
                    variant="outline"
                    size="sm"
                    className="mt-3"
                    onClick={() => void reloadPreview()}
                  >
                    <RefreshCw /> ព្យាយាមម្តងទៀត
                  </Button>
                </Empty>
              </div>
            )}
          </div>
          {control && current && <KeyboardBar targetId={current.id} />}
        </>
      )}
      <AgentBar />
    </section>
  );
}

function Empty({ text, children }: { text: string; children?: React.ReactNode }) {
  return (
    <div className="flex flex-1 flex-col items-center justify-center p-6 text-center text-muted-foreground">
      <p className="max-w-xs">{text}</p>
      {children}
    </div>
  );
}

/** The live view is a remote picture, so a phone never raises its keyboard for it; this box does. */
function KeyboardBar({ targetId }: { targetId: string }) {
  const [text, setText] = useState("");
  const [sending, setSending] = useState(false);

  async function push(input: { text?: string; key?: "Enter" | "Backspace" | "Tab" }) {
    setSending(true);
    const r = await browserInput({ data: { targetId, ...input } }).catch(() => null);
    setSending(false);
    if (!r?.ok) toast.error(r?.error || "វាយចូល browser មិនបានទេ។");
    return Boolean(r?.ok);
  }

  return (
    <form
      className="flex shrink-0 items-center gap-1.5 border-t bg-panel p-1.5"
      onSubmit={async (e) => {
        e.preventDefault();
        if (!text) return void push({ key: "Enter" });
        if (await push({ text })) setText("");
      }}
    >
      <Keyboard className="size-4 shrink-0 text-amber" />
      <input
        className="field"
        value={text}
        onChange={(e) => setText(e.target.value)}
        placeholder="ចុចប្រអប់ក្នុងទំព័រ រួចវាយនៅទីនេះ"
        aria-label="វាយចូល browser"
        autoCapitalize="off"
        autoCorrect="off"
        autoComplete="off"
        spellCheck={false}
        enterKeyHint="send"
      />
      <button
        type="button"
        aria-label="លុបមួយតួ"
        title="លុបមួយតួ"
        disabled={sending}
        onClick={() => void push({ key: "Backspace" })}
        className="flex size-7 shrink-0 items-center justify-center rounded-md border hover:bg-accent disabled:opacity-50"
      >
        <Delete className="size-3.5" />
      </button>
      <button
        type="button"
        aria-label="Enter"
        title="Enter"
        disabled={sending}
        onClick={() => void push({ key: "Enter" })}
        className="flex size-7 shrink-0 items-center justify-center rounded-md border hover:bg-accent disabled:opacity-50"
      >
        <CornerDownLeft className="size-3.5" />
      </button>
      <button
        aria-label="វាយចូលទំព័រ"
        disabled={sending || !text}
        className="flex size-7 shrink-0 items-center justify-center rounded-md bg-primary text-primary-foreground disabled:opacity-50"
      >
        {sending ? <Loader2 className="size-3.5 animate-spin" /> : <ArrowUp className="size-3.5" />}
      </button>
    </form>
  );
}

/** Lets the person keep instructing agents while the browser covers the chat (always on phones). */
function AgentBar() {
  const qc = useQueryClient();
  const { panes, busy } = useUi();
  const chats = useChats().data ?? [];
  const agents = useAgents().data ?? [];
  const meetings = useMeetings().data ?? [];
  // An agent waiting for a yes must not be stuck behind the browser.
  const waiting = (useTasks().data ?? []).filter((t) => t.status === "needs_approval");
  const [picked, setPicked] = useState<string | null>(null);
  const [text, setText] = useState("");
  const open = panes.filter((id) => chats.some((c) => c.id === id));
  const chat =
    chats.find((c) => c.id === picked) ?? chats.find((c) => c.id === open[0]) ?? chats[0];
  if (!chat) return null;
  const working = busy[chat.id];
  const names = (ids: string[]) =>
    agents
      .filter((a) => ids.includes(a.id))
      .map((a) => a.name)
      .join(", ");

  return (
    <div className={`shrink-0 border-t bg-panel p-1.5 ${open.length ? "md:hidden" : ""}`}>
      {waiting.length > 0 && (
        <div className="-mx-1.5 max-h-40 overflow-y-auto">
          {waiting.map((t) => (
            <Approval key={t.id} task={t} agents={agents} />
          ))}
        </div>
      )}
      <LastLine chatId={chat.id} working={working} />
      <form
        className="flex items-center gap-1.5"
        onSubmit={(e) => {
          e.preventDefault();
          const t = text.trim();
          if (!t) return;
          if (!chat.agent_ids.length) return void toast.error("Chat នេះមិនទាន់មាន agent ទេ។");
          setText("");
          const live = meetings.some((m) => m.chat_id === chat.id && m.status === "running");
          void sendToChat(qc, chat, agents, t, live);
        }}
      >
        <select
          className="field h-7 w-24 shrink-0"
          aria-label="ជ្រើស chat"
          value={chat.id}
          onChange={(e) => setPicked(e.target.value)}
        >
          {chats.map((c) => (
            <option key={c.id} value={c.id}>
              {c.title || names(c.agent_ids) || "Chat ថ្មី"}
            </option>
          ))}
        </select>
        <input
          className="field"
          value={text}
          onChange={(e) => setText(e.target.value)}
          placeholder={`បញ្ជា ${names(chat.agent_ids) || "agent"}…`}
          aria-label="បញ្ជា agent"
        />
        <button
          aria-label="ផ្ញើទៅ agent"
          disabled={!text.trim()}
          className="flex size-7 shrink-0 items-center justify-center rounded-md bg-primary text-primary-foreground disabled:opacity-50"
        >
          <ArrowUp className="size-3.5" />
        </button>
      </form>
    </div>
  );
}

function LastLine({ chatId, working }: { chatId: string; working: string | undefined }) {
  const messages = useMessages(chatId).data ?? [];
  const last = [...messages].reverse().find((m) => m.role !== "user");
  if (!working && !last) return null;
  return (
    <p className="mb-1 line-clamp-2 px-1 text-xs text-muted-foreground">
      {working ? `${working} កំពុងធ្វើការ…` : last?.content}
    </p>
  );
}
