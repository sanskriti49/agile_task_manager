-- Migration 0004: per-project issue keys, manual ranking, issue types, a review
-- stage, invite links, a Postgres activity fallback and the integrity
-- constraints the earlier schema left to application code.

-- Projects own their key prefix and issue counter -----------------------------
ALTER TABLE public.projects ADD COLUMN IF NOT EXISTS key VARCHAR(10);
ALTER TABLE public.projects ADD COLUMN IF NOT EXISTS issue_counter INTEGER NOT NULL DEFAULT 0;
ALTER TABLE public.projects ADD COLUMN IF NOT EXISTS webhook_secret VARCHAR(64);

-- Adopt whatever prefix a project's issues already use, so existing keys (and
-- the commits and links that mention them) stay valid.
UPDATE public.projects p
SET key = COALESCE(
	(SELECT LEFT(split_part(t.task_key, '-', 1), 10)
	 FROM public.tasks t
	 WHERE t.project_id = p.id AND t.task_key ~ '^[A-Z][A-Z0-9]*-[0-9]+$'
	 GROUP BY 1 ORDER BY COUNT(*) DESC, 1 LIMIT 1),
	NULLIF(UPPER(LEFT(REGEXP_REPLACE(p.name, '[^A-Za-z]', '', 'g'), 4)), ''),
	'PRJ')
WHERE p.key IS NULL;

UPDATE public.projects p
SET issue_counter = GREATEST(p.issue_counter, 100, COALESCE(
	(SELECT MAX(SUBSTRING(t.task_key FROM '-([0-9]{1,8})$')::INT)
	 FROM public.tasks t WHERE t.project_id = p.id), 0));

ALTER TABLE public.projects ALTER COLUMN key SET NOT NULL;

-- Keys used to come from COUNT(*), so deleting an issue could hand its number
-- out twice. The oldest issue keeps the key; the others get a fresh one.
WITH dupes AS (
	SELECT id, project_id,
		ROW_NUMBER() OVER (PARTITION BY project_id ORDER BY created_at, id) AS n
	FROM (
		SELECT id, project_id, created_at, task_key,
			ROW_NUMBER() OVER (PARTITION BY project_id, task_key ORDER BY created_at, id) AS copy
		FROM public.tasks
	) ranked
	WHERE task_key IS NULL OR copy > 1
), rekeyed AS (
	UPDATE public.tasks t
	SET task_key = p.key || '-' || (p.issue_counter + d.n)
	FROM dupes d JOIN public.projects p ON p.id = d.project_id
	WHERE t.id = d.id
	RETURNING t.project_id
)
UPDATE public.projects p
SET issue_counter = p.issue_counter + r.n
FROM (SELECT project_id, COUNT(*)::INT AS n FROM rekeyed GROUP BY project_id) r
WHERE p.id = r.project_id;

ALTER TABLE public.tasks ALTER COLUMN task_key SET NOT NULL;
CREATE UNIQUE INDEX IF NOT EXISTS uq_tasks_project_key ON public.tasks(project_id, task_key);

-- Issue shape -----------------------------------------------------------------
ALTER TABLE public.tasks ADD COLUMN IF NOT EXISTS type VARCHAR(10) NOT NULL DEFAULT 'task';

-- The git webhook wrote 'in_progress' while the board only knew 'inprogress',
-- so those issues vanished from the board.
UPDATE public.tasks SET status = 'inprogress' WHERE status = 'in_progress';
UPDATE public.tasks SET status = 'inreview' WHERE status IN ('review', 'in_review');
UPDATE public.tasks SET status = 'todo'
	WHERE status IS NULL OR status NOT IN ('backlog', 'todo', 'inprogress', 'inreview', 'done');
UPDATE public.tasks SET priority = LOWER(priority) WHERE priority <> LOWER(priority);
UPDATE public.tasks SET priority = 'medium'
	WHERE priority IS NULL OR priority NOT IN ('urgent', 'high', 'medium', 'low');
UPDATE public.tasks SET story_points = 0 WHERE story_points IS NULL OR story_points < 0;
UPDATE public.tasks SET tags = '{}' WHERE tags IS NULL;

ALTER TABLE public.tasks
	ALTER COLUMN status SET NOT NULL,
	ALTER COLUMN priority SET NOT NULL,
	ALTER COLUMN story_points SET NOT NULL,
	ALTER COLUMN tags SET NOT NULL,
	ADD CONSTRAINT tasks_status_check CHECK (status IN ('backlog', 'todo', 'inprogress', 'inreview', 'done')),
	ADD CONSTRAINT tasks_priority_check CHECK (priority IN ('urgent', 'high', 'medium', 'low')),
	ADD CONSTRAINT tasks_type_check CHECK (type IN ('task', 'story', 'bug'));

-- A due date is a calendar day, not an instant. Storing it as one stops it
-- shifting by a day for anyone outside UTC.
ALTER TABLE public.tasks ALTER COLUMN due_date TYPE DATE USING (due_date AT TIME ZONE 'UTC')::DATE;

-- Dragging within a column now persists: one rank per project, with gaps so a
-- move only rewrites the row that moved.
ALTER TABLE public.tasks ALTER COLUMN position TYPE DOUBLE PRECISION;
UPDATE public.tasks t SET position = r.n * 1024
FROM (
	SELECT id, ROW_NUMBER() OVER (PARTITION BY project_id ORDER BY position, created_at DESC) AS n
	FROM public.tasks
) r
WHERE t.id = r.id;
ALTER TABLE public.tasks ALTER COLUMN position SET NOT NULL;
CREATE INDEX IF NOT EXISTS idx_tasks_project_position ON public.tasks(project_id, position);

UPDATE public.tasks SET completed_at = updated_at WHERE status = 'done' AND completed_at IS NULL;
UPDATE public.tasks SET completed_at = NULL WHERE status <> 'done' AND completed_at IS NOT NULL;
CREATE INDEX IF NOT EXISTS idx_tasks_project_completed ON public.tasks(project_id, completed_at);

-- Sprints ---------------------------------------------------------------------
ALTER TABLE public.sprints ADD COLUMN IF NOT EXISTS started_at TIMESTAMPTZ;
ALTER TABLE public.sprints ADD COLUMN IF NOT EXISTS completed_at TIMESTAMPTZ;
-- Unfinished work leaves the sprint when it closes, so the commitment has to be
-- recorded at that moment for velocity to mean anything later.
ALTER TABLE public.sprints ADD COLUMN IF NOT EXISTS committed_points INTEGER;
ALTER TABLE public.sprints ADD COLUMN IF NOT EXISTS committed_issues INTEGER;

UPDATE public.sprints SET started_at = COALESCE(start_date, created_at)
	WHERE status <> 'planned' AND started_at IS NULL;
UPDATE public.sprints SET completed_at = COALESCE(end_date, updated_at)
	WHERE status = 'completed' AND completed_at IS NULL;

ALTER TABLE public.sprints
	ALTER COLUMN start_date TYPE DATE USING (start_date AT TIME ZONE 'UTC')::DATE,
	ALTER COLUMN end_date TYPE DATE USING (end_date AT TIME ZONE 'UTC')::DATE;

-- Older code checked for a second active sprint before writing, which two
-- simultaneous requests could both pass. Keep the most recent if that happened.
UPDATE public.sprints s SET status = 'planned'
WHERE s.status = 'active' AND EXISTS (
	SELECT 1 FROM public.sprints o
	WHERE o.project_id = s.project_id AND o.status = 'active'
		AND (o.started_at, o.id) > (s.started_at, s.id));
CREATE UNIQUE INDEX IF NOT EXISTS uq_one_active_sprint ON public.sprints(project_id) WHERE status = 'active';

-- Dependencies: store one direction only (task_id blocks depends_on_task_id) ---
INSERT INTO public.task_dependencies (task_id, depends_on_task_id, dependency_type)
	SELECT depends_on_task_id, task_id, 'blocks'
	FROM public.task_dependencies WHERE dependency_type = 'blocked_by'
	ON CONFLICT DO NOTHING;
DELETE FROM public.task_dependencies WHERE dependency_type = 'blocked_by';

-- Comments can be edited --------------------------------------------------------
ALTER TABLE public.comments ADD COLUMN IF NOT EXISTS edited_at TIMESTAMPTZ;

-- A redelivered webhook must not list the same commit twice ---------------------
DELETE FROM public.task_git_commits a USING public.task_git_commits b
	WHERE a.task_id = b.task_id AND a.commit_hash = b.commit_hash AND a.ctid > b.ctid;
CREATE UNIQUE INDEX IF NOT EXISTS uq_task_commit ON public.task_git_commits(task_id, commit_hash);

-- Invite links ------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.project_invites (
	id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
	project_id UUID NOT NULL REFERENCES public.projects(id) ON DELETE CASCADE,
	token VARCHAR(64) NOT NULL UNIQUE,
	role VARCHAR(20) NOT NULL DEFAULT 'member' CHECK (role IN ('admin', 'member', 'viewer')),
	created_by UUID REFERENCES public.users(id) ON DELETE SET NULL,
	expires_at TIMESTAMPTZ NOT NULL,
	created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS idx_project_invites_project ON public.project_invites(project_id);

-- Activity kept in Postgres whenever MongoDB is not connected --------------------
CREATE TABLE IF NOT EXISTS public.activity_log (
	id BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
	project_id UUID NOT NULL REFERENCES public.projects(id) ON DELETE CASCADE,
	task_id UUID,
	user_id UUID,
	user_name VARCHAR(100) NOT NULL,
	action VARCHAR(40) NOT NULL,
	message TEXT NOT NULL DEFAULT '',
	old_value JSONB,
	new_value JSONB,
	created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS idx_activity_project ON public.activity_log(project_id, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_activity_task ON public.activity_log(task_id, created_at DESC);
