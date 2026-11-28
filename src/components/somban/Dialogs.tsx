import { useQueryClient } from "@tanstack/react-query";
import { useEffect, useState } from "react";
import { toast } from "sonner";

import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { supabase } from "@/integrations/supabase/client";
import { AUTO_MODEL, TASK_LABELS, autoModelFor, isTextModel } from "@/lib/model-selection";
import { MAX_SKILLS, type Permission } from "@/lib/rules";
import { testAccount } from "@/lib/somban.functions";

import {
  AGENT_COLORS,
  PROVIDER_NAMES,
  accountModels,
  isAi,
  isBan,
  ui,
  useAccounts,
  useAgents,
  useUi,
} from "./data";

/** A new agent gets the next color so teammates are easy to tell apart. */
const COLOR_ORDER = Object.keys(AGENT_COLORS);
const ROLE_IDEAS = ["CEO", "HR", "អ្នកគ្រប់គ្រង", "Marketing", "Finance", "CTO"];
const PERMISSIONS: { value: Permission; title: string; text: string }[] = [
  {
    value: "advise",
    title: "ណែនាំប៉ុណ្ណោះ",
    text: "Agent ពិភាក្សា និងផ្តល់យោបល់ តែមិនធ្វើអ្វីទេ។",
  },
  {
    value: "small",
    title: "ធ្វើកិច្ចការតូចៗដោយខ្លួនឯង",
    text: "កិច្ចការធំ សុំការអនុញ្ញាតពីអ្នកជាមុន។",
  },
  {
    value: "full",
    title: "សម្រេចចិត្ត និងធ្វើទាំងអស់",
    text: "Agent ធ្វើតាមចំណុចទាំងអស់ដោយខ្លួនឯង។",
  },
];

export function Dialogs() {
  const { dialog } = useUi();
  const close = () => ui.set({ dialog: null });
  return (
    <Dialog open={dialog !== null} onOpenChange={(o) => !o && close()}>
      <DialogContent className="max-h-[90vh] overflow-y-auto text-[13px] sm:max-w-lg">
        {dialog?.type === "agent" && (
          <AgentForm key={dialog.id ?? "new"} id={dialog.id} close={close} />
        )}
        {dialog?.type === "chat" && <ChatForm close={close} />}
        {dialog?.type === "meeting" && <MeetingForm preset={dialog.agentIds} close={close} />}
      </DialogContent>
    </Dialog>
  );
}

function Field({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <label className="block">
      <div className="label-caps mb-1">{label}</div>
      {children}
    </label>
  );
}

function AgentForm({ id, close }: { id?: string | undefined; close: () => void }) {
  const qc = useQueryClient();
  const accounts = (useAccounts().data ?? []).filter(isAi);
  const allAgents = useAgents().data ?? [];
  const existing = allAgents.find((a) => a.id === id);
  const [name, setName] = useState(existing?.name ?? "");
  const [instructions, setInstructions] = useState(existing?.instructions ?? "");
  const ban = existing ? isBan(existing) : false;
  const [skills, setSkills] = useState((existing?.skills ?? []).join("\n"));
  const [accountId, setAccountId] = useState(existing?.account_id ?? "");
  const account = accounts.find((a) => a.id === accountId);
  const allModels = accountModels(account);
  const models = allModels.filter(isTextModel);
  const otherModels = allModels.filter((m) => !isTextModel(m));
  const [model, setModel] = useState(existing?.model || AUTO_MODEL);
  const [custom, setCustom] = useState(false);
  const [loadingModels, setLoadingModels] = useState(false);
  // Ask the provider what this account allows right now, so the list is never an old copy.
  useEffect(() => {
    if (!accountId) return;
    let live = true;
    setLoadingModels(true);
    testAccount({ data: { accountId } })
      .catch(() => null)
      .then(() => qc.invalidateQueries({ queryKey: ["accounts"] }))
      .finally(() => live && setLoadingModels(false));
    return () => {
      live = false;
    };
  }, [accountId, qc]);
  const choice =
    model === AUTO_MODEL ? "auto" : !custom && models.includes(model) ? model : "custom";
  const [color, setColor] = useState(
    existing?.color ?? COLOR_ORDER[allAgents.length % COLOR_ORDER.length] ?? "blue",
  );

  async function save(): Promise<void> {
    if (!name.trim()) return void toast.error("សូមដាក់ឈ្មោះ agent។");
    if (accountId && !model.trim()) return void toast.error("សូមជ្រើស model ឬ Auto។");
    const row = {
      name: name.trim(),
      instructions,
      account_id: accountId || null,
      // With no fixed account there is no fixed catalog, so the model is chosen per task too.
      model: accountId ? model.trim() : AUTO_MODEL,
      color,
      skills: skills
        .split("\n")
        .map((k) => k.trim().slice(0, 160))
        .filter(Boolean)
        .slice(0, MAX_SKILLS),
    };
    const { error } = id
      ? await supabase.from("agents").update(row).eq("id", id)
      : await supabase.from("agents").insert(row);
    if (error) return void toast.error("រក្សាទុក agent មិនបានទេ។");
    await qc.invalidateQueries({ queryKey: ["agents"] });
    toast.success(`បានរក្សាទុក ${row.name} · ${row.model === AUTO_MODEL ? "Auto" : row.model}`);
    close();
  }
  async function remove() {
    if (!id || !window.confirm(`លុប agent "${name}"?`)) return;
    await supabase.from("agents").delete().eq("id", id);
    qc.invalidateQueries({ queryKey: ["agents"] });
    close();
  }

  return (
    <>
      <DialogHeader>
        <DialogTitle>{id ? "កែ agent" : "Agent ថ្មី"}</DialogTitle>
      </DialogHeader>
      <div className="space-y-3">
        <Field label="ឈ្មោះ">
          <input
            className="field"
            value={name}
            onChange={(e) => setName(e.target.value)}
            placeholder="Claude_bot"
          />
        </Field>
        <Field label="AI account">
          <select
            className="field"
            value={accountId}
            onChange={(e) => {
              setAccountId(e.target.value);
              setModel(AUTO_MODEL);
            }}
          >
            <option value="">Auto — ជ្រើស account ដោយខ្លួនឯង</option>
            {accounts.map((a) => (
              <option key={a.id} value={a.id}>
                {PROVIDER_NAMES[a.provider]} · {a.label || a.key_hint}
              </option>
            ))}
          </select>
          <p className="mt-1 text-[11px] text-muted-foreground">
            {accounts.length === 0
              ? "មិនទាន់មាន account AI ទេ។ សូមភ្ជាប់ក្នុង Settings ជាមុន។"
              : accountId
                ? "បើ account នេះមិនដើរ Agent នឹងប្ដូរទៅ account AI ផ្សេងដោយខ្លួនឯង។"
                : "Agent ប្រើ account ណាដែលដើរ ហើយប្ដូរទៅ account ផ្សេងដោយខ្លួនឯងពេលមួយមិនដើរ។ Model ក៏ជ្រើសតាមការងារដែរ។"}
          </p>
        </Field>
        {accountId && (
          <Field label="Model">
            <select
              className="field font-mono"
              aria-label="Model"
              value={choice}
              onChange={(e) => {
                const v = e.target.value;
                setCustom(v === "custom");
                setModel(v === "auto" ? AUTO_MODEL : v === "custom" ? "" : v);
              }}
            >
              <option value="auto">Auto — ជ្រើសតាមការងារ</option>
              {models.map((m) => (
                <option key={m} value={m}>
                  {m}
                </option>
              ))}
              <option value="custom">វាយឈ្មោះ model ផ្សេង…</option>
              {otherModels.length > 0 && (
                <optgroup label="មិនគាំទ្រ chat (រូបភាព សំឡេង វីដេអូ)">
                  {otherModels.map((m) => (
                    <option key={m} value={m} disabled>
                      {m}
                    </option>
                  ))}
                </optgroup>
              )}
            </select>
            {choice === "custom" && (
              <input
                className="field mt-2 font-mono"
                aria-label="ឈ្មោះ model"
                value={model}
                onChange={(e) => setModel(e.target.value)}
                placeholder="វាយឈ្មោះ model"
              />
            )}
            {loadingModels && models.length === 0 ? (
              <p className="mt-1.5 text-muted-foreground">កំពុងទាញបញ្ជី model ពី account នេះ…</p>
            ) : models.length === 0 ? (
              <p className="mt-1.5 text-muted-foreground">
                ទាញបញ្ជី model ពី account នេះមិនបានទេ។ សូមពិនិត្យ account ក្នុង Settings។ Auto
                នៅតែអាចប្រើបាន។
              </p>
            ) : choice === "auto" ? (
              <div className="mt-1.5 rounded-md border bg-sunken px-2.5 py-1.5">
                <div className="mb-1 text-muted-foreground">
                  Auto នឹងប្រើ model ខាងក្រោមតាមការងារ ({allModels.length} model ក្នុង account នេះ)
                </div>
                {(["general", "writing", "coding", "reasoning", "browsing"] as const).map((t) => (
                  <div key={t} className="flex justify-between gap-3">
                    <span>{TASK_LABELS[t]}</span>
                    <span className="truncate font-mono">
                      {autoModelFor(t, account?.provider ?? "", models)}
                    </span>
                  </div>
                ))}
              </div>
            ) : (
              <p className="mt-1.5 text-muted-foreground">
                Agent នេះប្រើ model នេះជានិច្ច ({allModels.length} model ក្នុង account នេះ)។
              </p>
            )}
          </Field>
        )}
        <Field label="ការណែនាំ (តួនាទី និងរបៀបធ្វើការ)">
          <textarea
            className="field h-24 resize-none py-1.5"
            value={instructions}
            onChange={(e) => setInstructions(e.target.value)}
            placeholder="អ្នកជាអ្នកជំនាញ marketing…"
          />
        </Field>
        <Field label={`Skill (មួយបន្ទាត់មួយ ច្រើនបំផុត ${MAX_SKILLS})`}>
          <textarea
            className="field h-20 resize-none py-1.5"
            aria-label="Skill"
            value={skills}
            onChange={(e) => setSkills(e.target.value)}
            placeholder={"សរសេរ caption លក់ទំនិញ\nឆ្លើយសារអតិថិជន"}
          />
        </Field>
        {ban && (
          <p className="rounded-md border bg-sunken px-2.5 py-1.5 text-muted-foreground">
            Ban Agent អាចបង្កើតក្រុម Agent ដោយខ្លួនឯង និងបំពាក់ skill ឲ្យម្នាក់ៗ។ វាមិនអាចលុបបានទេ។
          </p>
        )}
        <div className="flex gap-2">
          {Object.entries(AGENT_COLORS).map(([c, cls]) => (
            <button
              key={c}
              type="button"
              aria-label={c}
              onClick={() => setColor(c)}
              className={`size-5 rounded-full ${cls} ${color === c ? "ring-2 ring-ring ring-offset-2 ring-offset-background" : ""}`}
            />
          ))}
        </div>
      </div>
      <DialogFooter>
        {id && !ban && (
          <Button variant="ghost" size="sm" className="mr-auto text-destructive" onClick={remove}>
            លុប
          </Button>
        )}
        <Button size="sm" onClick={save}>
          រក្សាទុក
        </Button>
      </DialogFooter>
    </>
  );
}

function AgentPicker({ picked, toggle }: { picked: string[]; toggle: (id: string) => void }) {
  const agents = useAgents().data ?? [];
  if (!agents.length)
    return <p className="text-muted-foreground">មិនទាន់មាន agent ទេ។ សូមបង្កើតមួយជាមុន។</p>;
  return (
    <div className="flex flex-wrap gap-1.5">
      {agents.map((a) => (
        <button
          key={a.id}
          type="button"
          onClick={() => toggle(a.id)}
          className={`flex h-7 items-center gap-1.5 rounded-md border px-2 ${picked.includes(a.id) ? "border-primary bg-primary-soft" : "bg-sunken text-muted-foreground"}`}
        >
          <span className={`size-2 rounded-full ${AGENT_COLORS[a.color] ?? "bg-primary"}`} />
          {a.name}
        </button>
      ))}
    </div>
  );
}

function ChatForm({ close }: { close: () => void }) {
  const qc = useQueryClient();
  const [title, setTitle] = useState("");
  const [picked, setPicked] = useState<string[]>([]);
  const toggle = (id: string) =>
    setPicked((p) => (p.includes(id) ? p.filter((x) => x !== id) : [...p, id]));

  async function create(): Promise<void> {
    if (!picked.length) return void toast.error("សូមជ្រើស agent យ៉ាងហោចណាស់មួយ។");
    const { data, error } = await supabase
      .from("chats")
      .insert({
        title: title.trim(),
        kind: picked.length > 1 ? "group" : "direct",
        agent_ids: picked,
      })
      .select("id")
      .single();
    if (error || !data) return void toast.error("បង្កើត chat មិនបានទេ។");
    await qc.invalidateQueries({ queryKey: ["chats"] });
    ui.open(data.id);
    close();
  }

  return (
    <>
      <DialogHeader>
        <DialogTitle>Chat ថ្មី</DialogTitle>
      </DialogHeader>
      <div className="space-y-3">
        <Field label="ចំណងជើង (មិនចាំបាច់)">
          <input className="field" value={title} onChange={(e) => setTitle(e.target.value)} />
        </Field>
        <div>
          <div className="label-caps mb-1">Agent — ជ្រើសច្រើនដើម្បីបង្កើត group chat</div>
          <AgentPicker picked={picked} toggle={toggle} />
        </div>
      </div>
      <DialogFooter>
        <Button size="sm" onClick={create}>
          បង្កើត
        </Button>
      </DialogFooter>
    </>
  );
}

function MeetingForm({ preset, close }: { preset?: string[] | undefined; close: () => void }) {
  const qc = useQueryClient();
  const agents = useAgents().data ?? [];
  const [topic, setTopic] = useState("");
  const [roles, setRoles] = useState<Record<string, string>>(() =>
    Object.fromEntries((preset ?? []).map((id, i) => [id, ROLE_IDEAS[i % ROLE_IDEAS.length]!])),
  );
  const [minutes, setMinutes] = useState(10);
  const [permission, setPermission] = useState<Permission>("advise");
  const [budget, setBudget] = useState(1);
  const picked = Object.keys(roles);
  const toggle = (id: string) =>
    setRoles((r) => {
      if (id in r) {
        const { [id]: _gone, ...rest } = r;
        return rest;
      }
      return { ...r, [id]: ROLE_IDEAS[Object.keys(r).length % ROLE_IDEAS.length]! };
    });

  async function start(): Promise<void> {
    if (!topic.trim()) return void toast.error("សូមដាក់ប្រធានបទ។");
    if (picked.length < 2) return void toast.error("សូមជ្រើស agent យ៉ាងហោចណាស់ពីរ។");
    if (!(minutes >= 1) || !(budget > 0))
      return void toast.error("សូមពិនិត្យម៉ោង និងដែនកំណត់ចំណាយ។");
    const { data: chat, error } = await supabase
      .from("chats")
      .insert({ title: topic.trim().slice(0, 60), kind: "meeting", agent_ids: picked })
      .select("id")
      .single();
    if (error || !chat) return void toast.error("បើកការប្រជុំមិនបានទេ។");
    const roleList = picked.map((id) => ({ agent_id: id, role: roles[id] || "សមាជិក" }));
    const { error: mErr } = await supabase.from("meetings").insert({
      chat_id: chat.id,
      topic: topic.trim(),
      roles: roleList,
      duration_minutes: minutes,
      permission,
      budget_usd: budget,
      ends_at: new Date(Date.now() + minutes * 60_000).toISOString(),
    });
    if (mErr) return void toast.error("បើកការប្រជុំមិនបានទេ។");
    const who = roleList
      .map((r) => `${agents.find((a) => a.id === r.agent_id)?.name} (${r.role})`)
      .join(", ");
    await supabase.from("messages").insert({
      chat_id: chat.id,
      role: "system",
      content: `ការប្រជុំចាប់ផ្តើម · ${minutes} នាទី\nប្រធានបទ៖ ${topic.trim()}\nអ្នកចូលរួម៖ ${who}`,
    });
    await supabase.from("activity_log").insert({
      kind: "meeting_start",
      summary: topic.trim().slice(0, 200),
      agent_name: "ខ្ញុំ",
      chat_id: chat.id,
    });
    await qc.invalidateQueries();
    ui.open(chat.id);
    close();
  }

  return (
    <>
      <DialogHeader>
        <DialogTitle>បន្ទប់ប្រជុំ</DialogTitle>
      </DialogHeader>
      <div className="space-y-3">
        <Field label="ប្រធានបទ">
          <textarea
            className="field h-16 resize-none py-1.5"
            value={topic}
            onChange={(e) => setTopic(e.target.value)}
            placeholder="Social media យើងកំពុង down ត្រូវធ្វើម៉េច?"
          />
        </Field>
        <div>
          <div className="label-caps mb-1">អ្នកចូលរួម និងតួនាទី</div>
          <AgentPicker picked={picked} toggle={toggle} />
          <div className="mt-2 space-y-1.5">
            {picked.map((id) => (
              <div key={id} className="flex items-center gap-2">
                <span className="w-28 truncate">{agents.find((a) => a.id === id)?.name}</span>
                <input
                  className="field"
                  list="somban-roles"
                  value={roles[id]}
                  onChange={(e) => setRoles((r) => ({ ...r, [id]: e.target.value }))}
                  placeholder="តួនាទី"
                />
              </div>
            ))}
            <datalist id="somban-roles">
              {ROLE_IDEAS.map((r) => (
                <option key={r} value={r} />
              ))}
            </datalist>
          </div>
        </div>
        <div className="grid grid-cols-2 gap-3">
          <Field label="រយៈពេល (នាទី)">
            <input
              className="field"
              type="number"
              min={1}
              max={120}
              value={minutes}
              onChange={(e) => setMinutes(Number(e.target.value))}
            />
          </Field>
          <Field label="ដែនកំណត់ចំណាយ API (USD)">
            <input
              className="field"
              type="number"
              min={0.05}
              step={0.05}
              value={budget}
              onChange={(e) => setBudget(Number(e.target.value))}
            />
          </Field>
        </div>
        <div>
          <div className="label-caps mb-1">សិទ្ធិរបស់ agent</div>
          <div className="space-y-1.5">
            {PERMISSIONS.map((p) => (
              <button
                key={p.value}
                type="button"
                onClick={() => setPermission(p.value)}
                className={`block w-full rounded-md border px-2.5 py-1.5 text-left ${permission === p.value ? "border-primary bg-primary-soft" : "bg-sunken"}`}
              >
                <div className="font-semibold">{p.title}</div>
                <div className="text-muted-foreground">{p.text}</div>
              </button>
            ))}
          </div>
        </div>
      </div>
      <DialogFooter>
        <Button size="sm" onClick={start}>
          ចាប់ផ្តើមប្រជុំ
        </Button>
      </DialogFooter>
    </>
  );
}
