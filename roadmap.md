# Somban roadmap

- [x] GitHub commit monitor for the confirmed main branch: real connector-backed commits and refresh verified on desktop/mobile as a test user; 5 tests passed. Published-revision comparison becomes available after this revision endpoint is first published (currently correctly reports unknown).

- [x] Repair cloud preview: select the newest website instead of startup blank tabs, retain the viewer connection across polling, and add explicit reconnect. Existing Browserbase session/viewer checked; desktop/mobile panel checked with test-user account data and a captured authenticated response, not the owner's signed-in flow. No new paid session started.

- [x] Restore remembered sign-in on public entry pages, recover temporary auth failures, and test browser reopen and sign-out (verified as a test user; real Google consent flow not tested)

- [x] Workspace shell like Rex Desk: activity bar, sidebar, chats, split view, tasks, theme
- [x] Sign in with Google only; chats and tasks saved per account
- [x] Settings → AI Accounts: Claude, Gemini, OpenAI, Gateway with Test and Disconnect, encrypted keys, first-run guide
- [x] Agents pick their own account and model; group chat with hand-offs
- [x] Meeting room: roles, topic, timer, live talk, report, three permission levels, spending limit
- [x] Cloud browser beside chat: Browserbase and Steel, agent-labelled tabs, take control, saved logins
- [x] Emergency stop and activity history
- [x] Gemini connects with an API key for now (user chose this; Google sign-in for Gemini deferred by the user)
- [ ] Gemini: Sign in with Google — waiting for the user's Google Client ID and secret, then try it
- [x] Chat work area, agent selection and mobile navigation
- [x] Auto model selection per task within the agent's account, retaining manual selection
- [x] Capability checks for unsupported video generation, chosen-model visibility, and tests
- [ ] Actual video-file generation — waiting for the user's choice of video service and an account with access

Not yet tried with real keys: Auto/live AI replies, a full meeting with report, and the Browserbase/Steel browser. Auto/manual settings were saved and read back through the UI as a test user; 19 tests passed.
- [x] Agents act for real: open sites by name, no fake "done", slow-gateway handling (one real gateway call verified the agent now opens Facebook)
- [x] Database check: queries under 1 ms on average, 11.5 MB, no bottleneck; browser panel now refreshes right after agent turns
- [ ] Skill "somban-agent-diagnosis" drafted — waiting for Suraj to confirm saving it
- [x] Browser on phones: typing box for the page being controlled, zoom in/out, and an agent command box under the browser (checked with a test user; typing into a real cloud page not tried)
- [x] Agents switch by themselves to another connected AI account when their own fails, with a notice in the chat (tested with stand-in accounts, not real provider outages)
- [x] Ban Agent: built-in agent that creates a team of focused agents with skills on request, plus a skills field on every agent
- [x] Auto choice in the agent AI account list (agent uses whichever account works)
- [x] MCP server for outside assistants (Antigravity): list_agents and create_task behind sign-in, approval page, plus list_tasks/add_task for browser agents on the task screen (endpoint refuses unsigned calls; a full connect from Antigravity not tried — needs publishing)
