export type PreviewTab = { id: string; url: string };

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
