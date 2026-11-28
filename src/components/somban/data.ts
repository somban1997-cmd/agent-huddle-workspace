import { useQuery } from "@tanstack/react-query";
import { useSyncExternalStore } from "react";

import { supabase } from "@/integrations/supabase/client";
import type { Tables } from "@/integrations/supabase/types";

export type Account = Tables<"ai_accounts">;
export type Agent = Tables<"agents">;
export type Chat = Tables<"chats">;
export type Message = Tables<"messages">;
export type Task = Tables<"tasks">;
export type Meeting = Tables<"meetings">;
export type Activity = Tables<"activity_log">;
export type MeetingRole = { agent_id: string; role: string };
export type Report = {
  summary?: string;
  causes?: string[];
  solutions?: { title: string; detail: string; owner?: string }[];
  risks?: string[];
  takeaways?: string[];
  error?: string;
};

async function rows<T>(q: PromiseLike<{ data: T[] | null; error: unknown }>): Promise<T[]> {
  const { data, error } = await q;
  if (error) throw error;
  return data ?? [];
}

export const useAccounts = () =>
  useQuery({
    queryKey: ["accounts"],
    queryFn: () => rows(supabase.from("ai_accounts").select("*").order("created_at")),
  });
export const useAgents = () =>
  useQuery({
    queryKey: ["agents"],
    queryFn: () => rows(supabase.from("agents").select("*").order("created_at")),
  });
export const useChats = () =>
  useQuery({
    queryKey: ["chats"],
    queryFn: () =>
      rows(supabase.from("chats").select("*").order("updated_at", { ascending: false })),
  });
export const useMessages = (chatId: string) =>
  useQuery({
    queryKey: ["messages", chatId],
    queryFn: () =>
      rows(
        supabase.from("messages").select("*").eq("chat_id", chatId).order("created_at").limit(500),
      ),
  });
export const useTasks = () =>
  useQuery({
    queryKey: ["tasks"],
    queryFn: () =>
      rows(supabase.from("tasks").select("*").order("created_at", { ascending: false })),
  });
export const useMeetings = () =>
  useQuery({
    queryKey: ["meetings"],
    queryFn: () =>
      rows(supabase.from("meetings").select("*").order("created_at", { ascending: false })),
  });
export const useActivity = () =>
  useQuery({
    queryKey: ["activity"],
    queryFn: () =>
      rows(
        supabase
          .from("activity_log")
          .select("*")
          .order("created_at", { ascending: false })
          .limit(300),
      ),
  });

/** The built-in agent that builds teams. Every person has exactly one and it cannot be deleted. */
export const BAN_AGENT = {
  name: "Ban",
  kind: "ban",
  model: "auto",
  color: "violet",
  instructions:
    "អ្នកជាជំនួយការធំរបស់ម្ចាស់ Somban។ អ្នកស្តាប់គោលដៅ រៀបចំក្រុម Agent ឲ្យសមនឹងការងារ ហើយបែងចែកការងារឲ្យពួកគេ។",
} as const;
export const isBan = (a: { kind: string }) => a.kind === "ban";
/** Ban Agent first, then everyone else in the order they were made. */
export const banFirst = <T extends { kind: string }>(agents: T[]): T[] => [
  ...agents.filter(isBan),
  ...agents.filter((a) => !isBan(a)),
];

export const isAi = (a: Account) => a.provider !== "browserbase" && a.provider !== "steel";
export const accountModels = (a?: Account | null): string[] =>
  ((a?.extra as { models?: string[] } | null)?.models ?? []) as string[];

/** How an agent's model setting reads in lists: an empty or "auto" setting is Auto. */
export const modelLabel = (model: string) => (!model || model === "auto" ? "Auto" : model);

export const PROVIDER_NAMES: Record<string, string> = {
  claude: "Claude",
  gemini: "Gemini",
  openai: "Codex / OpenAI",
  gateway: "Gateway API",
  browserbase: "Browserbase",
  steel: "Steel",
};

export const AGENT_COLORS: Record<string, string> = {
  blue: "bg-primary",
  violet: "bg-violet",
  green: "bg-green",
  amber: "bg-amber",
  red: "bg-destructive",
};

export const money = (n: number | string) => `$${Number(n).toFixed(Number(n) < 1 ? 3 : 2)}`;

// --- Workspace UI state: a tiny store so panes, dialogs and runners share it without prop chains.
export type View = "chats" | "tasks" | "activity" | "github" | "settings";
export type DialogState =
  | null
  | { type: "agent"; id?: string }
  | { type: "chat" }
  | { type: "meeting"; agentIds?: string[] };
type UI = {
  view: View;
  panes: string[];
  browser: boolean;
  dialog: DialogState;
  /** chat id → who is working there right now */
  busy: Record<string, string>;
};

let state: UI = { view: "chats", panes: [], browser: false, dialog: null, busy: {} };
const listeners = new Set<() => void>();
export const ui = {
  get: () => state,
  set(patch: Partial<UI>) {
    state = { ...state, ...patch };
    listeners.forEach((l) => l());
  },
  /** Opens a chat in the first pane, or beside the others (up to three) when split is asked for. */
  open(chatId: string, split = false) {
    const panes = state.panes.filter((p) => p !== chatId);
    const next = split ? [...panes, chatId].slice(-3) : [chatId, ...panes.slice(1)];
    ui.set({ panes: next, view: "chats" });
  },
  close(chatId: string) {
    ui.set({ panes: state.panes.filter((p) => p !== chatId) });
  },
  busy(chatId: string, who: string | null) {
    const busy = { ...state.busy };
    if (who) busy[chatId] = who;
    else delete busy[chatId];
    ui.set({ busy });
  },
};
export const useUi = () =>
  useSyncExternalStore(
    (l) => {
      listeners.add(l);
      return () => listeners.delete(l);
    },
    ui.get,
    ui.get,
  );
