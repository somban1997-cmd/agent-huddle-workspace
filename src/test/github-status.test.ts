import { describe, expect, it } from "vitest";
import {
  commitAttribution,
  publicationState,
  TRACKED_BRANCH,
  TRACKED_REPOSITORY,
} from "@/lib/github-status";

describe("GitHub publication tracking", () => {
  it("tracks the user's repository and confirmed connected main branch", () => {
    expect(TRACKED_REPOSITORY).toBe("somban1997-cmd/agent-huddle-workspace");
    expect(TRACKED_BRANCH).toBe("main");
  });
  it("recommends Update only when GitHub is ahead of the published revision", () => {
    expect(publicationState("new", "old", "ahead")).toBe("update");
    expect(publicationState("new", "old", "behind")).toBe("diverged");
    expect(publicationState("new", "old", "diverged")).toBe("diverged");
  });
  it("reports current only when published and latest revisions match", () => {
    expect(publicationState("abc", "abc")).toBe("current");
    expect(publicationState("abc", null)).toBe("unknown");
    expect(publicationState("abc", "def")).toBe("unknown");
  });
  it("does not claim Claude authored a commit without an explicit co-author trailer", () => {
    expect(commitAttribution("Fix Claude account connection")).toBe("unspecified");
    expect(commitAttribution("Fix layout\n\nCo-authored-by: Claude <claude@example.com>")).toBe(
      "claude",
    );
  });
});
