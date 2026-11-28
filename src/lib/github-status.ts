export const TRACKED_REPOSITORY = "somban1997-cmd/agent-huddle-workspace";
export const TRACKED_BRANCH = "main";
export const PUBLISHED_ORIGIN = "https://agent-huddle-workspace.lovable.app";

export type PublicationState = "current" | "update" | "unknown" | "diverged";

/** Never infer successful publication from a timestamp or a locally acknowledged commit. */
export function publicationState(
  latest: string,
  published: string | null,
  comparison?: string,
): PublicationState {
  if (!published) return "unknown";
  if (latest === published) return "current";
  if (comparison === "ahead") return "update";
  if (comparison === "diverged" || comparison === "behind") return "diverged";
  return "unknown";
}

export function commitAttribution(message: string): "claude" | "unspecified" {
  return /^co-authored-by:\s*Claude(?:\s|<)/im.test(message) ? "claude" : "unspecified";
}
