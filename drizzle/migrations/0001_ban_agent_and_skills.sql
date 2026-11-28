ALTER TABLE public.agents
  ADD COLUMN kind text NOT NULL DEFAULT 'agent' CHECK (kind IN ('agent', 'ban')),
  ADD COLUMN skills text[] NOT NULL DEFAULT '{}';

CREATE UNIQUE INDEX agents_one_ban_per_user ON public.agents (user_id) WHERE kind = 'ban';