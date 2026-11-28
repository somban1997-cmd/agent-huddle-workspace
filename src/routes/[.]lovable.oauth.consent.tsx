import { createFileRoute, redirect } from "@tanstack/react-router";
import { useState } from "react";

import { Button } from "@/components/ui/button";
import { supabase } from "@/integrations/supabase/client";

export const Route = createFileRoute("/.lovable/oauth/consent")({
  // The session lives in the browser; a server render would redirect signed-in people.
  ssr: false,
  head: () => ({
    meta: [
      { title: "ភ្ជាប់កម្មវិធីទៅ Somban" },
      { name: "description", content: "អនុញ្ញាតឲ្យកម្មវិធីខាងក្រៅប្រើ Somban ជំនួសអ្នក។" },
      { property: "og:title", content: "ភ្ជាប់កម្មវិធីទៅ Somban" },
      { property: "og:description", content: "អនុញ្ញាតឲ្យកម្មវិធីខាងក្រៅប្រើ Somban ជំនួសអ្នក។" },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
      { name: "robots", content: "noindex" },
    ],
  }),
  validateSearch: (s: Record<string, unknown>) => ({
    authorization_id: typeof s["authorization_id"] === "string" ? s["authorization_id"] : "",
  }),
  beforeLoad: async ({ search, location }) => {
    if (!search.authorization_id) throw new Error("សំណើភ្ជាប់នេះមិនត្រឹមត្រូវ ឬផុតកំណត់ហើយ។");
    const { data } = await supabase.auth.getSession();
    if (!data.session)
      throw redirect({ to: "/auth", search: { next: location.pathname + location.searchStr } });
    return { email: data.session.user.email ?? "" };
  },
  loader: async ({ location }) => {
    const authorizationId = new URLSearchParams(location.searchStr).get("authorization_id") ?? "";
    const { data, error } = await supabase.auth.oauth.getAuthorizationDetails(authorizationId);
    if (error) throw error;
    const details = data as {
      redirect_url?: string;
      redirect_to?: string;
      client?: { name?: string };
      redirect_uri?: string;
      scope?: string;
    } | null;
    const immediate = details?.redirect_url ?? details?.redirect_to;
    if (immediate && !details?.client) throw redirect({ href: immediate });
    return {
      client: details?.client?.name ?? "កម្មវិធីខាងក្រៅ",
      redirectUri: details?.redirect_uri ?? "",
      scope: details?.scope ?? "",
    };
  },
  pendingComponent: () => <Shell>កំពុងបើកសំណើភ្ជាប់…</Shell>,
  component: Consent,
  errorComponent: ({ error }) => (
    <Shell>
      <p role="alert">
        មិនអាចបើកសំណើភ្ជាប់នេះបានទេ៖ {error instanceof Error ? error.message : String(error)}
      </p>
      <p className="mt-2">សូមត្រឡប់ទៅកម្មវិធីនោះ រួចចាប់ផ្ដើមភ្ជាប់ម្តងទៀត។</p>
    </Shell>
  ),
});

function Shell({ children }: { children: React.ReactNode }) {
  return (
    <div className="flex min-h-screen items-center justify-center bg-sunken px-4">
      <div className="w-full max-w-sm rounded-lg border bg-panel p-6 text-sm leading-relaxed text-muted-foreground">
        <div className="mb-2 font-mono text-xs text-primary">somban</div>
        {children}
      </div>
    </div>
  );
}

const SCOPE_LABELS: Record<string, string> = {
  openid: "ស្គាល់ថាអ្នកជានរណា",
  email: "មើលអាសយដ្ឋាន email របស់អ្នក",
  profile: "មើលឈ្មោះ និងរូប profile របស់អ្នក",
};

function Consent() {
  const { client, redirectUri, scope } = Route.useLoaderData();
  const { email } = Route.useRouteContext();
  const { authorization_id } = Route.useSearch();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function decide(approve: boolean) {
    setBusy(true);
    setError(null);
    const { data, error } = approve
      ? await supabase.auth.oauth.approveAuthorization(authorization_id)
      : await supabase.auth.oauth.denyAuthorization(authorization_id);
    const result = data as { redirect_url?: string; redirect_to?: string } | null;
    const target = result?.redirect_url ?? result?.redirect_to;
    if (error || !target) {
      setBusy(false);
      setError(
        approve ? "អនុញ្ញាតមិនបានទេ។ សូមព្យាយាមម្តងទៀត។" : "បោះបង់មិនបានទេ។ សូមព្យាយាមម្តងទៀត។",
      );
      return;
    }
    window.location.href = target;
  }

  const scopes = scope.split(/\s+/).filter(Boolean);
  let host = "";
  try {
    host = redirectUri ? new URL(redirectUri).host : "";
  } catch {
    host = redirectUri;
  }

  return (
    <Shell>
      <h1 className="text-xl font-semibold text-foreground">ភ្ជាប់ {client} ទៅ Somban</h1>
      <p className="mt-2">
        {client} នឹងអាចប្រើ Somban ជំនួសអ្នក៖ មើល Agent របស់អ្នក និងបង្កើត task។
      </p>
      <dl className="mt-4 space-y-2 rounded-md border bg-sunken p-3 text-[13px]">
        <div>
          <dt className="label-caps">Account</dt>
          <dd className="break-all text-foreground">{email}</dd>
        </div>
        {host && (
          <div>
            <dt className="label-caps">កម្មវិធី</dt>
            <dd className="break-all text-foreground">{host}</dd>
          </div>
        )}
        {scopes.length > 0 && (
          <div>
            <dt className="label-caps">សិទ្ធិដែលស្នើ</dt>
            {scopes.map((s) => (
              <dd key={s} className="text-foreground">
                {SCOPE_LABELS[s] ?? `សិទ្ធិបន្ថែម៖ ${s}`}
              </dd>
            ))}
          </div>
        )}
      </dl>
      <p className="mt-3 text-xs">វាមើលបានតែទិន្នន័យក្នុង account របស់អ្នកប៉ុណ្ណោះ។</p>
      {error && (
        <p role="alert" className="mt-3 text-destructive">
          {error}
        </p>
      )}
      <div className="mt-5 flex gap-2">
        <Button disabled={busy} onClick={() => decide(true)}>
          អនុញ្ញាត
        </Button>
        <Button variant="outline" disabled={busy} onClick={() => decide(false)}>
          បោះបង់ការភ្ជាប់
        </Button>
      </div>
    </Shell>
  );
}
