import { useQueryClient } from "@tanstack/react-query";
import { useNavigate } from "@tanstack/react-router";
import { Loader2, Plus } from "lucide-react";
import { useEffect, useState } from "react";
import { toast } from "sonner";

import { supabase } from "@/integrations/supabase/client";
import { connectAccount, testAccount } from "@/lib/somban.functions";

import {
  AGENT_COLORS,
  PROVIDER_NAMES,
  accountModels,
  ui,
  useAccounts,
  useAgents,
  type Account,
} from "./data";

type ProviderDef = {
  id: Account["provider"];
  hint: string;
  placeholder: string;
  baseUrl?: boolean;
  projectId?: boolean;
};
const AI: ProviderDef[] = [
  { id: "claude", hint: "API key ពី console.anthropic.com", placeholder: "sk-ant-…" },
  { id: "gemini", hint: "API key ពី Google AI Studio", placeholder: "AIza…" },
  { id: "openai", hint: "API key ពី platform.openai.com", placeholder: "sk-…" },
  {
    id: "gateway",
    hint: "OpenRouter ឬ API ណាដែលដូច OpenAI",
    placeholder: "sk-or-v1-…",
    baseUrl: true,
  },
];
const BROWSERS: ProviderDef[] = [
  {
    id: "browserbase",
    hint: "API key ពី browserbase.com",
    placeholder: "bb_live_…",
    projectId: true,
  },
  { id: "steel", hint: "API key ពី steel.dev", placeholder: "ste-…" },
];

export function SettingsView({ email }: { email: string }) {
  const agents = useAgents().data ?? [];
  const accounts = useAccounts().data ?? [];
  return (
    <div className="min-w-0 flex-1 overflow-y-auto">
      <div className="mx-auto max-w-3xl space-y-8 p-5">
        <Section
          title="AI Accounts"
          text="Key របស់អ្នកត្រូវបានអ៊ិនគ្រីប ហើយមិនដែលបង្ហាញវិញទេ។ Agent នីមួយៗជ្រើស account មួយពីទីនេះ។"
        >
          {AI.map((p) => (
            <ProviderCard key={p.id} def={p} />
          ))}
        </Section>
        <Section
          title="Browser លើ cloud"
          text="ភ្ជាប់សេវាមួយ ឬទាំងពីរ។ Login របស់អ្នកក្នុង browser ត្រូវបានរក្សាទុកសម្រាប់ថ្ងៃក្រោយ។"
        >
          {BROWSERS.map((p) => (
            <ProviderCard key={p.id} def={p} />
          ))}
        </Section>
        <Section title="Agent" text="Agent នីមួយៗមាន account និង model ផ្ទាល់ខ្លួន។">
          <div className="divide-y rounded-lg border bg-panel">
            {agents.map((a) => (
              <button
                key={a.id}
                onClick={() => ui.set({ dialog: { type: "agent", id: a.id } })}
                className="flex h-9 w-full items-center gap-2 px-3 text-left hover:bg-accent"
              >
                <span className={`size-2 rounded-full ${AGENT_COLORS[a.color] ?? "bg-primary"}`} />
                <span className="font-semibold">{a.name}</span>
                <span className="truncate font-mono text-[11px] text-muted-foreground">
                  {PROVIDER_NAMES[accounts.find((x) => x.id === a.account_id)?.provider ?? ""] ??
                    "គ្មាន account"}{" "}
                  · {a.model || "គ្មាន model"}
                </span>
              </button>
            ))}
            <button
              onClick={() => ui.set({ dialog: { type: "agent" } })}
              className="flex h-9 w-full items-center gap-2 px-3 text-primary hover:bg-accent"
            >
              <Plus className="size-3.5" /> Agent ថ្មី
            </button>
          </div>
        </Section>
        <Section title="Theme" text="">
          <ThemePicker />
        </Section>
        <Section title="Account" text={email}>
          <SignOut />
        </Section>
      </div>
    </div>
  );
}

function Section({
  title,
  text,
  children,
}: {
  title: string;
  text: string;
  children: React.ReactNode;
}) {
  return (
    <section>
      <h2 className="text-[15px] font-semibold">{title}</h2>
      {text && <p className="mt-0.5 mb-3 text-muted-foreground">{text}</p>}
      <div className={text ? "space-y-2" : "mt-3 space-y-2"}>{children}</div>
    </section>
  );
}

function ProviderCard({ def }: { def: ProviderDef }) {
  const qc = useQueryClient();
  const connected = (useAccounts().data ?? []).filter((a) => a.provider === def.id);
  const [open, setOpen] = useState(false);
  const [label, setLabel] = useState("");
  const [apiKey, setApiKey] = useState("");
  const [baseUrl, setBaseUrl] = useState("https://openrouter.ai/api/v1");
  const [projectId, setProjectId] = useState("");
  const [busy, setBusy] = useState<string | null>(null);

  async function connect(e: React.FormEvent): Promise<void> {
    e.preventDefault();
    if (apiKey.trim().length < 8) return void toast.error("សូមបញ្ចូល API key។");
    setBusy("new");
    try {
      const r = await connectAccount({
        data: {
          provider: def.id as never,
          label: label.trim(),
          apiKey: apiKey.trim(),
          ...(def.baseUrl ? { baseUrl } : {}),
          ...(def.projectId && projectId.trim() ? { projectId: projectId.trim() } : {}),
        },
      });
      if (r.ok) toast.success(`${PROVIDER_NAMES[def.id]} បានភ្ជាប់ហើយ។`);
      else toast.error(`បានរក្សាទុក តែ Test បរាជ័យ៖ ${r.error}`);
      setApiKey("");
      setLabel("");
      setOpen(false);
    } catch {
      toast.error("ភ្ជាប់មិនបានទេ។ សូមពិនិត្យ key ម្តងទៀត។");
    }
    setBusy(null);
    qc.invalidateQueries({ queryKey: ["accounts"] });
  }
  async function test(id: string) {
    setBusy(id);
    const r = await testAccount({ data: { accountId: id } }).catch(() => ({
      ok: false as const,
      error: "",
    }));
    if (r.ok) toast.success("Test ជោគជ័យ។");
    else toast.error(`Test បរាជ័យ៖ ${r.error}`);
    setBusy(null);
    qc.invalidateQueries({ queryKey: ["accounts"] });
  }
  async function disconnect(a: Account) {
    if (!window.confirm(`Disconnect ${PROVIDER_NAMES[a.provider]}? Key នឹងត្រូវលុបចោល។`)) return;
    const { error } = await supabase.from("ai_accounts").delete().eq("id", a.id);
    if (error) toast.error("Disconnect មិនបានទេ។");
    qc.invalidateQueries();
  }

  return (
    <div className="rounded-lg border bg-panel">
      <div className="flex h-10 items-center gap-2 px-3">
        <span className="font-semibold">{PROVIDER_NAMES[def.id]}</span>
        <span className="truncate text-muted-foreground">{def.hint}</span>
        <button
          onClick={() => setOpen((o) => !o)}
          className="ml-auto h-6 shrink-0 rounded-md border bg-secondary px-2 hover:bg-accent"
        >
          {open ? "បោះបង់" : "ភ្ជាប់"}
        </button>
      </div>
      {connected.map((a) => (
        <div key={a.id} className="flex min-h-9 flex-wrap items-center gap-2 border-t px-3 py-1">
          <span
            className={`tag ${a.status === "ok" ? "bg-green-soft text-green" : a.status === "error" ? "bg-red-soft text-destructive" : "bg-secondary text-muted-foreground"}`}
          >
            {a.status === "ok" ? "ភ្ជាប់ហើយ" : a.status === "error" ? "មានបញ្ហា" : "មិនទាន់ test"}
          </span>
          <span>{a.label || PROVIDER_NAMES[a.provider]}</span>
          <span className="font-mono text-[11px] text-muted-foreground">{a.key_hint}</span>
          {accountModels(a).length > 0 && (
            <span className="text-[11px] text-muted-foreground">
              {accountModels(a).length} model
            </span>
          )}
          <div className="ml-auto flex gap-1.5">
            <button
              disabled={busy === a.id}
              onClick={() => test(a.id)}
              className="flex h-6 items-center gap-1 rounded-md border bg-secondary px-2 hover:bg-accent disabled:opacity-50"
            >
              {busy === a.id && <Loader2 className="size-3 animate-spin" />} Test
            </button>
            <button
              onClick={() => disconnect(a)}
              className="h-6 rounded-md border px-2 text-destructive hover:bg-red-soft"
            >
              Disconnect
            </button>
          </div>
          {a.status === "error" && a.status_detail && (
            <div className="w-full pb-1 font-mono text-[11px] break-all text-destructive">
              {a.status_detail}
            </div>
          )}
        </div>
      ))}
      {open && (
        <form onSubmit={connect} className="grid gap-2 border-t bg-sunken p-3 sm:grid-cols-2">
          <input
            className="field"
            value={label}
            onChange={(e) => setLabel(e.target.value)}
            placeholder="ឈ្មោះ (ឧ. ការងារ)"
            maxLength={60}
          />
          <input
            className="field font-mono"
            type="password"
            autoComplete="off"
            value={apiKey}
            onChange={(e) => setApiKey(e.target.value)}
            placeholder={def.placeholder}
          />
          {def.baseUrl && (
            <input
              className="field font-mono sm:col-span-2"
              value={baseUrl}
              onChange={(e) => setBaseUrl(e.target.value)}
              placeholder="Base URL"
            />
          )}
          {def.projectId && (
            <input
              className="field font-mono sm:col-span-2"
              value={projectId}
              onChange={(e) => setProjectId(e.target.value)}
              placeholder="Project ID (មិនចាំបាច់)"
            />
          )}
          <button
            disabled={busy === "new"}
            className="flex h-7 items-center justify-center gap-1.5 rounded-md bg-primary px-3 text-primary-foreground disabled:opacity-60 sm:col-span-2 sm:justify-self-start"
          >
            {busy === "new" && <Loader2 className="size-3.5 animate-spin" />} រក្សាទុក និង Test
          </button>
        </form>
      )}
    </div>
  );
}

export function applyTheme(t: string) {
  localStorage.setItem("somban-theme", t);
  const dark =
    t === "dark" || (t === "system" && window.matchMedia("(prefers-color-scheme: dark)").matches);
  document.documentElement.classList.toggle("dark", dark);
}

function ThemePicker() {
  const [theme, setTheme] = useState("dark");
  useEffect(() => setTheme(localStorage.getItem("somban-theme") ?? "dark"), []);
  return (
    <div className="inline-flex rounded-md border bg-sunken p-0.5">
      {[
        ["dark", "ងងឹត"],
        ["light", "ភ្លឺ"],
        ["system", "តាមឧបករណ៍"],
      ].map(([v, label]) => (
        <button
          key={v}
          onClick={() => {
            setTheme(v!);
            applyTheme(v!);
          }}
          className={`h-6 rounded px-3 ${theme === v ? "bg-secondary text-foreground" : "text-muted-foreground"}`}
        >
          {label}
        </button>
      ))}
    </div>
  );
}

function SignOut() {
  const qc = useQueryClient();
  const navigate = useNavigate();
  async function signOut() {
    await qc.cancelQueries();
    qc.clear();
    await supabase.auth.signOut();
    navigate({ to: "/auth", replace: true });
  }
  return (
    <button onClick={signOut} className="h-7 rounded-md border bg-panel px-3 hover:bg-accent">
      ចេញពី account
    </button>
  );
}
