import { pickDefaultModel } from "./rules";

export const AUTO_MODEL = "auto";
export type ModelTask = "general" | "writing" | "coding" | "reasoning" | "browsing" | "video";
export const TASK_LABELS: Record<ModelTask, string> = {
  general: "ការងារទូទៅ",
  writing: "សរសេរមាតិកា",
  coding: "សរសេរកូដ",
  reasoning: "វិភាគ និងរៀបចំផែនការ",
  browsing: "ប្រើ browser និង website",
  video: "បង្កើតវីដេអូ",
};

/** Only text-output models supported by the current provider adapters can be dispatched. */
export function isTextModel(model: string): boolean {
  return !/embedding|rerank|moderation|whisper|tts|transcrib|realtime|audio|image|imagen|dall-e|sora|veo|video|diffusion|flux|stable-diffusion|instruct|search-preview|deep-research|computer-use|babbage|davinci/i.test(
    model,
  );
}

function explicitTask(text: string): ModelTask | null {
  const value = text.toLowerCase();
  // A video script or storyboard is writing, not rendering a video file.
  if (/\b(script|storyboard|caption)\b|ស្គ្រីប|សាច់រឿង|សេណារីយ៉ូ/.test(value)) return "writing";
  if (
    /(?:create|generate|render|make|produce)[\s\S]{0,60}(?:video|clip)|(?:video|clip)[\s\S]{0,30}(?:generation|rendering)|(?:បង្កើត|ផលិត|ធ្វើ)[\s\S]{0,30}វីដេអូ/.test(
      value,
    )
  )
    return "video";
  // Opening sites, logging in and posting need a model that reliably writes the action blocks.
  if (
    /\b(facebook|instagram|tiktok|youtube|google|gmail|telegram|linkedin|website|web|browser|tab|url|log ?in|sign ?in)\b|https?:\/\/|www\.|ចូល(?!រួម)|បើក|គេហទំព័រ|វេបសាយ|ស្វែងរក|ផុស|ប្រកាស/.test(
      value,
    )
  )
    return "browsing";
  if (/\b(code|coding|debug|program|typescript|javascript|python|sql)\b|សរសេរកូដ|កែកូដ/.test(value))
    return "coding";
  if (
    /\b(analy[sz]e|analysis|strategy|reasoning|math|plan|report)\b|វិភាគ|យុទ្ធសាស្ត្រ|ផែនការ|របាយការណ៍/.test(
      value,
    )
  )
    return "reasoning";
  if (
    /\b(write|writer|ghostwriter|godwriter|copywriting|article|blog|story|post)\b|សរសេរ|អត្ថបទ|មាតិកា/.test(
      value,
    )
  )
    return "writing";
  return null;
}

export function detectModelTask(task: string, instructions = ""): ModelTask {
  return explicitTask(task) ?? explicitTask(instructions) ?? "general";
}

const PREFERENCES: Record<Exclude<ModelTask, "video">, RegExp[]> = {
  writing: [/sonnet/i, /gemini.*pro/i, /gpt-5(?:\.|$)/i, /gpt-4\.1/i, /opus/i, /flash/i],
  coding: [/codex/i, /sonnet/i, /gpt-5/i, /deepseek.*coder|qwen.*coder/i, /gemini.*pro/i],
  reasoning: [
    /opus/i,
    /gemini.*pro/i,
    /(?:^|\/)o[134](?:-|$)/i,
    /gpt-5/i,
    /deepseek.*r1/i,
    /sonnet/i,
  ],
  browsing: [/sonnet/i, /gpt-5(?:\.|$)/i, /gemini.*pro/i, /gpt-4\.1/i, /flash/i, /opus/i],
  general: [/flash/i, /haiku/i, /mini/i, /sonnet/i, /gpt-5/i],
};

/** The model Auto uses for a kind of work, chosen only from the account's own list; "" when it has none. */
export function autoModelFor(
  task: Exclude<ModelTask, "video">,
  provider: string,
  catalog: string[],
): string {
  const models = [...new Set(catalog)]
    .filter(isTextModel)
    .sort((a, b) => b.localeCompare(a, "en", { numeric: true }));
  for (const preference of PREFERENCES[task]) {
    const model = models.find((m) => preference.test(m));
    if (model) return model;
  }
  return pickDefaultModel(provider, models);
}

export type ModelSelection = { model: string; task: ModelTask; automatic: boolean };

/** No invented model IDs, cross-account switching, or additional paid routing calls. */
export function selectModel(input: {
  configured: string;
  provider: string;
  models: string[];
  task: string;
  instructions?: string;
}): ModelSelection {
  const task = detectModelTask(input.task, input.instructions);
  if (task === "video") {
    throw new Error(
      "Somban មិនទាន់អាចបង្កើតឯកសារវីដេអូបានទេ។ អាចសរសេរស្គ្រីប និង storyboard បាន ប៉ុន្តែការបង្កើតវីដេអូត្រូវការសេវាវីដេអូដែលមិនទាន់បានភ្ជាប់។",
    );
  }
  if (input.configured !== AUTO_MODEL) {
    if (!input.configured || !isTextModel(input.configured)) {
      throw new Error("Model នេះមិនគាំទ្រ chat ទេ។ សូមជ្រើស Auto ឬ model សម្រាប់អត្ថបទ។");
    }
    return { model: input.configured, task, automatic: false };
  }
  const model = autoModelFor(task, input.provider, input.models);
  if (!model)
    throw new Error(
      "មិនទាន់មានបញ្ជី model សម្រាប់ Auto ទេ។ សូមចុច Test លើ account ក្នុង Settings ជាមុន។",
    );
  return { model, task, automatic: true };
}
