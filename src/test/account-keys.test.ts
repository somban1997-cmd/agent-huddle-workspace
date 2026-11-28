import { expect, it } from "vitest";

import { cleanKey, explainFailure, keyProblem } from "@/lib/account-keys";

it("tidies a pasted key", () => {
  expect(cleanKey(' "sk-ant-api03-\nabc\u200Bdef" ')).toBe("sk-ant-api03-abcdef");
});

it("accepts keys that may work", () => {
  expect(keyProblem("claude", "sk-ant-api03-example")).toBeNull();
  expect(keyProblem("gemini", "AIzaExampleExample")).toBeNull();
  // Newer Google keys look different; only a certain mismatch is refused.
  expect(keyProblem("gemini", "AQ.ExampleExample")).toBeNull();
  expect(keyProblem("openai", "sk-example-example")).toBeNull();
  expect(keyProblem("gateway", "sk-ant-api03-example")).toBeNull();
  expect(keyProblem("browserbase", "bb_live_example")).toBeNull();
});

it("refuses what certainly cannot work, and says why", () => {
  expect(keyProblem("claude", "short")).toContain("API key");
  expect(keyProblem("claude", "me@example.com")).toContain("email");
  expect(keyProblem("claude", "sk-ant-oat01-example")).toContain("Pro/Max");
  expect(keyProblem("claude", "AIzaExampleExample")).toContain("Gemini");
  expect(keyProblem("gemini", "sk-ant-api03-example")).toContain("Claude");
  expect(keyProblem("gemini", "GOCSPX-example")).toContain("Secrets");
  expect(keyProblem("gemini", "1234-abc.apps.googleusercontent.com")).toContain("Client ID");
  expect(keyProblem("gemini", "លេខសម្ងាត់របស់ខ្ញុំ")).toContain("តួអក្សរ");
});

it("explains provider refusals", () => {
  expect(explainFailure("claude", "401: invalid x-api-key")).toContain("Claude មិនទទួល key");
  expect(
    explainFailure("gemini", "400: API key not valid. Please pass a valid API key."),
  ).toContain("Gemini មិនទទួល key");
  expect(explainFailure("claude", "400: Your credit balance is too low")).toContain("credit");
  expect(explainFailure("gemini", "429: quota")).toContain("ដែនកំណត់");
  expect(explainFailure("claude", "529: Overloaded")).toContain("បណ្តោះអាសន្ន");
  expect(explainFailure("claude", "Key storage is not configured.")).toContain(
    "KEY_ENCRYPTION_SECRET",
  );
  expect(explainFailure("claude", "Unauthorized: Invalid token")).toContain("Somban");
  expect(explainFailure("claude", "something else")).toBeNull();
});
