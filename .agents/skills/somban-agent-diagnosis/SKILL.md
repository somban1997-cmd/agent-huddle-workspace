---
name: somban-agent-diagnosis
description: Use when Somban agents misbehave — "agent ដើរមិនស្រួល", agent not replying, replying slowly, "មិនអាចភ្ជាប់ទៅសេវា AI", claiming it opened/logged in/posted when nothing happened, wrong Auto model, or browser tabs not opening. Diagnoses from stored messages, activity log, server logs and a direct gateway timing test.
---

# Somban agent diagnosis

Agent problems in Somban are usually one of three things: the user's AI provider is slow or failing, the agent invented an action instead of writing an `action` block, or the browser step failed. Find which before changing code.

## Workflow

1. Read what really happened, newest first:
   - `messages` (role, content, created_at) — `⚠️` lines are errors, `🌐` lines are real browser results, `· Auto → ` lines show the chosen model and task.
   - `activity_log` — `model_selected`, `message` (with `cost_usd`), `browser_*`, `emergency_stop`.
   - `agents` joined to `ai_accounts` (provider, base_url, `extra->'models'`) — confirms each agent's account and catalog.
2. Read server logs (`stack_modern--server-function-logs`, deployment `all`). A `⚠️` message about two minutes after its request means the provider call timed out; "client has disconnected" means the person left or stopped.
3. Time the provider directly from the sandbox before blaming code: decrypt the account key in a throwaway `/tmp` script (AES-GCM, key = SHA-256 of `KEY_ENCRYPTION_SECRET`, ciphertext/iv from `account_secrets`), never print it, and send one tiny prompt. Some gateways rename models (a "claude-*" ID may answer with xAI-style `cost_in_usd_ticks` and hidden reasoning) and take 30–90 s per reply; that is the provider, not Somban. A real call spends the user's money, so keep it to one or two short prompts.
4. If the agent claimed an action with no `🌐` line, check the reply contained a fenced `action` block (`parseActions`) and that Auto picked a capable model for the task (`detectModelTask` → `browsing` uses Sonnet-class models).
5. Fix the category, not the instance: the same rule usually also applies to meeting turns, the meeting report, approved actions (`resolveApproval`) and the person's own tab opening (`browserTab`).

## Conventions

- Model calls live only in `src/lib/providers.server.ts`; Auto rules only in `src/lib/model-selection.ts`; permission and URL rules only in `src/lib/rules.ts`. Each has tests in `src/test/`.
- Never route through Lovable AI and never add Playwright/Puppeteer server-side (see `AGENTS.md`).
- Tell the user in Khmer, in plain words: what was slow or broken, whether it was their provider or the app, and what to try.

## Validation

- `bunx vitest run` passes, and a new rule has its own test.
- One real call reproduces the fixed behaviour (for example, the reply now contains a `browser_open` block).
