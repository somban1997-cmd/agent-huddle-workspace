import { createFileRoute } from "@tanstack/react-router";

const page = (title: string, text: string) =>
  new Response(
    `<!doctype html><html lang="km"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Somban</title>
<body style="margin:0;min-height:100vh;display:flex;align-items:center;justify-content:center;background:#16181d;color:#e6e8eb;font:15px system-ui,'Noto Sans Khmer',sans-serif">
<div style="max-width:380px;padding:24px;text-align:center"><h1 style="font-size:18px;margin:0 0 8px"></h1><p style="margin:0;color:#9aa3b1;line-height:1.6"></p></div>
<script>document.querySelector("h1").textContent=${JSON.stringify(title)};document.querySelector("p").textContent=${JSON.stringify(text)};</script></body></html>`,
    { headers: { "content-type": "text/html; charset=utf-8", "cache-control": "no-store" } },
  );

// Google sends the person back here after "Sign in with Google" for Gemini. The signed state
// names the Somban user, so no session is needed and nothing private is returned.
export const Route = createFileRoute("/api/public/google/callback")({
  server: {
    handlers: {
      GET: async ({ request }) => {
        const q = new URL(request.url).searchParams;
        const code = q.get("code");
        const state = q.get("state");
        if (!code || !state || code.length > 2000 || state.length > 2000) {
          return page(
            "មិនបានភ្ជាប់ Gemini ទេ",
            "អ្នកបានបោះបង់ ឬ Google មិនអនុញ្ញាត។ បិទ tab នេះ រួចព្យាយាមម្តងទៀត។",
          );
        }
        try {
          const { completeGoogleSignIn } = await import("@/lib/google-oauth.server");
          const r = await completeGoogleSignIn(code, state);
          return r.ok
            ? page("Gemini បានភ្ជាប់ហើយ", "បិទ tab នេះ រួចត្រឡប់ទៅ Somban វិញ។")
            : page("បានចូល Google តែ Gemini មិនទាន់ឆ្លើយ", r.error);
        } catch (e) {
          return page(
            "មិនបានភ្ជាប់ Gemini ទេ",
            e instanceof Error ? e.message : "សូមព្យាយាមម្តងទៀត។",
          );
        }
      },
    },
  },
});
