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
CREATE INDEX IF NOT EXISTS idx_meeting_messages_room_created
  ON public.meeting_messages(room_id, created_at DESC);

-- Explicit Data API table privileges (block anon completely, grant authenticated + RLS)
GRANT USAGE ON SCHEMA public TO authenticated;
REVOKE ALL ON public.profiles, public.workspace_links, public.lab_materials, public.meeting_messages, public.meeting_notes FROM anon;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.profiles TO authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.workspace_links TO authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.lab_materials TO authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.meeting_messages TO authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.meeting_notes TO authenticated;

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
