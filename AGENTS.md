<!-- LOVABLE:BEGIN -->
> [!IMPORTANT]
> This project is connected to [Lovable](https://lovable.dev). Avoid rewriting
> published git history — force pushing, or rebasing/amending/squashing commits
> that are already pushed — as it rewrites history on Lovable's side and the
> user will likely lose their project history.
>
> Commits you push to the connected branch sync back to Lovable and show up in
> the editor, so keep the branch in a working state.

## What Lovable manages

Rules outside this block are the project's own. Change the pieces below in
Lovable, not by hand. With the [Lovable MCP](https://mcp.lovable.dev)
connected, `send_message` asks Lovable to do it; otherwise ask the user to
use the editor.

- **Database.** Do not add or edit `supabase/migrations/` or `drizzle/`.
  Ask Lovable to change the schema.
- **Generated files.** Do not edit a file whose header says it is automatically
  generated.
- **AI gateway.** Keep model calls on Lovable's gateway, and keep
  `LOVABLE_API_KEY` out of browser code.
- **Connectors.** Lovable provides native connectors. `list_connectors` shows
  which are enabled; `add_connector` only returns the dashboard link. When a
  connector is enabled, calls go through the connector gateway and need
  `LOVABLE_API_KEY`. When Lovable does not provide one, users can bring their
  own key and store it in Secrets.
- **Secrets.** Lovable manages them. Do not put secret values in the repo.
<!-- LOVABLE:END -->

## Somban architecture

- Provider keys (AI and cloud browser) are stored only in `account_secrets`, encrypted with AES-GCM, and read only by server code through `loadAccount`. Why: the browser must never be able to read a key back.
- Model calls go straight to the user's own provider accounts via `src/lib/providers.server.ts`; do not route them through Lovable AI. Why: the user rejected Lovable AI for this app.
- Agents request actions as fenced `action` JSON blocks parsed by `parseActions`, not provider tool-calling APIs. Why: one mechanism works for every provider.
- Whether an action runs, waits for approval or is ignored is decided only by `decideAction` in `src/lib/rules.ts`, and meeting stops only by `meetingStopReason`. Why: permission and limit rules stay in one tested place.
- Meetings and chat chains are driven from the browser (`components/somban/runner.ts`), one short server call per agent turn. Why: the server runtime cannot hold a request open for a whole meeting.
- Cloud browser control goes through `src/lib/browser.server.ts` (provider REST API plus raw CDP over WebSocket); do not add Playwright or Puppeteer. Why: they cannot run in the server runtime.
- Keep a mounted cloud preview's signed URL stable across polling; change it only on tab selection or explicit reload, and default to the newest nonblank tab. Why: rotating viewer URLs reconnect the iframe and startup tabs hide working pages.
- Gemini's Google sign-in uses the app owner's own Google OAuth client (`GOOGLE_OAUTH_CLIENT_ID`/`_SECRET`) with a signed state and the public callback route; the refresh token is stored like any other key. Why: the managed Google login only returns identity, not Gemini access.
- Store automatic agent selection as `model: "auto"`; resolve through the tested pure `model-selection.ts` rules against the catalog of the account being used, and log the chosen model. Why: task-based routing must not invent IDs or send media-generation models to text endpoints.
- A reply is requested only through `askModel` in `engine.server.ts`, which tries the agent's own account first and then the person's other AI accounts in `accountOrder`, and posts a notice when it switches. Why: the user wants agents to keep working when one provider fails, and to see when that happened.
- Keep the generated persistent auth client and protected gate; public sign-in surfaces share a bounded verified-user check and retry temporary failures without clearing sessions. Defer root auth-event invalidation outside the auth callback. Why: stored tokens are not verified identity, transient failures are not logout, and nested auth calls must not contend with notification locks.
- OpenAI-compatible chat calls are streamed with an idle timeout, and only dropped connections are retried (once). Why: some gateways think silently for over a minute, and retrying a timeout doubles the wait.
- Text the person types into a cloud page goes through `browserInput` and is never stored or logged. Why: it is often a password.
- The built-in team builder is the one `agents` row with `kind = 'ban'` (unique per user, created by the workspace when missing); only it may run `create_team`, which `decideAction` enforces and `planTeam` bounds. Why: agent creation by agents must stay limited to one trusted role and a fixed size.
- An agent's `skills` are short phrases injected into its system prompt, not executable code. Why: every provider handles them the same way and nothing new can run on the server.
- The app's MCP server lives in `src/lib/mcp/` (one tool per file, registered in `index.ts`); `/mcp` and its metadata route are generated by the Vite plugin and never hand-edited. Tools use `supabaseForUser` with the caller's verified OAuth token, never the admin client. Why: outside assistants must see only the signed-in person's rows.
- Sign-in surfaces accept a `next` path only through `oauthReturnPath` and pass it to every sign-in method. Why: a person approving an outside app must return to that request, and never be redirected off-site.
- GitHub monitoring reads only the configured repository through an authenticated connector-backed server function; compare against the public build-revision endpoint stamped by Vite at build time, never a manual acknowledgement. Why: Git sync settings are not available to app code and publication must not be inferred from commit dates.
