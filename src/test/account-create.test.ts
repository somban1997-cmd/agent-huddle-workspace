import { beforeEach, expect, it, vi } from "vitest";

const insert = vi.fn();
vi.mock("@/integrations/supabase/client.server", () => ({
  supabaseAdmin: {
    from: (table: string) => ({
      insert: (row: unknown) => {
        insert(table, row);
        return { select: () => ({ single: async () => ({ data: { id: "acc" }, error: null }) }) };
      },
    }),
  },
}));
const encryptSecret = vi.fn();
vi.mock("@/lib/crypto.server", () => ({ encryptSecret, decryptSecret: vi.fn() }));

beforeEach(() => vi.clearAllMocks());

it("leaves no account behind when the key cannot be encrypted", async () => {
  encryptSecret.mockRejectedValueOnce(new Error("Key storage is not configured."));
  const { createAccount } = await import("@/lib/accounts.server");
  await expect(
    createAccount("u", { provider: "claude", label: "", apiKey: "sk-ant-api03-example" }),
  ).rejects.toThrow("Key storage");
  expect(insert).not.toHaveBeenCalled();
});

it("stores the tidied key", async () => {
  encryptSecret.mockResolvedValueOnce({ ciphertext: "c", iv: "i" });
  const { createAccount } = await import("@/lib/accounts.server");
  await createAccount("u", { provider: "claude", label: "", apiKey: " sk-ant-api03-\nexample " });
  expect(encryptSecret).toHaveBeenCalledWith("sk-ant-api03-example");
  expect(insert.mock.calls.map((c) => c[0])).toEqual(["ai_accounts", "account_secrets"]);
});
