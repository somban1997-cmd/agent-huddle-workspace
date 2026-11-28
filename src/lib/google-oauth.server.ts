// "Sign in with Google" for Gemini, using the app owner's own Google OAuth client.
const SCOPES = [
  "openid",
  "email",
  "https://www.googleapis.com/auth/cloud-platform",
  "https://www.googleapis.com/auth/generative-language.retriever",
].join(" ");
const STATE_TTL_MS = 10 * 60_000;
export const CALLBACK_PATH = "/api/public/google/callback";

const b64url = (s: string) => btoa(s).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
const unb64url = (s: string) => atob(s.replace(/-/g, "+").replace(/_/g, "/"));

async function sign(payload: string): Promise<string> {
  const secret = process.env["KEY_ENCRYPTION_SECRET"];
  if (!secret) throw new Error("Key storage is not configured.");
  const key = await crypto.subtle.importKey(
    "raw",
    new TextEncoder().encode(secret),
    { name: "HMAC", hash: "SHA-256" },
    false,
    ["sign"],
  );
  const mac = await crypto.subtle.sign("HMAC", key, new TextEncoder().encode(payload));
  return b64url(String.fromCharCode(...new Uint8Array(mac)));
}

function client() {
  const id = process.env["GOOGLE_OAUTH_CLIENT_ID"];
  const secret = process.env["GOOGLE_OAUTH_CLIENT_SECRET"];
  return id && secret ? { id, secret } : null;
}

export async function googleAuthUrl(userId: string, origin: string) {
  const c = client();
  if (!c) return { ok: false as const, error: "not_configured" };
  const o = new URL(origin);
  if (o.protocol !== "https:" && o.hostname !== "localhost") {
    return { ok: false as const, error: "bad_origin" };
  }
  const payload = b64url(JSON.stringify({ u: userId, o: o.origin, t: Date.now() }));
  const state = `${payload}.${await sign(payload)}`;
  const url = new URL("https://accounts.google.com/o/oauth2/v2/auth");
  url.search = new URLSearchParams({
    client_id: c.id,
    redirect_uri: o.origin + CALLBACK_PATH,
    response_type: "code",
    scope: SCOPES,
    access_type: "offline",
    prompt: "consent",
    state,
  }).toString();
  return { ok: true as const, url: url.toString() };
}

/** Verifies the signed state, trades the code for a refresh token and stores it as a Gemini account. */
export async function completeGoogleSignIn(code: string, state: string) {
  const c = client();
  if (!c) throw new Error("Google sign-in មិនទាន់បានកំណត់ទេ។");
  const [payload, mac] = state.split(".");
  if (!payload || !mac || (await sign(payload)) !== mac) throw new Error("សំណើមិនត្រឹមត្រូវ។");
  const s = JSON.parse(unb64url(payload)) as { u: string; o: string; t: number };
  if (Date.now() - s.t > STATE_TTL_MS)
    throw new Error("ហួសពេល។ សូមចុច Sign in with Google ម្តងទៀត។");

  const res = await fetch("https://oauth2.googleapis.com/token", {
    method: "POST",
    headers: { "content-type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({
      code,
      client_id: c.id,
      client_secret: c.secret,
      redirect_uri: s.o + CALLBACK_PATH,
      grant_type: "authorization_code",
    }),
  });
  const token = (await res.json()) as {
    refresh_token?: string;
    id_token?: string;
    error_description?: string;
  };
  if (!res.ok || !token.refresh_token) {
    throw new Error(token.error_description ?? "Google មិនបានផ្តល់សិទ្ធិទេ។");
  }
  let email = "Google";
  try {
    const claims = JSON.parse(unb64url(token.id_token!.split(".")[1]!)) as { email?: string };
    email = claims.email ?? email;
  } catch {
    // The email is only a label; the connection works without it.
  }

  const { createAccount, testAccountNow } = await import("./accounts.server");
  const accountId = await createAccount(s.u, {
    provider: "gemini",
    label: email,
    apiKey: token.refresh_token,
    extra: { auth: "oauth", email },
    hint: "Google sign-in",
  });
  return testAccountNow(s.u, accountId);
}
