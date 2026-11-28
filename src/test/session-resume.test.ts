import type { User } from "@supabase/supabase-js";
import { afterEach, describe, expect, it, vi } from "vitest";

import {
  completeGoogleLogin,
  SESSION_CHECK_TIMEOUT_MS,
  verifyReturningUser,
} from "@/lib/session-resume";

const user = { id: "returning-user" } as User;
afterEach(() => vi.useRealTimers());

describe("remembered sign-in", () => {
  it("restores a returning account only after verifying it", async () => {
    const getUser = vi.fn().mockResolvedValue({ data: { user }, error: null });
    expect(await verifyReturningUser(getUser)).toBe(user);
    expect(getUser).toHaveBeenCalledOnce();
  });
  it("treats temporary network failure as retryable, not signed out", async () => {
    await expect(
      verifyReturningUser(async () => ({ data: { user: null }, error: { status: 503 } })),
    ).rejects.toThrow("SESSION_CHECK_UNAVAILABLE");
  });
  it("returns to sign-in when the session is actually missing or revoked", async () => {
    for (const error of [
      { name: "AuthSessionMissingError" },
      { status: 401 },
      { code: "session_not_found" },
    ]) {
      expect(await verifyReturningUser(async () => ({ data: { user: null }, error }))).toBeNull();
    }
  });
  it("does not wait forever when the auth service stops responding", async () => {
    vi.useFakeTimers();
    const result = verifyReturningUser(() => new Promise(() => {}));
    const assertion = expect(result).rejects.toThrow("SESSION_CHECK_UNAVAILABLE");
    await vi.advanceTimersByTimeAsync(SESSION_CHECK_TIMEOUT_MS);
    await assertion;
    expect(vi.getTimerCount()).toBe(0);
  });
  it("finishes inline Google sign-in only with a verified user", async () => {
    expect(
      await completeGoogleLogin(
        async () => ({}),
        async () => user,
      ),
    ).toBe("authenticated");
    await expect(
      completeGoogleLogin(
        async () => ({}),
        async () => null,
      ),
    ).rejects.toThrow("GOOGLE_SESSION_MISSING");
  });
  it("does not try to verify a full-page Google redirect before it returns", async () => {
    const verify = vi.fn();
    expect(await completeGoogleLogin(async () => ({ redirected: true }), verify)).toBe(
      "redirected",
    );
    expect(verify).not.toHaveBeenCalled();
  });
  it("surfaces thrown and returned Google errors instead of treating them as successful login", async () => {
    await expect(
      completeGoogleLogin(
        async () => {
          throw new Error("network");
        },
        async () => user,
      ),
    ).rejects.toThrow("network");
    await expect(
      completeGoogleLogin(
        async () => ({ error: new Error("blocked") }),
        async () => user,
      ),
    ).rejects.toThrow("GOOGLE_SIGN_IN_FAILED");
  });
});
