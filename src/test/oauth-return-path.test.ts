import { describe, expect, it } from "vitest";

import { oauthReturnPath } from "@/lib/oauth-return-path";

describe("oauthReturnPath", () => {
  it("keeps a local consent path with its authorization id", () => {
    expect(oauthReturnPath("/.lovable/oauth/consent?authorization_id=abc")).toBe(
      "/.lovable/oauth/consent?authorization_id=abc",
    );
  });
  it("sends anything pointing outside the app to the home page", () => {
    for (const bad of ["https://evil.example", "//evil.example", "/\\evil.example/", "app", 5])
      expect(oauthReturnPath(bad)).toBe("/");
  });
});
