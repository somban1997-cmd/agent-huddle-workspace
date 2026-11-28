export type PreviewTab = { id: string; url: string };

export function previewOwner(
  tab: { agentId: string | null; label: string },
  agents: { id: string; name: string }[],
) {
  const agent = agents.find((item) => item.id === tab.agentId);
  if (agent) return { kind: "agent" as const, name: agent.name };
  if (tab.agentId) return { kind: "agent" as const, name: tab.label || "Agent" };
  if (tab.label) return { kind: "person" as const, name: tab.label };
  return { kind: "unknown" as const, name: "មិនស្គាល់អ្នកបើក" };
}

/** Preserve an explicit selection; otherwise show the newest website rather than a startup tab. */
export function selectPreviewTab<T extends PreviewTab>(
  tabs: T[],
  selected: string | null,
): T | undefined {
  const chosen = tabs.find((tab) => tab.id === selected);
  if (chosen) return chosen;
  return (
    [...tabs].reverse().find((tab) => tab.url !== "about:blank" && Boolean(tab.url)) ?? tabs[0]
  );
}

export function previewUrl(value: string, provider: "browserbase" | "steel", targetId?: string) {
  const url = new URL(value);
  if (url.protocol !== "https:") throw new Error("Browser preview URL មិនត្រឹមត្រូវទេ។");
  if (provider === "browserbase") url.searchParams.set("navbar", "false");
  else {
    url.searchParams.set("interactive", "true");
    if (targetId) url.searchParams.set("pageId", targetId);
  }
  return url.toString();
}

export const ZOOM_MIN = 1;
export const ZOOM_MAX = 3;
/** Preview zoom moves in half steps between fit-to-panel and three times that size. */
export function stepZoom(zoom: number, direction: 1 | -1) {
  return Math.min(ZOOM_MAX, Math.max(ZOOM_MIN, zoom + direction * 0.5));
}
