# Somban roadmap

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
- [ ] Agents act for real: open sites by name, no fake "done", slow-gateway handling
- [ ] Database check: measure usage/load and fix measured bottlenecks
- [ ] Create a skill (Suraj chose "both"; topic: diagnosing Somban agent replies)
