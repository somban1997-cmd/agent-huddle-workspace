// Plain rules for pasted provider keys: tidy them, spot the wrong kind of key before it is sent,
// and turn a provider's refusal into what the person can do about it.

/** Where a key comes from, and what has to be true for it to work. */
export const KEY_HELP: Record<string, { url: string; steps: string[] }> = {
  claude: {
    url: "https://console.anthropic.com/settings/keys",
    steps: [
      "បើក Anthropic Console ចុច Create Key រួច Copy។",
      "Paste key (sk-ant-api…) ខាងក្រោម។",
      "ត្រូវមាន credit ក្នុង Console។ គម្រោង Claude Pro/Max មិនរាប់បញ្ចូល API ទេ។",
    ],
  },
  gemini: {
    url: "https://aistudio.google.com/apikey",
    steps: [
      "បើក Google AI Studio ដោយ Gmail របស់អ្នក ចុច Create API key រួច Copy។",
      "Paste key ខាងក្រោម។ មិនត្រូវការ Google Client ID ទេ។",
    ],
  },
};

/** Removes what copying adds around or inside a key: spaces, line breaks, quotes, invisible marks. */
export function cleanKey(raw: string): string {
  return raw.replace(/[\s\u200B-\u200D\u2060\uFEFF]/g, "").replace(/^["'`“”‘’]+|["'`“”‘’]+$/g, "");
}

const NAMES: Record<string, string> = {
  claude: "Claude",
  gemini: "Gemini",
  openai: "OpenAI",
  gateway: "OpenRouter",
};

/** The provider a key certainly belongs to, or null when its look does not say. */
function ownerOf(key: string): string | null {
  if (key.startsWith("sk-ant-")) return "claude";
  if (key.startsWith("sk-or-")) return "gateway";
  if (key.startsWith("sk-proj-")) return "openai";
  if (key.startsWith("AIza")) return "gemini";
  return null;
}

/** Why a cleaned key cannot work for this provider, or null when it may. Only certain cases. */
export function keyProblem(provider: string, key: string): string | null {
  if (key.length < 8) return "សូមបញ្ចូល API key។";
  if (!/^[\x21-\x7E]+$/.test(key)) return "Key មានតួអក្សរខុស។ សូម Copy key ម្តងទៀត។";
  if (/^[^@/]+@[^@/]+\.[^@/]+$/.test(key)) return "នេះជា email មិនមែន API key ទេ។";
  if (key.startsWith("GOCSPX-") || key.endsWith(".apps.googleusercontent.com"))
    return "នេះជា Google Client ID/Secret មិនមែន API key ទេ។ វាត្រូវដាក់ក្នុង Secrets របស់ Lovable។";
  if (provider === "claude" && key.startsWith("sk-ant-oat"))
    return "នេះជា token របស់ Claude Pro/Max។ app នេះត្រូវការ API key (sk-ant-api…) ពី Anthropic Console។";
  // A gateway may front any vendor, so any vendor's key can be right there.
  const owner = ownerOf(key);
  if (owner && owner !== provider && ["claude", "gemini", "openai"].includes(provider))
    return `Key នេះជារបស់ ${NAMES[owner]} មិនមែន ${NAMES[provider]} ទេ។`;
  return null;
}

/** What to do about a failed connection, or null when the message already says enough. */
export function explainFailure(provider: string, detail: string): string | null {
  const name = NAMES[provider] ?? "សេវានេះ";
  if (/^Unauthorized/.test(detail)) return "ការចូល Somban ផុតកំណត់។ សូមចេញ រួចចូលម្តងទៀត។";
  if (/Key storage is not configured/.test(detail))
    return "Server មិនទាន់មាន KEY_ENCRYPTION_SECRET ទេ។ សូមដាក់វាក្នុង Secrets របស់ Lovable។";
  if (/Missing Supabase environment/.test(detail))
    return "Server មិនទាន់ភ្ជាប់ database ទេ។ សូមពិនិត្យ Lovable Cloud។";
  if (/credit balance/i.test(detail))
    return `${name} អស់ credit។ សូមបញ្ចូល credit ក្នុងគណនី API របស់អ្នក។`;
  if (/SERVICE_DISABLED|has not been used in project|is disabled/i.test(detail))
    return "Gemini API មិនទាន់បើកក្នុងគម្រោង Google នេះទេ។ សូមបង្កើត key ថ្មីពី AI Studio។";
  if (/^401:/.test(detail) || /API key not valid|API_KEY_INVALID|invalid x-api-key/i.test(detail))
    return `${name} មិនទទួល key នេះទេ។ សូមបង្កើត key ថ្មី រួច Copy ទាំងអស់។`;
  if (/location is not supported/i.test(detail)) return `${name} មិនអនុញ្ញាតពីទីតាំងនេះទេ។`;
  if (/^403:/.test(detail)) return `Key នេះគ្មានសិទ្ធិប្រើ ${name} API ទេ។`;
  if (/^429:/.test(detail)) return `${name} ដល់ដែនកំណត់។ សូមរង់ចាំបន្តិច ឬពិនិត្យ quota។`;
  if (/^(5\d\d|529):/.test(detail)) return `${name} មានបញ្ហាបណ្តោះអាសន្ន។ សូមសាកម្តងទៀត។`;
  return null;
}
