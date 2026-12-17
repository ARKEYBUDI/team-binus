-- Add covering indexes for foreign keys and ensure service_role retains full Data API privileges
CREATE INDEX IF NOT EXISTS idx_lab_materials_created_by
  ON public.lab_materials(created_by);

CREATE INDEX IF NOT EXISTS idx_meeting_messages_sender_id
  ON public.meeting_messages(sender_id);

CREATE INDEX IF NOT EXISTS idx_meeting_notes_sender_id
  ON public.meeting_notes(sender_id);

GRANT USAGE ON SCHEMA public TO service_role;
GRANT USAGE ON SCHEMA private TO service_role;
GRANT ALL PRIVILEGES ON public.profiles, public.workspace_links, public.lab_materials, public.meeting_messages, public.meeting_notes TO service_role;
