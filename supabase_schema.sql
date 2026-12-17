-- ============================================================================
-- 3D Virtual Office & Spatial Team Workspace — Supabase Schema & RLS Migration
-- ============================================================================

CREATE EXTENSION IF NOT EXISTS pgcrypto;

-- ----------------------------------------------------------------------------
-- 1. Non-exposed private schema for SECURITY DEFINER RLS helpers
-- ----------------------------------------------------------------------------
CREATE SCHEMA IF NOT EXISTS private;
REVOKE ALL ON SCHEMA private FROM PUBLIC;
GRANT USAGE ON SCHEMA private TO authenticated;

-- ----------------------------------------------------------------------------
-- 2. Enums (idempotent)
-- ----------------------------------------------------------------------------
DO $$
BEGIN
  CREATE TYPE public.user_role AS ENUM ('admin', 'member');
EXCEPTION
  WHEN duplicate_object THEN NULL;
END $$;

DO $$
BEGIN
  CREATE TYPE public.link_provider AS ENUM ('github', 'gdrive', 'notion', 'other');
EXCEPTION
  WHEN duplicate_object THEN NULL;
END $$;

DO $$
BEGIN
  CREATE TYPE public.lab_type_enum AS ENUM ('robotik', 'software');
EXCEPTION
  WHEN duplicate_object THEN NULL;
END $$;

-- ----------------------------------------------------------------------------
-- 3. Tables
-- ----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.profiles (
  id UUID PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
  username TEXT UNIQUE NOT NULL,
  full_name TEXT NOT NULL,
  role public.user_role NOT NULL DEFAULT 'member',
  division TEXT NOT NULL DEFAULT 'General',
  avatar_url TEXT,
  avatar_color TEXT NOT NULL DEFAULT '#3F7D58',
  is_active BOOLEAN NOT NULL DEFAULT true,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS public.workspace_links (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  title TEXT NOT NULL,
  url TEXT NOT NULL,
  provider public.link_provider NOT NULL DEFAULT 'other',
  category TEXT NOT NULL DEFAULT 'General',
  uploaded_by UUID NOT NULL REFERENCES public.profiles(id) ON DELETE RESTRICT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS public.lab_materials (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  lab_type public.lab_type_enum NOT NULL,
  title TEXT NOT NULL,
  description TEXT NOT NULL DEFAULT '',
  content_markdown TEXT NOT NULL DEFAULT '',
  resource_url TEXT,
  difficulty TEXT NOT NULL DEFAULT 'Beginner'
    CHECK (difficulty IN ('Beginner', 'Intermediate', 'Advanced')),
  created_by UUID NOT NULL REFERENCES public.profiles(id) ON DELETE RESTRICT,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS public.meeting_messages (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  room_id TEXT NOT NULL DEFAULT 'meeting',
  sender_id UUID NOT NULL REFERENCES public.profiles(id) ON DELETE RESTRICT,
  content TEXT NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS public.meeting_notes (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  room_id TEXT UNIQUE NOT NULL DEFAULT 'meeting',
  sender_id UUID REFERENCES public.profiles(id) ON DELETE SET NULL,
  content TEXT NOT NULL DEFAULT '',
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- Indexes
CREATE INDEX IF NOT EXISTS idx_profiles_active ON public.profiles(is_active);
CREATE INDEX IF NOT EXISTS idx_workspace_links_provider ON public.workspace_links(provider);
CREATE INDEX IF NOT EXISTS idx_workspace_links_uploaded_by ON public.workspace_links(uploaded_by);
CREATE INDEX IF NOT EXISTS idx_lab_materials_type ON public.lab_materials(lab_type);
CREATE INDEX IF NOT EXISTS idx_lab_materials_created_by ON public.lab_materials(created_by);
CREATE INDEX IF NOT EXISTS idx_meeting_messages_room_created
  ON public.meeting_messages(room_id, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_meeting_messages_sender_id ON public.meeting_messages(sender_id);
CREATE INDEX IF NOT EXISTS idx_meeting_notes_sender_id ON public.meeting_notes(sender_id);

-- Explicit Data API table privileges (block anon completely, grant authenticated + RLS, preserve service_role)
GRANT USAGE ON SCHEMA public TO authenticated, service_role;
REVOKE ALL ON public.profiles, public.workspace_links, public.lab_materials, public.meeting_messages, public.meeting_notes FROM anon;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.profiles TO authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.workspace_links TO authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.lab_materials TO authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.meeting_messages TO authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.meeting_notes TO authenticated;
GRANT ALL PRIVILEGES ON public.profiles, public.workspace_links, public.lab_materials, public.meeting_messages, public.meeting_notes TO service_role;

-- ----------------------------------------------------------------------------
-- 4. Automatic updated_at trigger (pinned search_path)
-- ----------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.touch_updated_at()
RETURNS TRIGGER
LANGUAGE plpgsql
SET search_path = public, pg_temp
AS $$
BEGIN
  NEW.updated_at = now();
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_profiles_updated_at ON public.profiles;
CREATE TRIGGER trg_profiles_updated_at
  BEFORE UPDATE ON public.profiles
  FOR EACH ROW EXECUTE FUNCTION public.touch_updated_at();

DROP TRIGGER IF EXISTS trg_lab_materials_updated_at ON public.lab_materials;
CREATE TRIGGER trg_lab_materials_updated_at
  BEFORE UPDATE ON public.lab_materials
  FOR EACH ROW EXECUTE FUNCTION public.touch_updated_at();

DROP TRIGGER IF EXISTS trg_meeting_notes_updated_at ON public.meeting_notes;
CREATE TRIGGER trg_meeting_notes_updated_at
  BEFORE UPDATE ON public.meeting_notes
  FOR EACH ROW EXECUTE FUNCTION public.touch_updated_at();

-- ----------------------------------------------------------------------------
-- 5. Non-recursive Security Definer RLS Helpers (in non-exposed private schema)
-- ----------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION private.is_active_member()
RETURNS BOOLEAN
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
  SELECT EXISTS (
    SELECT 1
    FROM public.profiles
    WHERE id = (select auth.uid())
      AND is_active = true
  );
$$;

CREATE OR REPLACE FUNCTION private.is_active_admin()
RETURNS BOOLEAN
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
  SELECT EXISTS (
    SELECT 1
    FROM public.profiles
    WHERE id = (select auth.uid())
      AND is_active = true
      AND role = 'admin'
  );
$$;

REVOKE ALL ON FUNCTION private.is_active_member() FROM PUBLIC;
GRANT EXECUTE ON FUNCTION private.is_active_member() TO authenticated;

REVOKE ALL ON FUNCTION private.is_active_admin() FROM PUBLIC;
GRANT EXECUTE ON FUNCTION private.is_active_admin() TO authenticated;

-- ----------------------------------------------------------------------------
-- 6. Enable Row Level Security (RLS) on ALL tables
-- ----------------------------------------------------------------------------
ALTER TABLE public.profiles ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.workspace_links ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.lab_materials ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.meeting_messages ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.meeting_notes ENABLE ROW LEVEL SECURITY;

-- profiles policies
DROP POLICY IF EXISTS "profiles_select_active" ON public.profiles;
CREATE POLICY "profiles_select_active"
  ON public.profiles FOR SELECT
  TO authenticated
  USING (private.is_active_member());

DROP POLICY IF EXISTS "profiles_insert_admin" ON public.profiles;
CREATE POLICY "profiles_insert_admin"
  ON public.profiles FOR INSERT
  TO authenticated
  WITH CHECK (private.is_active_admin());

DROP POLICY IF EXISTS "profiles_update_admin" ON public.profiles;
CREATE POLICY "profiles_update_admin"
  ON public.profiles FOR UPDATE
  TO authenticated
  USING (private.is_active_admin())
  WITH CHECK (private.is_active_admin());

DROP POLICY IF EXISTS "profiles_delete_admin" ON public.profiles;
CREATE POLICY "profiles_delete_admin"
  ON public.profiles FOR DELETE
  TO authenticated
  USING (private.is_active_admin());

-- workspace_links policies
DROP POLICY IF EXISTS "workspace_links_select_active" ON public.workspace_links;
CREATE POLICY "workspace_links_select_active"
  ON public.workspace_links FOR SELECT
  TO authenticated
  USING (private.is_active_member());

DROP POLICY IF EXISTS "workspace_links_insert_active" ON public.workspace_links;
CREATE POLICY "workspace_links_insert_active"
  ON public.workspace_links FOR INSERT
  TO authenticated
  WITH CHECK (private.is_active_member() AND uploaded_by = (select auth.uid()));

DROP POLICY IF EXISTS "workspace_links_update_owner_or_admin" ON public.workspace_links;
CREATE POLICY "workspace_links_update_owner_or_admin"
  ON public.workspace_links FOR UPDATE
  TO authenticated
  USING (
    private.is_active_admin()
    OR (private.is_active_member() AND uploaded_by = (select auth.uid()))
  )
  WITH CHECK (
    private.is_active_admin()
    OR (private.is_active_member() AND uploaded_by = (select auth.uid()))
  );

DROP POLICY IF EXISTS "workspace_links_delete_owner_or_admin" ON public.workspace_links;
CREATE POLICY "workspace_links_delete_owner_or_admin"
  ON public.workspace_links FOR DELETE
  TO authenticated
  USING (
    private.is_active_admin()
    OR (private.is_active_member() AND uploaded_by = (select auth.uid()))
  );

-- lab_materials policies (admin-only writes)
DROP POLICY IF EXISTS "lab_materials_select_active" ON public.lab_materials;
CREATE POLICY "lab_materials_select_active"
  ON public.lab_materials FOR SELECT
  TO authenticated
  USING (private.is_active_member());

DROP POLICY IF EXISTS "lab_materials_insert_admin" ON public.lab_materials;
CREATE POLICY "lab_materials_insert_admin"
  ON public.lab_materials FOR INSERT
  TO authenticated
  WITH CHECK (private.is_active_admin());

DROP POLICY IF EXISTS "lab_materials_update_admin" ON public.lab_materials;
CREATE POLICY "lab_materials_update_admin"
  ON public.lab_materials FOR UPDATE
  TO authenticated
  USING (private.is_active_admin())
  WITH CHECK (private.is_active_admin());

DROP POLICY IF EXISTS "lab_materials_delete_admin" ON public.lab_materials;
CREATE POLICY "lab_materials_delete_admin"
  ON public.lab_materials FOR DELETE
  TO authenticated
  USING (private.is_active_admin());

-- meeting_messages policies
DROP POLICY IF EXISTS "meeting_messages_select_active" ON public.meeting_messages;
CREATE POLICY "meeting_messages_select_active"
  ON public.meeting_messages FOR SELECT
  TO authenticated
  USING (private.is_active_member());

DROP POLICY IF EXISTS "meeting_messages_insert_active" ON public.meeting_messages;
CREATE POLICY "meeting_messages_insert_active"
  ON public.meeting_messages FOR INSERT
  TO authenticated
  WITH CHECK (private.is_active_member() AND sender_id = (select auth.uid()));

DROP POLICY IF EXISTS "meeting_messages_delete_admin" ON public.meeting_messages;
CREATE POLICY "meeting_messages_delete_admin"
  ON public.meeting_messages FOR DELETE
  TO authenticated
  USING (private.is_active_admin());

-- meeting_notes policies
DROP POLICY IF EXISTS "meeting_notes_select_active" ON public.meeting_notes;
CREATE POLICY "meeting_notes_select_active"
  ON public.meeting_notes FOR SELECT
  TO authenticated
  USING (private.is_active_member());

DROP POLICY IF EXISTS "meeting_notes_insert_active" ON public.meeting_notes;
CREATE POLICY "meeting_notes_insert_active"
  ON public.meeting_notes FOR INSERT
  TO authenticated
  WITH CHECK (private.is_active_member());

DROP POLICY IF EXISTS "meeting_notes_update_active" ON public.meeting_notes;
CREATE POLICY "meeting_notes_update_active"
  ON public.meeting_notes FOR UPDATE
  TO authenticated
  USING (private.is_active_member())
  WITH CHECK (private.is_active_member());

DROP POLICY IF EXISTS "meeting_notes_delete_admin" ON public.meeting_notes;
CREATE POLICY "meeting_notes_delete_admin"
  ON public.meeting_notes FOR DELETE
  TO authenticated
  USING (private.is_active_admin());

-- ----------------------------------------------------------------------------
-- 7. Seed Default Meeting Note Row
-- ----------------------------------------------------------------------------
INSERT INTO public.meeting_notes (room_id, content)
VALUES (
  'meeting',
  E'Team Meeting Agenda\n- Weekly sprint alignment\n- Robotics & Software lab updates'
)
ON CONFLICT (room_id) DO NOTHING;

-- ----------------------------------------------------------------------------
-- 8. Supabase Storage Buckets & Policies
-- ----------------------------------------------------------------------------
INSERT INTO storage.buckets (id, name, public)
VALUES
  ('avatars', 'avatars', true),
  ('workspace-files', 'workspace-files', false)
ON CONFLICT (id) DO NOTHING;

DROP POLICY IF EXISTS "avatars_public_read" ON storage.objects;
CREATE POLICY "avatars_public_read"
  ON storage.objects FOR SELECT
  TO public
  USING (bucket_id = 'avatars');

DROP POLICY IF EXISTS "avatars_admin_insert" ON storage.objects;
CREATE POLICY "avatars_admin_insert"
  ON storage.objects FOR INSERT
  TO authenticated
  WITH CHECK (bucket_id = 'avatars' AND private.is_active_admin());

DROP POLICY IF EXISTS "avatars_admin_update" ON storage.objects;
CREATE POLICY "avatars_admin_update"
  ON storage.objects FOR UPDATE
  TO authenticated
  USING (bucket_id = 'avatars' AND private.is_active_admin())
  WITH CHECK (bucket_id = 'avatars' AND private.is_active_admin());

DROP POLICY IF EXISTS "avatars_admin_delete" ON storage.objects;
CREATE POLICY "avatars_admin_delete"
  ON storage.objects FOR DELETE
  TO authenticated
  USING (bucket_id = 'avatars' AND private.is_active_admin());

DROP POLICY IF EXISTS "workspace_files_active_read" ON storage.objects;
CREATE POLICY "workspace_files_active_read"
  ON storage.objects FOR SELECT
  TO authenticated
  USING (bucket_id = 'workspace-files' AND private.is_active_member());

DROP POLICY IF EXISTS "workspace_files_active_insert" ON storage.objects;
CREATE POLICY "workspace_files_active_insert"
  ON storage.objects FOR INSERT
  TO authenticated
  WITH CHECK (bucket_id = 'workspace-files' AND private.is_active_member());

DROP POLICY IF EXISTS "workspace_files_active_update" ON storage.objects;
CREATE POLICY "workspace_files_active_update"
  ON storage.objects FOR UPDATE
  TO authenticated
  USING (bucket_id = 'workspace-files' AND private.is_active_member())
  WITH CHECK (bucket_id = 'workspace-files' AND private.is_active_member());

DROP POLICY IF EXISTS "workspace_files_active_delete" ON storage.objects;
CREATE POLICY "workspace_files_active_delete"
  ON storage.objects FOR DELETE
  TO authenticated
  USING (
    bucket_id = 'workspace-files'
    AND (private.is_active_admin() OR owner = (select auth.uid()))
  );


-- ============================================================================
-- 9. Workspace Wing Expansion: profiles.room_slot, room_access & desk_tasks
-- ============================================================================
ALTER TABLE public.profiles
  ADD COLUMN IF NOT EXISTS room_slot TEXT
  CHECK (room_slot IN ('admin_room', 'member_room_1', 'member_room_2'));

ALTER TABLE public.profiles
  ADD COLUMN IF NOT EXISTS room_access_enabled BOOLEAN NOT NULL DEFAULT true;

CREATE UNIQUE INDEX IF NOT EXISTS idx_profiles_unique_room_slot
  ON public.profiles(room_slot)
  WHERE room_slot IS NOT NULL;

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

REVOKE ALL ON public.desk_tasks FROM anon;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.desk_tasks TO authenticated;
GRANT ALL PRIVILEGES ON public.desk_tasks TO service_role;

ALTER TABLE public.desk_tasks ENABLE ROW LEVEL SECURITY;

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
