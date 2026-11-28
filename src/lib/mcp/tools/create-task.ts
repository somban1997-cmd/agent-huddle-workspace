import { ToolError, defineTool } from "@lovable.dev/mcp-js";
import { z } from "zod";

import { supabaseForUser } from "../supabase";

export default defineTool({
  name: "create_task",
  title: "Create task",
  description:
    "Add a task to the signed-in person's Somban task list, optionally assigned to one of their agents. The task waits in the list; the person hands it over to the agent in Somban.",
  inputSchema: {
    title: z.string().trim().min(1).max(200).describe("Short task title."),
    detail: z.string().max(4000).optional().describe("Longer description of the work."),
    agent_id: z
      .string()
      .uuid()
      .optional()
      .describe("Id of the agent to assign, taken from list_agents."),
  },
  annotations: { readOnlyHint: false, destructiveHint: false, openWorldHint: false },
  handler: async ({ title, detail, agent_id }, ctx) => {
    if (!ctx.isAuthenticated())
      return { content: [{ type: "text", text: "Not authenticated" }], isError: true };
    const supabase = supabaseForUser(ctx);
    let agentName: string | null = null;
    if (agent_id) {
      // Row rules only return the caller's own agents, so a foreign id is simply not found.
      const { data: agent } = await supabase
        .from("agents")
        .select("name")
        .eq("id", agent_id)
        .maybeSingle();
      if (!agent) throw new ToolError("Unknown agent_id; call list_agents for valid ids.");
      agentName = agent.name;
    }
    const { data, error } = await supabase
      .from("tasks")
      .insert({ title, detail: detail ?? "", agent_id: agent_id ?? null })
      .select("id, title, status")
      .single();
    if (error || !data) throw new ToolError(error?.message ?? "The task could not be saved.");
    await supabase.from("activity_log").insert({
      kind: "mcp_task",
      summary: `បង្កើត task តាម MCP៖ ${data.title}`,
      agent_name: "MCP",
    });
    return {
      content: [
        {
          type: "text",
          text: `Created task "${data.title}"${agentName ? ` for ${agentName}` : ""} (${data.id}).`,
        },
      ],
      structuredContent: {
        task: { id: data.id, title: data.title, status: data.status, agent_id: agent_id ?? null },
      },
    };
  },
});
