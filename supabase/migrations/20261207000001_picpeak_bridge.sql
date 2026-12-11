-- ═══════════════════════════════════════════════════════════════════
-- PicPeak ↔ Supabase BRIDGE — mirror columns on galleries
-- ═══════════════════════════════════════════════════════════════════
-- PicPeak keeps galleries/photos in its own DB + S3. This table is the
-- Supabase-side mirror that the super-admin dashboard, admin app and
-- client app all read. The bridge writer runs inside PicPeak's backend
-- (backend/src/ext/mirror.js) using the service_role key, which bypasses
-- RLS; app reads continue through the existing galleries policies.
--
-- Clean slate project: additive only, safe to re-run.
-- ═══════════════════════════════════════════════════════════════════

ALTER TABLE public.galleries
  ADD COLUMN IF NOT EXISTS picpeak_event_id bigint,
  ADD COLUMN IF NOT EXISTS picpeak_slug text,
  ADD COLUMN IF NOT EXISTS picpeak_share_url text,
  ADD COLUMN IF NOT EXISTS picpeak_status text,
  ADD COLUMN IF NOT EXISTS picpeak_synced_at timestamptz;

COMMENT ON COLUMN public.galleries.picpeak_event_id IS
  'PicPeak events.id this row mirrors (bridge primary link)';
COMMENT ON COLUMN public.galleries.picpeak_slug IS
  'PicPeak share slug (event slug) for deep links';
COMMENT ON COLUMN public.galleries.picpeak_share_url IS
  'Full PicPeak share URL, e.g. https://host/e/<slug>';
COMMENT ON COLUMN public.galleries.picpeak_status IS
  'Mirrored PicPeak lifecycle state: draft|published|archived|expired|deleted';
COMMENT ON COLUMN public.galleries.picpeak_synced_at IS
  'Last time the bridge wrote this row''s content (change-sync, not a heartbeat)';

CREATE INDEX IF NOT EXISTS idx_galleries_picpeak_event_id
  ON public.galleries (picpeak_event_id);

-- Idempotent uniqueness: one mirror row per PicPeak event
CREATE UNIQUE INDEX IF NOT EXISTS uq_galleries_picpeak_event_id
  ON public.galleries (picpeak_event_id)
  WHERE picpeak_event_id IS NOT NULL;

-- service_role bypasses RLS, but still needs SQL table privileges. Keep these
-- grants scoped to the bridge's exact read/insert/update operations.
GRANT SELECT, INSERT ON public.user_profiles, public.clients TO service_role;
GRANT SELECT, INSERT, UPDATE ON public.galleries TO service_role;

-- Mirror rows are owned by a fixed bridge service profile (created by
-- mirror.js on first cycle), not by a real photographer, so the
-- owner-scoped admin policy above can't see them. Staff (admin/super_admin)
-- get a read-only view — same user_profiles pattern as gallery_photos.
DROP POLICY IF EXISTS "Staff can view all galleries" ON public.galleries;
CREATE POLICY "Staff can view all galleries" ON public.galleries FOR SELECT
  USING (auth.uid() IN (SELECT up.id FROM public.user_profiles up WHERE up.role IN ('admin', 'super_admin')));
