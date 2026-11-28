import { expect, it } from "vitest";
import { previewUrl, selectPreviewTab } from "@/lib/browser-preview";

const tabs = [
  { id: "startup", url: "about:blank" },
  { id: "facebook", url: "https://www.facebook.com" },
  { id: "google", url: "https://www.google.com" },
];
it("shows the newest website instead of the startup blank tab", () => {
  expect(selectPreviewTab(tabs, null)?.id).toBe("google");
});
it("preserves the person's explicitly selected tab, even a blank one", () => {
  expect(selectPreviewTab(tabs, "startup")?.id).toBe("startup");
});
it("recovers selection after the selected tab is closed", () => {
  expect(selectPreviewTab(tabs, "closed")?.id).toBe("google");
  expect(selectPreviewTab([], null)).toBeUndefined();
});
it("keeps the signed viewer parameters when adding Browserbase options", () => {
  const url = new URL(previewUrl("https://viewer.test/?wss=signed&debug=true", "browserbase"));
  expect(url.searchParams.get("wss")).toBe("signed");
  expect(url.searchParams.get("navbar")).toBe("false");
});
it("handles a viewer URL without existing query parameters", () => {
  expect(previewUrl("https://viewer.test/live", "browserbase")).toBe(
    "https://viewer.test/live?navbar=false",
  );
});
it("preserves Steel's token and targets the requested page", () => {
  const url = new URL(previewUrl("https://viewer.test/live?token=signed", "steel", "page-2"));
  expect(url.searchParams.get("token")).toBe("signed");
  expect(url.searchParams.get("pageId")).toBe("page-2");
});
