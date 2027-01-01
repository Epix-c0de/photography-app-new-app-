-- Phase 2: mobile server-side preview protection for unpaid galleries
--
-- Goals:
--   * Originals live in a private bucket and cannot be signed/read directly by clients.
--   * Only the service role (and admins, for studio operations) may touch originals.
--   * Generated previews live in a separate private bucket with no client policies;
--     clients receive short-lived signed URLs from the client_gallery_photos function.
--   * get_photo_download_url refuses clean/original downloads while a gallery is unpaid
--     or manually locked.

-- 1. Private buckets ---------------------------------------------------------

insert into storage.buckets (id, name, public, file_size_limit)
values ('client-photos', 'client-photos', false, 524288000)
on conflict (id) do update
set public = false;

insert into storage.buckets (id, name, public)
values ('client-previews', 'client-previews', false)
on conflict (id) do update
set public = false;

-- 2. Storage policies --------------------------------------------------------
-- No client (anon/authenticated customer) policies exist for either bucket.
-- Only service-role Edge Functions can read/sign originals and previews.
-- Admins retain direct studio access to originals for uploads/management.

drop policy if exists "Admins can manage client photos in storage" on storage.objects;
create policy "Admins can manage client photos in storage"
  on storage.objects for all
  to authenticated
  using (
    bucket_id = 'client-photos'
    and exists (
      select 1
      from public.user_profiles up
      where up.id = auth.uid()
        and up.role in ('admin', 'super_admin')
    )
  )
  with check (
    bucket_id = 'client-photos'
    and exists (
      select 1
      from public.user_profiles up
      where up.id = auth.uid()
        and up.role in ('admin', 'super_admin')
    )
  );

-- Preview bucket is intentionally service-role only: no storage.objects policies.

-- 3. Harden get_photo_download_url ------------------------------------------
-- Refuse originals/clean files for unpaid or manually locked galleries, and
-- verify the caller actually has access to the gallery.

create or replace function public.get_photo_download_url(p_photo_id uuid)
returns jsonb
language plpgsql
security definer
set search_path to 'public'
as $function$
DECLARE
  v_user_id UUID := auth.uid();
  v_photo RECORD;
  v_gallery RECORD;
  v_photographer RECORD;
  v_use_original BOOLEAN;
  v_url TEXT;
BEGIN
  -- Fetch photo
  SELECT gp.id, gp.photo_url, gp.optimized_photo_url, gp.gallery_id
  INTO v_photo
  FROM public.gallery_photos gp
  WHERE gp.id = p_photo_id;

  IF NOT FOUND THEN
    RETURN jsonb_build_object('success', false, 'error', 'Photo not found');
  END IF;

  -- Fetch gallery + ownership
  SELECT g.id, g.owner_admin_id, g.is_paid, g.is_locked, g.client_id
  INTO v_gallery
  FROM public.galleries g
  WHERE g.id = v_photo.gallery_id;

  IF v_user_id IS NULL THEN
    RETURN jsonb_build_object('success', false, 'error', 'Not authenticated');
  END IF;

  -- Admin owner always gets the original (studio operations).
  IF v_gallery.owner_admin_id = v_user_id THEN
    RETURN jsonb_build_object(
      'success', true,
      'url', v_photo.photo_url,
      'is_original', true
    );
  END IF;

  -- Client must own the gallery record or have unlocked it by access code.
  IF NOT EXISTS (
    SELECT 1
    FROM public.clients c
    WHERE c.id = v_gallery.client_id
      AND c.user_id = v_user_id
  ) AND NOT EXISTS (
    SELECT 1
    FROM public.unlocked_galleries ug
    WHERE ug.gallery_id = v_gallery.id
      AND ug.user_id = v_user_id
  ) THEN
    RETURN jsonb_build_object('success', false, 'error', 'Not authorized');
  END IF;

  -- Unpaid or manually locked galleries never get clean/original downloads.
  IF NOT (COALESCE(v_gallery.is_paid, false) AND NOT COALESCE(v_gallery.is_locked, false)) THEN
    RETURN jsonb_build_object('success', false, 'error', 'UNPAID_PREVIEW');
  END IF;

  -- Check if photographer allows original downloads
  SELECT up.allow_original_download
  INTO v_photographer
  FROM public.user_profiles up
  WHERE up.id = v_gallery.owner_admin_id;

  v_use_original := COALESCE(v_photographer.allow_original_download, false);

  IF v_use_original THEN
    v_url := v_photo.photo_url;
  ELSE
    -- Use optimized version if available, otherwise fall back to original
    v_url := COALESCE(v_photo.optimized_photo_url, v_photo.photo_url);
  END IF;

  RETURN jsonb_build_object(
    'success', true,
    'url', v_url,
    'is_original', v_use_original OR v_photo.optimized_photo_url IS NULL
  );
END;
$function$;
