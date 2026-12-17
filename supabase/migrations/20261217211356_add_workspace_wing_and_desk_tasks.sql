-- ============================================================================
-- Expansion Migration: Private Office Rooms (room_slot) & Desk-Based Tasks
-- ============================================================================

-- 1. Extend public.profiles with room_slot & room_access_enabled
ALTER TABLE public.profiles
  ADD COLUMN IF NOT EXISTS room_slot TEXT
  CHECK (room_slot IN ('admin_room', 'member_room_1', 'member_room_2'));

ALTER TABLE public.profiles
  ADD COLUMN IF NOT EXISTS room_access_enabled BOOLEAN NOT NULL DEFAULT true;

CREATE UNIQUE INDEX IF NOT EXISTS idx_profiles_unique_room_slot
  ON public.profiles(room_slot)
  WHERE room_slot IS NOT NULL;

-- 2. Task Enums (idempotent)
DO $$
BEGIN
  CREATE TYPE public.task_priority AS ENUM ('low', 'medium', 'high');
EXCEPTION
  WHEN duplicate_object THEN NULL;
END $$;

DO $$
BEGIN
  CREATE TYPE public.task_status AS ENUM ('todo', 'in_progress', 'review', 'done');
EXCEPTION
  WHEN duplicate_object THEN NULL;
END $$;

-- 3. Table: public.desk_tasks
CREATE TABLE IF NOT EXISTS public.desk_tasks (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  assignee_id UUID NOT NULL REFERENCES public.profiles(id) ON DELETE RESTRICT,
  assigned_by UUID NOT NULL REFERENCES public.profiles(id) ON DELETE RESTRICT,
  room_slot TEXT NOT NULL CHECK (room_slot IN ('member_room_1', 'member_room_2')),
  title TEXT NOT NULL,
  description TEXT NOT NULL DEFAULT '',
  priority public.task_priority NOT NULL DEFAULT 'medium',
  status public.task_status NOT NULL DEFAULT 'todo',
  due_date TIMESTAMPTZ,
  member_note TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_desk_tasks_assignee_id ON public.desk_tasks(assignee_id);
CREATE INDEX IF NOT EXISTS idx_desk_tasks_assigned_by ON public.desk_tasks(assigned_by);
CREATE INDEX IF NOT EXISTS idx_desk_tasks_room_status ON public.desk_tasks(room_slot, status);

DROP TRIGGER IF EXISTS trg_desk_tasks_updated_at ON public.desk_tasks;
CREATE TRIGGER trg_desk_tasks_updated_at
  BEFORE UPDATE ON public.desk_tasks
  FOR EACH ROW EXECUTE FUNCTION public.touch_updated_at();

-- 4. Column-level guard so members can only update status and member_note
CREATE OR REPLACE FUNCTION public.enforce_member_task_update()
RETURNS TRIGGER
LANGUAGE plpgsql
SET search_path = public, pg_temp
AS $$
BEGIN
  IF (select auth.uid()) IS NOT NULL AND NOT private.is_active_admin() THEN
    IF NEW.assignee_id IS DISTINCT FROM OLD.assignee_id
       OR NEW.assigned_by IS DISTINCT FROM OLD.assigned_by
       OR NEW.room_slot IS DISTINCT FROM OLD.room_slot
       OR NEW.title IS DISTINCT FROM OLD.title
       OR NEW.description IS DISTINCT FROM OLD.description
       OR NEW.priority IS DISTINCT FROM OLD.priority
       OR NEW.due_date IS DISTINCT FROM OLD.due_date
       OR NEW.created_at IS DISTINCT FROM OLD.created_at THEN
      RAISE EXCEPTION 'Members may only update status and member_note on assigned tasks';
    END IF;
  END IF;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_desk_tasks_member_guard ON public.desk_tasks;
CREATE TRIGGER trg_desk_tasks_member_guard
  BEFORE UPDATE ON public.desk_tasks
  FOR EACH ROW EXECUTE FUNCTION public.enforce_member_task_update();

-- 5. Admin-Only Room Access Grants (Access Keys & Permission Gate)
CREATE TABLE IF NOT EXISTS public.room_access_grants (
  user_id UUID PRIMARY KEY REFERENCES public.profiles(id) ON DELETE CASCADE,
  room_slot TEXT NOT NULL CHECK (room_slot IN ('member_room_1', 'member_room_2')),
  access_key TEXT NOT NULL,
  is_enabled BOOLEAN NOT NULL DEFAULT true,
  updated_by UUID REFERENCES public.profiles(id) ON DELETE SET NULL,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE UNIQUE INDEX IF NOT EXISTS idx_room_access_grants_room_slot
  ON public.room_access_grants(room_slot);
CREATE INDEX IF NOT EXISTS idx_room_access_grants_updated_by
  ON public.room_access_grants(updated_by);

DROP TRIGGER IF EXISTS trg_room_access_grants_updated_at ON public.room_access_grants;
CREATE TRIGGER trg_room_access_grants_updated_at
  BEFORE UPDATE ON public.room_access_grants
  FOR EACH ROW EXECUTE FUNCTION public.touch_updated_at();

REVOKE ALL ON public.room_access_grants FROM anon;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.room_access_grants TO authenticated;
GRANT ALL PRIVILEGES ON public.room_access_grants TO service_role;

ALTER TABLE public.room_access_grants ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "room_access_grants_admin_only" ON public.room_access_grants;
CREATE POLICY "room_access_grants_admin_only"
  ON public.room_access_grants FOR ALL
  TO authenticated
  USING (private.is_active_admin())
  WITH CHECK (private.is_active_admin());

-- 6. Helper: verify member room permission cleanly under RLS
CREATE OR REPLACE FUNCTION private.has_member_room_access(target_slot TEXT)
RETURNS BOOLEAN
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
  SELECT EXISTS (
    SELECT 1
    FROM public.profiles p
    JOIN public.room_access_grants g ON g.user_id = p.id
    WHERE p.id = (select auth.uid())
      AND p.is_active = true
      AND p.room_access_enabled = true
      AND p.room_slot = target_slot
      AND g.room_slot = target_slot
      AND g.is_enabled = true
      AND target_slot IN ('member_room_1', 'member_room_2')
  );
$$;

REVOKE ALL ON FUNCTION private.has_member_room_access(TEXT) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION private.has_member_room_access(TEXT) TO authenticated;

-- 7. Privileges & Strict RLS for desk_tasks
REVOKE ALL ON public.desk_tasks FROM anon;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.desk_tasks TO authenticated;
GRANT ALL PRIVILEGES ON public.desk_tasks TO service_role;

ALTER TABLE public.desk_tasks ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "desk_tasks_select_admin_or_assignee" ON public.desk_tasks;
CREATE POLICY "desk_tasks_select_admin_or_assignee"
  ON public.desk_tasks FOR SELECT
  TO authenticated
  USING (
    private.is_active_admin()
    OR (
      private.is_active_member()
      AND assignee_id = (select auth.uid())
      AND private.has_member_room_access(room_slot)
    )
  );

DROP POLICY IF EXISTS "desk_tasks_insert_admin" ON public.desk_tasks;
CREATE POLICY "desk_tasks_insert_admin"
  ON public.desk_tasks FOR INSERT
  TO authenticated
  WITH CHECK (private.is_active_admin());

DROP POLICY IF EXISTS "desk_tasks_update_admin_or_assignee" ON public.desk_tasks;
CREATE POLICY "desk_tasks_update_admin_or_assignee"
  ON public.desk_tasks FOR UPDATE
  TO authenticated
  USING (
    private.is_active_admin()
    OR (
      private.is_active_member()
      AND assignee_id = (select auth.uid())
      AND private.has_member_room_access(room_slot)
    )
  )
  WITH CHECK (
    private.is_active_admin()
    OR (
      private.is_active_member()
      AND assignee_id = (select auth.uid())
      AND private.has_member_room_access(room_slot)
    )
  );

DROP POLICY IF EXISTS "desk_tasks_delete_admin" ON public.desk_tasks;
CREATE POLICY "desk_tasks_delete_admin"
  ON public.desk_tasks FOR DELETE
  TO authenticated
  USING (private.is_active_admin());
