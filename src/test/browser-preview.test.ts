import { expect, it } from "vitest";
import { previewOwner, previewUrl, selectPreviewTab, stepZoom } from "@/lib/browser-preview";

it("attributes an agent tab to its agent even when the saved label is stale", () => {
  expect(previewOwner({ agentId: "ceo", label: "old" }, [{ id: "ceo", name: "Ceo" }])).toEqual({
    kind: "agent",
    name: "Ceo",
  });
});
it("retains agent attribution when the agent list has not loaded", () => {
  expect(previewOwner({ agentId: "hr", label: "Hr" }, [])).toEqual({ kind: "agent", name: "Hr" });
});
it("does not attribute an unlabelled provider tab to the person", () => {
  expect(previewOwner({ agentId: null, label: "" }, []).kind).toBe("unknown");
});
it("retains explicit person attribution", () => {
  expect(previewOwner({ agentId: null, label: "person" }, [])).toEqual({
    kind: "person",
    name: "person",
  });
});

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

it("zooms the preview in half steps and stops at fit and at three times", () => {
  expect(stepZoom(1, 1)).toBe(1.5);
  expect(stepZoom(3, 1)).toBe(3);
  expect(stepZoom(1, -1)).toBe(1);
});
