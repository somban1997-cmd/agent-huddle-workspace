import { defineTool } from "@lovable.dev/mcp-js";

import { supabaseForUser } from "../supabase";

export default defineTool({
  name: "list_agents",
  title: "List agents",
  description:
    "List the signed-in person's Somban agents with their id, name, model, focus and skills. Use an id from here when assigning a task.",
  inputSchema: {},
  annotations: { readOnlyHint: true, idempotentHint: true, openWorldHint: false },
  handler: async (_args, ctx) => {
    if (!ctx.isAuthenticated())
      return { content: [{ type: "text", text: "Not authenticated" }], isError: true };
    const { data, error } = await supabaseForUser(ctx)
      .from("agents")
      .select("id, name, kind, model, instructions, skills")
      .order("created_at")
      .limit(200);
    if (error) return { content: [{ type: "text", text: error.message }], isError: true };
    const agents = (data ?? []).map((a) => ({
      id: a.id,
      name: a.name,
      team_builder: a.kind === "ban",
      model: a.model || "auto",
      focus: a.instructions.slice(0, 400),
      skills: [...a.skills],
    }));
    return {
      content: [
        {
          type: "text",
          text: agents.length
            ? agents.map((a) => `${a.id}: ${a.name} (${a.model})`).join("\n")
            : "No agents yet.",
        },
      ],
      structuredContent: { agents },
    };
  },
});
