-- Migration 0005: transactional outbox and indexed text search.

-- A change and the record of its side effects (history, notifications) commit
-- together. A worker delivers them afterwards, so a crash or a MongoDB outage
-- delays them instead of losing them.
CREATE TABLE IF NOT EXISTS public.outbox (
	id BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
	event_id UUID NOT NULL DEFAULT gen_random_uuid(),
	kind VARCHAR(20) NOT NULL,
	payload JSONB NOT NULL,
	attempts INTEGER NOT NULL DEFAULT 0,
	last_error TEXT,
	available_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
	created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS idx_outbox_available ON public.outbox(available_at, id);

-- Search matches anywhere in the text, which an ordinary index cannot serve.
-- Some hosts do not allow extensions; search still works there, only slower.
DO $$
BEGIN
	CREATE EXTENSION IF NOT EXISTS pg_trgm;
	CREATE INDEX IF NOT EXISTS idx_tasks_title_trgm ON public.tasks USING gin (title gin_trgm_ops);
	CREATE INDEX IF NOT EXISTS idx_tasks_description_trgm ON public.tasks USING gin (description gin_trgm_ops);
	CREATE INDEX IF NOT EXISTS idx_comments_body_trgm ON public.comments USING gin (body gin_trgm_ops);
EXCEPTION WHEN OTHERS THEN
	RAISE NOTICE 'pg_trgm unavailable, search will scan: %', SQLERRM;
END $$;
