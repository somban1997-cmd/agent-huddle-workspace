import { auth, defineMcp } from "@lovable.dev/mcp-js";

import createTaskTool from "./tools/create-task";
import listAgentsTool from "./tools/list-agents";

// Vite inlines the stable project ref; the runtime backend URL may be a proxy, which token
// issuer matching rejects.
const projectRef = import.meta.env["VITE_SUPABASE_PROJECT_ID"] ?? "project-ref-unset";

export default defineMcp({
  name: "somban-ai-workspace",
  title: "Somban AI Workspace",
  version: "0.1.0",
  instructions:
    "Tools for a person's Somban workspace. Use `list_agents` to see their AI agents, and `create_task` to add work to their task list, optionally assigned to an agent.",
  auth: auth.oauth.issuer({
    issuer: `https://${projectRef}.supabase.co/auth/v1`,
    acceptedAudiences: "authenticated",
  }),
  tools: [listAgentsTool, createTaskTool],
});
