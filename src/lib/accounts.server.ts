import { supabaseAdmin } from "@/integrations/supabase/client.server";

import { decryptSecret, encryptSecret } from "./crypto.server";

export type AccountRow = {
  id: string;
  user_id: string;
  provider: string;
  label: string;
  base_url: string | null;
  extra: Record<string, unknown>;
};

/** Loads an account the user owns together with its decrypted key. */
export async function loadAccount(userId: string, accountId: string) {
  const { data: account } = await supabaseAdmin
    .from("ai_accounts")
    .select("id,user_id,provider,label,base_url,extra")
    .eq("id", accountId)
    .eq("user_id", userId)
    .maybeSingle();
  if (!account) throw new Error("រកមិនឃើញ account នេះទេ។");
  const { data: secret } = await supabaseAdmin
    .from("account_secrets")
    .select("ciphertext,iv")
    .eq("account_id", accountId)
    .eq("user_id", userId)
    .maybeSingle();
  if (!secret) throw new Error("Account នេះមិនមាន key ទេ។ សូមភ្ជាប់ម្តងទៀត។");
  return {
    account: account as unknown as AccountRow,
    key: await decryptSecret(secret.ciphertext, secret.iv),
  };
}

export async function createAccount(
  userId: string,
  input: {
    provider: string;
    label: string;
    apiKey: string;
    baseUrl?: string | undefined;
    extra?: object;
  },
) {
  const key = input.apiKey.trim();
  const { data: account, error } = await supabaseAdmin
    .from("ai_accounts")
    .insert({
      user_id: userId,
      provider: input.provider,
      label: input.label,
      base_url: input.baseUrl || null,
      key_hint: key.length > 8 ? `${key.slice(0, 4)}…${key.slice(-4)}` : "••••",
      extra: (input.extra ?? {}) as never,
    })
    .select("id")
    .single();
  if (error || !account) throw new Error("រក្សាទុក account មិនបានទេ។");
  const enc = await encryptSecret(key);
  const { error: secretError } = await supabaseAdmin
    .from("account_secrets")
    .insert({ account_id: account.id, user_id: userId, ...enc });
  if (secretError) {
    await supabaseAdmin.from("ai_accounts").delete().eq("id", account.id);
    throw new Error("រក្សាទុក key មិនបានទេ។");
  }
  return account.id;
}

export async function setAccountStatus(
  accountId: string,
  status: "ok" | "error",
  detail: string | null,
  extra?: object,
) {
  await supabaseAdmin
    .from("ai_accounts")
    .update({
      status,
      status_detail: detail,
      last_tested_at: new Date().toISOString(),
      ...(extra ? { extra: extra as never } : {}),
    })
    .eq("id", accountId);
}
