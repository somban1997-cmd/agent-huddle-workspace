import { describe, expect, it } from "vitest";

import {
  accountOrder,
  autoModelFor,
  detectModelTask,
  modelOnAccount,
  selectModel,
} from "@/lib/model-selection";

const account = {
  configured: "auto",
  provider: "gateway",
  models: [
    "google/gemini-2.5-flash",
    "anthropic/claude-sonnet-4",
    "openai/gpt-5-codex",
    "anthropic/claude-opus-4",
    "openai/sora-2",
  ],
};

describe("Auto agent models", () => {
  it("selects a writing model for a ghostwriter", () => {
    expect(
      selectModel({ ...account, task: "Write a blog article", instructions: "Ghostwriter" }).model,
    ).toBe("anthropic/claude-sonnet-4");
  });
  it("adapts to coding even when the agent is a writer", () => {
    expect(
      selectModel({ ...account, task: "Debug this TypeScript code", instructions: "Ghostwriter" })
        .model,
    ).toBe("openai/gpt-5-codex");
  });
  it("uses a reasoning model for strategy", () => {
    expect(selectModel({ ...account, task: "វិភាគ និងរៀបចំផែនការ" }).model).toBe(
      "anthropic/claude-opus-4",
    );
  });
  it("uses only models listed on the selected account", () => {
    expect(
      selectModel({ ...account, models: ["google/gemini-2.5-flash"], task: "Write a post" }).model,
    ).toBe("google/gemini-2.5-flash");
  });
  it("retains the user's manual model", () => {
    expect(
      selectModel({ ...account, configured: "google/gemini-2.5-flash", task: "Write a post" }),
    ).toEqual({ model: "google/gemini-2.5-flash", task: "writing", automatic: false });
  });
  it("does not dispatch video creation to a chat model in either mode", () => {
    for (const configured of ["auto", "openai/sora-2", "anthropic/claude-sonnet-4"]) {
      expect(() => selectModel({ ...account, configured, task: "បង្កើតវីដេអូ ១០ វិនាទី" })).toThrow(
        "មិនទាន់អាចបង្កើតឯកសារវីដេអូ",
      );
    }
  });
  it("can write a video script without claiming to render video", () => {
    expect(detectModelTask("សរសេរស្គ្រីបសម្រាប់វីដេអូ")).toBe("writing");
    expect(selectModel({ ...account, task: "Write a video script" }).model).toBe(
      "anthropic/claude-sonnet-4",
    );
  });
  it("rejects an empty or non-text catalog instead of inventing a model", () => {
    expect(() =>
      selectModel({
        ...account,
        models: ["openai/sora-2", "text-embedding-3-small"],
        task: "Hello",
      }),
    ).toThrow("Test");
  });
  it("prefers the newer listed version within a model family", () => {
    expect(
      selectModel({
        ...account,
        models: ["claude-sonnet-4", "claude-sonnet-4-5"],
        task: "Write an article",
      }).model,
    ).toBe("claude-sonnet-4-5");
  });
  it("shows which listed model Auto uses for each kind of work", () => {
    const models = ["claude-fable-5", "claude-haiku-5-5", "claude-opus-5-5", "claude-sonnet-4-6"];
    expect(autoModelFor("writing", "gateway", models)).toBe("claude-sonnet-4-6");
    expect(autoModelFor("reasoning", "gateway", models)).toBe("claude-opus-5-5");
    expect(autoModelFor("general", "gateway", models)).toBe("claude-haiku-5-5");
    expect(autoModelFor("general", "gateway", [])).toBe("");
  });
  it("treats an agent saved without a model as Auto", async () => {
    const { modelLabel } = await import("@/components/somban/data");
    expect(modelLabel("")).toBe("Auto");
    expect(modelLabel("auto")).toBe("Auto");
    expect(modelLabel("claude-opus-5")).toBe("claude-opus-5");
  });
  it("treats opening or posting on a website as browser work and uses a capable model", () => {
    expect(detectModelTask("សូមចូលfacebook page")).toBe("browsing");
    expect(detectModelTask("ចូរweb google")).toBe("browsing");
    expect(detectModelTask("Write a blog post")).toBe("writing");
    expect(selectModel({ ...account, task: "Log in to Facebook" }).model).toBe(
      "anthropic/claude-sonnet-4",
    );
  });
  it("when an agent's account fails it moves on to the person's other AI accounts", () => {
    const accounts = [
      { id: "claude", provider: "claude", status: "ok" },
      { id: "browser", provider: "browserbase", status: "ok" },
      { id: "gemini", provider: "gemini", status: "ok" },
      { id: "gateway", provider: "gateway", status: "ok" },
    ];
    expect(accountOrder("claude", accounts)).toEqual(["claude", "gemini", "gateway"]);
    expect(accountOrder("gemini", accounts)).toEqual(["gemini", "claude", "gateway"]);
    expect(accountOrder("gateway", accounts)).toEqual(["gateway", "claude", "gemini"]);
  });
  it("tries accounts whose last test failed after the working ones, and never a browser service", () => {
    const accounts = [
      { id: "claude", provider: "claude", status: "ok" },
      { id: "gemini", provider: "gemini", status: "error" },
      { id: "steel", provider: "steel", status: "ok" },
      { id: "gateway", provider: "gateway", status: "ok" },
    ];
    expect(accountOrder("claude", accounts)).toEqual(["claude", "gateway", "gemini"]);
    expect(accountOrder(null, accounts)).toEqual(["claude", "gateway", "gemini"]);
    expect(accountOrder("claude", [accounts[2]!])).toEqual([]);
  });
  it("uses Auto on another account unless it lists the agent's fixed model", () => {
    expect(modelOnAccount("claude-opus-5", true, [])).toBe("claude-opus-5");
    expect(modelOnAccount("claude-opus-5", false, ["gemini-2.5-pro"])).toBe("auto");
    expect(modelOnAccount("claude-opus-5", false, ["claude-opus-5"])).toBe("claude-opus-5");
    expect(modelOnAccount("", false, ["gemini-2.5-pro"])).toBe("auto");
  });
});
