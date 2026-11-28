import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { useState } from "react";
import { toast } from "sonner";

import { lovable } from "@/integrations/lovable/index";
import { supabase } from "@/integrations/supabase/client";
import { Button } from "@/components/ui/button";
import { SessionResume } from "@/components/somban/SessionResume";
import { oauthReturnPath } from "@/lib/oauth-return-path";
import { completeGoogleLogin, verifyReturningUser } from "@/lib/session-resume";

export const Route = createFileRoute("/auth")({
  head: () => ({
    meta: [
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
      { title: "ចូល Somban" },
      { name: "description", content: "ចូល Somban ដោយ account Google របស់អ្នក។" },
      { property: "og:title", content: "ចូល Somban" },
      { property: "og:description", content: "ចូល Somban ដោយ account Google របស់អ្នក។" },
    ],
  }),
  // `next` brings a person back to a pending "connect an app" request after signing in.
  validateSearch: (s: Record<string, unknown>): { next?: string } => {
    const next = oauthReturnPath(s["next"]);
    return next === "/" ? {} : { next };
  },
  component: AuthPage,
});

export function GoogleButton({ next }: { next?: string }) {
  const navigate = useNavigate();
  const [busy, setBusy] = useState(false);

  async function signIn() {
    setBusy(true);
    try {
      const result = await completeGoogleLogin(
        () =>
          lovable.auth.signInWithOAuth("google", {
            redirect_uri: next
              ? new URL(next, window.location.origin).href
              : window.location.origin,
          }),
        () => verifyReturningUser(() => supabase.auth.getUser()),
      );
      if (result === "authenticated")
        await (next
          ? navigate({ href: next, replace: true })
          : navigate({ to: "/app", replace: true }));
    } catch {
      toast.error("ចូលដោយ Google មិនបានទេ។ សូមព្យាយាមម្តងទៀត។");
    } finally {
      setBusy(false);
    }
  }

  // Colors and logo follow Google's sign-in branding rules (dark theme), not the app palette.
  return (
    <Button
      type="button"
      onClick={signIn}
      disabled={busy}
      className="inline-flex h-10 items-center rounded-md border pr-3 pl-3 text-sm font-medium disabled:opacity-60"
      style={{ backgroundColor: "#131314", borderColor: "#8E918F", color: "#E3E3E3" }}
    >
      <svg aria-hidden="true" width="18" height="18" viewBox="0 0 24 24" className="mr-2.5">
        <path
          fill="#4285F4"
          d="M23.49 12.27c0-.79-.07-1.54-.19-2.27H12v4.51h6.47c-.29 1.48-1.14 2.73-2.4 3.58v3h3.86c2.26-2.09 3.56-5.17 3.56-8.82z"
        />
        <path
          fill="#34A853"
          d="M12 24c3.24 0 5.95-1.08 7.93-2.91l-3.86-3c-1.08.72-2.45 1.16-4.07 1.16-3.13 0-5.78-2.11-6.73-4.96H1.29v3.09C3.26 21.3 7.31 24 12 24z"
        />
        <path
          fill="#FBBC05"
          d="M5.27 14.29c-.25-.72-.38-1.49-.38-2.29s.14-1.57.38-2.29V6.62H1.29C.47 8.24 0 10.06 0 12s.47 3.76 1.29 5.38l3.98-3.09z"
        />
        <path
          fill="#EA4335"
          d="M12 4.75c1.77 0 3.35.61 4.6 1.8l3.42-3.42C17.95 1.19 15.24 0 12 0 7.31 0 3.26 2.7 1.29 6.62l3.98 3.09c.95-2.85 3.6-4.96 6.73-4.96z"
        />
      </svg>
      {busy ? "កំពុងចូល…" : "បន្តជាមួយ Google"}
    </Button>
  );
}

function AuthPage() {
  const { next } = Route.useSearch();
  return (
    <div className="flex min-h-screen items-center justify-center bg-sunken px-4">
      <div className="w-full max-w-sm rounded-lg border bg-panel p-6">
        <div className="font-mono text-xs text-primary">somban</div>
        <h1 className="mt-2 text-xl font-semibold">ចូល Somban</h1>
        <p className="mt-1.5 mb-5 text-sm text-muted-foreground">
          Chat, task និងការប្រជុំរបស់អ្នក រក្សាទុកក្នុង account របស់អ្នក។
        </p>
        <SessionResume {...(next ? { next } : {})}>
          <GoogleButton {...(next ? { next } : {})} />
        </SessionResume>
      </div>
    </div>
  );
}
