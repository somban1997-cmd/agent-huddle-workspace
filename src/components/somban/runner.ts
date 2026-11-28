// Drives agent turns from the browser: each turn is one short server call, so a ten-minute
// meeting never depends on a single long request. Work continues only while Somban is open.
import type { QueryClient } from "@tanstack/react-query";
import { toast } from "sonner";

import { supabase } from "@/integrations/supabase/client";
import { mentionedIds } from "@/lib/rules";
import { agentReply, finishMeeting, meetingTurn } from "@/lib/somban.functions";

import { ui, type Agent, type Chat, type Meeting } from "./data";

/** Bumped by the emergency stop; every running loop quits when it no longer matches. */
let epoch = 0;
const meetingsRunning = new Set<string>();
const MAX_CHAIN = 8;
/** Times one agent may keep going on its own after a browser step, per message. */
const MAX_FOLLOW_UPS = 3;

function refresh(qc: QueryClient, chatId: string) {
  // "browser" too, so a tab an agent just opened shows at once instead of on the next check.
  for (const key of [
    ["messages", chatId],
    ["tasks"],
    ["activity"],
    ["meetings"],
    ["chats"],
    ["browser"],
    // Ban Agent may have just added teammates.
    ["agents"],
  ]) {
    qc.invalidateQueries({ queryKey: key });
  }
}

export async function sendToChat(
  qc: QueryClient,
  chat: Chat,
  agents: Agent[],
  text: string,
  live: boolean,
  /** Agents chosen at the message box; an @mention in the text still wins. */
  targets: string[] = [],
) {
  const { error } = await supabase
    .from("messages")
    .insert({ chat_id: chat.id, role: "user", content: text });
  if (error) {
    toast.error("ផ្ញើសារមិនបានទេ។");
    return;
  }
  await supabase
    .from("chats")
    .update({
      updated_at: new Date().toISOString(),
      ...(chat.title ? {} : { title: text.slice(0, 48) }),
    })
    .eq("id", chat.id);
  refresh(qc, chat.id);
  // In a running meeting the agents are already taking turns and will read the new message.
  if (live) return;

  const members = agents.filter((a) => chat.agent_ids.includes(a.id));
  const named = mentionedIds(text, members);
  const present = (id: string) => members.some((m) => m.id === id);
  const chosen = targets.filter(present);
  const queue = named.length ? named : chosen.length ? chosen : chat.agent_ids.filter(present);
  const mine = epoch;
  const followUps = new Map<string, number>();
  for (let turn = 0; turn < MAX_CHAIN && queue.length && mine === epoch; turn++) {
    const agentId = queue.shift()!;
    ui.busy(chat.id, members.find((m) => m.id === agentId)?.name ?? "Agent");
    try {
      const r = await agentReply({ data: { chatId: chat.id, agentId } });
      // After a browser step the same agent looks at the result before anyone else speaks.
      const used = followUps.get(agentId) ?? 0;
      if (r.acted && used < MAX_FOLLOW_UPS) {
        followUps.set(agentId, used + 1);
        queue.unshift(agentId);
      }
      // A teammate named with @ speaks next.
      for (const id of r.mentions) if (!queue.includes(id)) queue.push(id);
    } catch {
      toast.error("Agent ឆ្លើយមិនបានទេ។");
    }
    refresh(qc, chat.id);
  }
  ui.busy(chat.id, null);
}

export async function driveMeeting(qc: QueryClient, m: Meeting) {
  if (meetingsRunning.has(m.id)) return;
  meetingsRunning.add(m.id);
  const mine = epoch;
  let failures = 0;
  try {
    while (mine === epoch) {
      ui.busy(m.chat_id, "ការប្រជុំ");
      const r = await meetingTurn({ data: { meetingId: m.id } });
      refresh(qc, m.chat_id);
      failures = r.error ? failures + 1 : 0;
      const stop = failures >= 3 ? ("error" as const) : r.stop;
      if (stop === "stopped") break;
      if (stop) {
        ui.busy(m.chat_id, "Report");
        await finishMeeting({ data: { meetingId: m.id, reason: stop } });
        refresh(qc, m.chat_id);
        toast.success("ការប្រជុំចប់ហើយ។ Report រួចរាល់។");
        break;
      }
    }
  } catch {
    toast.error("ការប្រជុំជួបបញ្ហា។ វានឹងបន្តពេលអ្នកបើកទំព័រឡើងវិញ។");
  } finally {
    meetingsRunning.delete(m.id);
    ui.busy(m.chat_id, null);
  }
}

/** Stops every agent now: running loops quit and running meetings are marked stopped. */
export async function emergencyStop(qc: QueryClient) {
  epoch++;
  ui.set({ busy: {} });
  await supabase
    .from("meetings")
    .update({ status: "stopped", stop_reason: "emergency" })
    .eq("status", "running");
  await supabase
    .from("activity_log")
    .insert({ kind: "emergency_stop", summary: "បញ្ឈប់បន្ទាន់", agent_name: "ខ្ញុំ" });
  qc.invalidateQueries();
  toast.warning("បានបញ្ឈប់ agent ទាំងអស់។");
}

export async function writeReport(qc: QueryClient, m: Meeting) {
  ui.busy(m.chat_id, "Report");
  try {
    await finishMeeting({ data: { meetingId: m.id, reason: "stopped" } });
  } catch {
    toast.error("សរសេរ report មិនបានទេ។");
  }
  ui.busy(m.chat_id, null);
  refresh(qc, m.chat_id);
}
