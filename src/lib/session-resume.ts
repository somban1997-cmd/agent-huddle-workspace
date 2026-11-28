import type { User } from "@supabase/supabase-js";

export const SESSION_CHECK_TIMEOUT_MS = 12_000;

type UserResult = {
  data: { user: User | null };
  error: {
    name?: string | undefined;
    status?: number | undefined;
    code?: string | undefined;
  } | null;
};

/** A failed network check is not a logout. Never remove or copy stored credentials here. */
export async function verifyReturningUser(
  getUser: () => Promise<UserResult>,
): Promise<User | null> {
  let timer: ReturnType<typeof setTimeout> | undefined;
  try {
    const result = await Promise.race([
      getUser(),
      new Promise<never>((_, reject) => {
        timer = setTimeout(
          () => reject(new Error("SESSION_CHECK_UNAVAILABLE")),
          SESSION_CHECK_TIMEOUT_MS,
        );
      }),
    ]);
    if (result.error) {
      const error = result.error;
      if (
        error.name === "AuthSessionMissingError" ||
        error.status === 401 ||
        error.status === 403 ||
        error.code === "session_not_found" ||
        error.code === "refresh_token_not_found"
      )
        return null;
      throw new Error("SESSION_CHECK_UNAVAILABLE");
    }
    return result.data.user;
  } finally {
    if (timer !== undefined) clearTimeout(timer);
  }
}

/** The broker can return before full-page navigation; only a verified session finishes an inline login. */
export async function completeGoogleLogin(
  start: () => Promise<{ error?: unknown; redirected?: boolean }>,
  verify: () => Promise<User | null>,
): Promise<"redirected" | "authenticated"> {
  const result = await start();
  if (result.error) throw new Error("GOOGLE_SIGN_IN_FAILED");
  if (result.redirected) return "redirected";
  if (!(await verify())) throw new Error("GOOGLE_SESSION_MISSING");
  return "authenticated";
}
