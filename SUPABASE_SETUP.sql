-- ═══════════════════════════════════════════════════════════════════
-- EPIX + PICPEAK SUPABASE SETUP — Run this in Supabase SQL Editor
-- Project: otcfegjzfipuyripbpjk
-- ═══════════════════════════════════════════════════════════════════
-- This script:
-- 1. Grants service_role access (fixes 403 / permission denied)
-- 2. Creates missing tables (transactions, payment_gateways)
-- 3. Applies the PicPeak bridge DDL
-- 4. Inserts demo data (creates auth.users first to satisfy FK)
-- Safe to re-run (idempotent).
-- ═══════════════════════════════════════════════════════════════════

-- ───────────────────────────────────────────────────────────────────
-- SECTION 1: GRANT service_role ACCESS
-- (Fixes 403 errors — service_role bypasses RLS but needs SQL GRANTs)
-- ───────────────────────────────────────────────────────────────────

GRANT USAGE ON SCHEMA public TO service_role;

GRANT SELECT, INSERT, UPDATE, DELETE ON ALL TABLES IN SCHEMA public TO service_role;
GRANT USAGE, SELECT ON ALL SEQUENCES IN SCHEMA public TO service_role;
GRANT EXECUTE ON ALL FUNCTIONS IN SCHEMA public TO service_role;

-- Column-level grant for login exchange (Luna's migration)
GRANT SELECT (id, email, role)
  ON TABLE public.user_profiles
  TO service_role;

-- Also grant to authenticated role (for Supabase client library users)
GRANT SELECT, INSERT, UPDATE, DELETE ON ALL TABLES IN SCHEMA public TO authenticated;
GRANT USAGE, SELECT ON ALL SEQUENCES IN SCHEMA public TO authenticated;

-- ───────────────────────────────────────────────────────────────────
-- SECTION 2: CREATE MISSING TABLES
-- ───────────────────────────────────────────────────────────────────

-- TRANSACTIONS (M-Pesa payments)
CREATE TABLE IF NOT EXISTS public.transactions (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  owner_admin_id uuid REFERENCES public.user_profiles(id),
  client_id uuid REFERENCES public.clients(id),
  phone_number text NOT NULL,
  amount numeric NOT NULL,
  status text NOT NULL DEFAULT 'pending' CHECK (status IN ('pending','success','failed','cancelled')),
  mpesa_receipt_number text,
  transaction_type text DEFAULT 'stk_push' CHECK (transaction_type IN ('stk_push','c2b')),
  result_code int,
  payment_gateway_id uuid,
  booking_id uuid,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

ALTER TABLE public.transactions ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Admins can view their own transactions" ON public.transactions;
CREATE POLICY "Admins can view their own transactions"
  ON public.transactions FOR SELECT
  USING (auth.uid() = owner_admin_id);

DROP POLICY IF EXISTS "Service role full access on transactions" ON public.transactions;
CREATE POLICY "Service role full access on transactions"
  ON public.transactions FOR ALL
  USING (true)
  WITH CHECK (true);

-- PAYMENT GATEWAYS
CREATE TABLE IF NOT EXISTS public.payment_gateways (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  admin_id uuid REFERENCES public.user_profiles(id),
  shortcode text,
  till_number text,
  business_name text,
  is_active boolean DEFAULT true,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

ALTER TABLE public.payment_gateways ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Admins can manage their own payment gateways" ON public.payment_gateways;
CREATE POLICY "Admins can manage their own payment gateways"
  ON public.payment_gateways FOR ALL
  USING (auth.uid() = admin_id);

-- ───────────────────────────────────────────────────────────────────
-- SECTION 3: PICPEAK BRIDGE DDL
-- ───────────────────────────────────────────────────────────────────

ALTER TABLE public.galleries
  ADD COLUMN IF NOT EXISTS picpeak_event_id bigint,
  ADD COLUMN IF NOT EXISTS picpeak_slug text,
  ADD COLUMN IF NOT EXISTS picpeak_share_url text,
  ADD COLUMN IF NOT EXISTS picpeak_status text,
  ADD COLUMN IF NOT EXISTS picpeak_synced_at timestamptz,
  -- core_upload_pipeline migration sets this NOT NULL; ensure it exists here
  -- (value always supplied by our inserts; nullable-safe for pre-existing rows)
  ADD COLUMN IF NOT EXISTS created_by_admin_id uuid REFERENCES public.user_profiles(id);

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

CREATE UNIQUE INDEX IF NOT EXISTS uq_galleries_picpeak_event_id
  ON public.galleries (picpeak_event_id)
  WHERE picpeak_event_id IS NOT NULL;

-- Staff read-only view of all galleries
DROP POLICY IF EXISTS "Staff can view all galleries" ON public.galleries;
CREATE POLICY "Staff can view all galleries" ON public.galleries FOR SELECT
  USING (auth.uid() IN (SELECT up.id FROM public.user_profiles up WHERE up.role IN ('admin', 'super_admin')));

-- ───────────────────────────────────────────────────────────────────
-- SECTION 3.5: ENSURE COLUMNS EXIST
-- (Adds any columns that later migrations may or may not have run)
-- All statements are idempotent (IF NOT EXISTS).
-- ───────────────────────────────────────────────────────────────────

-- bookings: owner/client/notes columns
ALTER TABLE public.bookings
  ADD COLUMN IF NOT EXISTS owner_admin_id uuid REFERENCES public.user_profiles(id),
  ADD COLUMN IF NOT EXISTS client_id uuid REFERENCES public.clients(id),
  ADD COLUMN IF NOT EXISTS notes text,
  ADD COLUMN IF NOT EXISTS shoot_type text,
  ADD COLUMN IF NOT EXISTS deposit_paid boolean NOT NULL DEFAULT false;

-- reviews: owner column + status (may already exist from reviews migrations)
ALTER TABLE public.reviews
  ADD COLUMN IF NOT EXISTS owner_admin_id uuid REFERENCES public.user_profiles(id),
  ADD COLUMN IF NOT EXISTS status text DEFAULT 'approved';

-- bts_posts: owner/content/image columns (visibility added by migrations)
ALTER TABLE public.bts_posts
  ADD COLUMN IF NOT EXISTS owner_admin_id uuid REFERENCES public.user_profiles(id),
  ADD COLUMN IF NOT EXISTS content text,
  ADD COLUMN IF NOT EXISTS image_url text,
  ADD COLUMN IF NOT EXISTS visibility text DEFAULT 'global',
  ADD COLUMN IF NOT EXISTS caption text,
  ADD COLUMN IF NOT EXISTS created_by uuid REFERENCES auth.users(id),
  ADD COLUMN IF NOT EXISTS media_url text,
  ADD COLUMN IF NOT EXISTS media_type text,
  ADD COLUMN IF NOT EXISTS expires_at timestamptz,
  ADD COLUMN IF NOT EXISTS is_active boolean DEFAULT true;

-- notifications: owner + is_read
ALTER TABLE public.notifications
  ADD COLUMN IF NOT EXISTS owner_admin_id uuid REFERENCES public.user_profiles(id),
  ADD COLUMN IF NOT EXISTS is_read boolean NOT NULL DEFAULT false;

-- user_profiles: SMS credits
ALTER TABLE public.user_profiles
  ADD COLUMN IF NOT EXISTS sms_credits numeric DEFAULT 0;

-- brand_settings: colors / studio name
ALTER TABLE public.brand_settings
  ADD COLUMN IF NOT EXISTS studio_name text,
  ADD COLUMN IF NOT EXISTS primary_color text,
  ADD COLUMN IF NOT EXISTS accent_color text;

-- announcements: admin/content/created_by aliases
ALTER TABLE public.announcements
  ADD COLUMN IF NOT EXISTS admin_id uuid REFERENCES public.user_profiles(id),
  ADD COLUMN IF NOT EXISTS content text,
  ADD COLUMN IF NOT EXISTS created_by uuid REFERENCES public.user_profiles(id);

-- sms_logs: admin + credits columns
ALTER TABLE public.sms_logs
  ADD COLUMN IF NOT EXISTS admin_id uuid REFERENCES public.user_profiles(id),
  ADD COLUMN IF NOT EXISTS credits_used int DEFAULT 1;

-- social_connections (creator migration 20250101000015 never applied on this
-- DB — table was missing entirely). Same definition + RLS as that migration.
CREATE TABLE IF NOT EXISTS public.social_connections (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  photographer_id uuid REFERENCES auth.users(id) ON DELETE CASCADE,
  platform text NOT NULL CHECK (platform IN ('instagram', 'facebook', 'tiktok', 'twitter')),
  access_token text,
  refresh_token text,
  token_expires_at timestamptz,
  profile_id text,
  profile_name text,
  profile_url text,
  is_active boolean DEFAULT true,
  created_at timestamptz DEFAULT now(),
  updated_at timestamptz DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_social_connections_photographer
  ON public.social_connections (photographer_id);
CREATE INDEX IF NOT EXISTS idx_social_connections_platform
  ON public.social_connections (platform);

ALTER TABLE public.social_connections ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Photographers can view their own social connections" ON public.social_connections;
CREATE POLICY "Photographers can view their own social connections"
  ON public.social_connections FOR SELECT
  USING (auth.uid() = photographer_id);

DROP POLICY IF EXISTS "Photographers can manage their own social connections" ON public.social_connections;
CREATE POLICY "Photographers can manage their own social connections"
  ON public.social_connections FOR ALL
  USING (auth.uid() = photographer_id);

-- platform_settings (key/value store) — may already exist from migrations
CREATE TABLE IF NOT EXISTS public.platform_settings (
  key text PRIMARY KEY,
  value text,
  updated_at timestamptz NOT NULL DEFAULT now()
);

-- RLS: super admin writes, authenticated reads (same as migration 20260601000005)
ALTER TABLE public.platform_settings ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "super_admin_manage_platform_settings" ON public.platform_settings;
CREATE POLICY "super_admin_manage_platform_settings"
  ON public.platform_settings FOR ALL
  USING (EXISTS (SELECT 1 FROM public.user_profiles WHERE id = auth.uid() AND role = 'super_admin'));

DROP POLICY IF EXISTS "authenticated_read_platform_settings" ON public.platform_settings;
CREATE POLICY "authenticated_read_platform_settings"
  ON public.platform_settings FOR SELECT
  USING (auth.role() = 'authenticated');

-- storage_tiers (created by split-apps/user-app migration if it ran;
-- match that schema exactly: storage_mb + price_kes)
CREATE TABLE IF NOT EXISTS public.storage_tiers (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  name text NOT NULL,
  storage_mb int NOT NULL,
  price_kes int NOT NULL,
  is_active boolean DEFAULT true,
  display_order int DEFAULT 0,
  created_at timestamptz DEFAULT now()
);

-- RLS: public read (marketplace), super admin writes
-- (same as split-apps/user-app migration 20260720000001)
ALTER TABLE public.storage_tiers ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Storage tiers public read" ON public.storage_tiers;
CREATE POLICY "Storage tiers public read"
  ON public.storage_tiers FOR SELECT USING (true);

DROP POLICY IF EXISTS "Super admin manage storage tiers" ON public.storage_tiers;
CREATE POLICY "Super admin manage storage tiers"
  ON public.storage_tiers FOR ALL
  USING (EXISTS (SELECT 1 FROM public.user_profiles WHERE id = auth.uid() AND role = 'super_admin'));

-- If an older size_gb/price variant exists, mirror values into the real columns
DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM information_schema.columns
             WHERE table_schema='public' AND table_name='storage_tiers' AND column_name='size_gb') THEN
    ALTER TABLE public.storage_tiers
      ADD COLUMN IF NOT EXISTS storage_mb int,
      ADD COLUMN IF NOT EXISTS price_kes int;
    UPDATE public.storage_tiers
      SET storage_mb = COALESCE(storage_mb, (size_gb * 1024)::int),
          price_kes  = COALESCE(price_kes, price::int)
      WHERE storage_mb IS NULL OR price_kes IS NULL;
  END IF;
END $$;

-- sms_credit_packages (may already exist from migrations — matches their schema)
CREATE TABLE IF NOT EXISTS public.sms_credit_packages (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  name text NOT NULL,
  sms_count int NOT NULL,
  price numeric NOT NULL,
  description text,
  bonus_sms int NOT NULL DEFAULT 0,
  is_active boolean NOT NULL DEFAULT true,
  sort_order int NOT NULL DEFAULT 0,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

-- RLS: everyone reads active packages, super admin manages
-- (same as migrations 20260716000001 / 20260716000003)
ALTER TABLE public.sms_credit_packages ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Anyone can view active sms packages" ON public.sms_credit_packages;
CREATE POLICY "Anyone can view active sms packages"
  ON public.sms_credit_packages FOR SELECT
  USING (is_active = true);

DROP POLICY IF EXISTS "Super admin manages sms packages" ON public.sms_credit_packages;
CREATE POLICY "Super admin manages sms packages"
  ON public.sms_credit_packages FOR ALL
  USING (EXISTS (SELECT 1 FROM public.user_profiles WHERE id = auth.uid() AND role = 'super_admin'));

-- ───────────────────────────────────────────────────────────────────
-- SECTION 3.6: FIX BROKEN TRIGGER FUNCTIONS
-- Existing migrations created notification triggers that reference
-- columns our notifications / support_messages tables don't have.
-- Replacing them BEFORE demo data fires them.
-- ───────────────────────────────────────────────────────────────────

-- notify_gallery_published() inserts into notifications.client_id — ensure it exists
ALTER TABLE public.notifications
  ADD COLUMN IF NOT EXISTS client_id uuid REFERENCES public.clients(id);

-- 1. Package trigger used 'message' column (our table has 'body')
--    (Fires on every packages INSERT — this was the reported error.)
CREATE OR REPLACE FUNCTION public.notify_package_update()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
BEGIN
  IF TG_OP = 'INSERT'
     OR (TG_OP = 'UPDATE' AND OLD.is_active IS DISTINCT FROM NEW.is_active AND NEW.is_active = true) THEN
    INSERT INTO public.notifications (user_id, title, body, type, data, owner_admin_id)
    SELECT DISTINCT
      c.user_id,
      CASE WHEN TG_OP = 'INSERT' THEN 'New Package Available!' ELSE 'Package Updated!' END,
      CASE WHEN TG_OP = 'INSERT'
        THEN 'A new photography package "' || NEW.name || '" is now available.'
        ELSE 'The package "' || NEW.name || '" has been updated.'
      END,
      'package_update',
      jsonb_build_object('package_id', NEW.id, 'package_name', NEW.name, 'price', NEW.price),
      NEW.owner_admin_id
    FROM public.clients c
    JOIN public.user_profiles up ON up.id = c.user_id
    WHERE c.owner_admin_id = NEW.owner_admin_id
      AND c.user_id IS NOT NULL
      AND up.role IN ('client', 'user');
  END IF;
  RETURN COALESCE(NEW, OLD);
END;
$$;

-- 2. Support reply trigger referenced support_messages.channel_id (column does
--    not exist on this schema). Rewritten to use the message row directly.
CREATE OR REPLACE FUNCTION public.notify_support_reply()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
BEGIN
  IF NEW.sender_role = 'super_admin' THEN
    INSERT INTO public.notifications (user_id, title, body, type, data)
    VALUES (
      NEW.photographer_id,
      'Support Reply 💬',
      'You have a new reply from support.',
      'system',
      jsonb_build_object('supportMessageId', NEW.id)
    );
  END IF;
  RETURN NEW;
END;
$$;

-- ───────────────────────────────────────────────────────────────────
-- SECTION 4: DEMO DATA
-- ───────────────────────────────────────────────────────────────────

-- STEP 4a: Create auth user FIRST (satisfies user_profiles FK → auth.users)
-- Uses only core columns that exist across all Supabase versions.
INSERT INTO auth.users (
  id, instance_id, aud, role, email, encrypted_password,
  email_confirmed_at, created_at, updated_at,
  raw_app_meta_data, raw_user_meta_data
)
VALUES (
  'e0000000-0000-4000-8000-000000000001',
  '00000000-0000-0000-0000-000000000000',
  'authenticated',
  'authenticated',
  'demo@epixvisuals.com',
  crypt('DemoPhotographer2026!', gen_salt('bf')),
  now(), now(), now(),
  '{"provider":"email","providers":["email"]}',
  '{"role":"admin","name":"Demo Photographer"}'
)
ON CONFLICT DO NOTHING;

-- Also ensure auth.identities row exists (required for some Supabase flows)
INSERT INTO auth.identities (
  id, user_id, provider_id, identity_data, provider,
  last_sign_in_at, created_at, updated_at
)
VALUES (
  'e0000000-0000-4000-8000-000000000001',
  'e0000000-0000-4000-8000-000000000001',
  'e0000000-0000-4000-8000-000000000001',
  '{"sub":"e0000000-0000-4000-8000-000000000001","email":"demo@epixvisuals.com","email_verified":true,"role":"admin"}',
  'email',
  now(), now(), now()
)
ON CONFLICT DO NOTHING;

-- STEP 4b: Demo admin profile (now the FK is satisfied)
INSERT INTO public.user_profiles (id, role, name, phone, email)
VALUES (
  'e0000000-0000-4000-8000-000000000001',
  'admin',
  'Demo Photographer',
  '+254700000001',
  'demo@epixvisuals.com'
)
ON CONFLICT DO NOTHING;

-- STEP 4c: Demo clients
INSERT INTO public.clients (id, owner_admin_id, name, phone, email, total_paid)
VALUES
  ('c0000000-0000-4000-8000-000000000001', 'e0000000-0000-4000-8000-000000000001', 'Alice Wanjiku', '+254711111111', 'alice@example.com', 15000),
  ('c0000000-0000-4000-8000-000000000002', 'e0000000-0000-4000-8000-000000000001', 'Brian Ochieng', '+254722222222', 'brian@example.com', 8500),
  ('c0000000-0000-4000-8000-000000000003', 'e0000000-0000-4000-8000-000000000001', 'Cynthia Njeri', '+254733333333', 'cynthia@example.com', 22000),
  ('c0000000-0000-4000-8000-000000000004', 'e0000000-0000-4000-8000-000000000001', 'David Kiprop', '+254744444444', 'david@example.com', 5000),
  ('c0000000-0000-4000-8000-000000000005', 'e0000000-0000-4000-8000-000000000001', 'Esther Amina', '+254755555555', 'esther@example.com', 12000)
ON CONFLICT DO NOTHING;

-- STEP 4d: Ensure packages has all needed columns
ALTER TABLE public.packages
  ADD COLUMN IF NOT EXISTS description text,
  ADD COLUMN IF NOT EXISTS detailed_description text,
  ADD COLUMN IF NOT EXISTS is_popular boolean NOT NULL DEFAULT false,
  ADD COLUMN IF NOT EXISTS cover_image_url text;

-- Demo packages (no 'category' column exists in this schema)
INSERT INTO public.packages (id, owner_admin_id, name, price, sms_included, storage_limit_gb, features, is_active, description, is_popular)
VALUES
  ('a0000000-0000-4000-8000-000000000001', 'e0000000-0000-4000-8000-000000000001', 'Wedding Essential', 25000, 100, 10, '["Full day coverage","200 edited photos","Online gallery","USB drive"]', true, 'Perfect for intimate weddings', false),
  ('a0000000-0000-4000-8000-000000000002', 'e0000000-0000-4000-8000-000000000001', 'Wedding Premium', 50000, 200, 25, '["Two photographers","500 edited photos","Online gallery","USB drive","Drone shots","Same day highlights"]', true, 'Our most popular wedding package', true),
  ('a0000000-0000-4000-8000-000000000003', 'e0000000-0000-4000-8000-000000000001', 'Portrait Session', 8000, 50, 5, '["1 hour session","30 edited photos","Online gallery"]', true, 'Individual or couple portraits', false),
  ('a0000000-0000-4000-8000-000000000004', 'e0000000-0000-4000-8000-000000000001', 'Corporate Event', 15000, 75, 10, '["4 hour coverage","100 edited photos","Online gallery","Commercial license"]', true, 'Business events and conferences', false),
  ('a0000000-0000-4000-8000-000000000005', 'e0000000-0000-4000-8000-000000000001', 'Maternity Glow', 12000, 60, 8, '["1.5 hour session","40 edited photos","Online gallery","Partner included"]', true, 'Beautiful maternity memories', false)
ON CONFLICT DO NOTHING;

-- STEP 4e: Demo bookings
INSERT INTO public.bookings (id, owner_admin_id, client_id, user_id, package_id, date, time, location, status, notes)
VALUES
  ('b0000000-0000-4000-8000-000000000001', 'e0000000-0000-4000-8000-000000000001', 'c0000000-0000-4000-8000-000000000001', 'e0000000-0000-4000-8000-000000000001', 'a0000000-0000-4000-8000-000000000002', '2026-01-15', '10:00', 'Karen Country Lodge', 'confirmed', 'Outdoor ceremony, golden hour shots'),
  ('b0000000-0000-4000-8000-000000000002', 'e0000000-0000-4000-8000-000000000001', 'c0000000-0000-4000-8000-000000000002', 'e0000000-0000-4000-8000-000000000001', 'a0000000-0000-4000-8000-000000000003', '2026-01-20', '14:00', 'Studio, Westlands', 'booked', 'Corporate headshots'),
  ('b0000000-0000-4000-8000-000000000003', 'e0000000-0000-4000-8000-000000000001', 'c0000000-0000-4000-8000-000000000003', 'e0000000-0000-4000-8000-000000000001', 'a0000000-0000-4000-8000-000000000005', '2026-02-01', '09:00', 'Uhuru Gardens', 'confirmed', 'Maternity shoot, sunset timing'),
  ('b0000000-0000-4000-8000-000000000004', 'e0000000-0000-4000-8000-000000000001', 'c0000000-0000-4000-8000-000000000004', 'e0000000-0000-4000-8000-000000000001', 'a0000000-0000-4000-8000-000000000004', '2026-01-25', '08:00', 'KICC', 'booked', 'Annual tech conference'),
  ('b0000000-0000-4000-8000-000000000005', 'e0000000-0000-4000-8000-000000000001', 'c0000000-0000-4000-8000-000000000005', 'e0000000-0000-4000-8000-000000000001', 'a0000000-0000-4000-8000-000000000001', '2026-03-10', '11:00', 'Mombasa Beach Resort', 'confirmed', 'Beach wedding, 200 guests')
ON CONFLICT DO NOTHING;

-- STEP 4f: Demo transactions
INSERT INTO public.transactions (id, owner_admin_id, client_id, phone_number, amount, status, mpesa_receipt_number, transaction_type, result_code)
VALUES
  ('d0000000-0000-4000-8000-000000000001', 'e0000000-0000-4000-8000-000000000001', 'c0000000-0000-4000-8000-000000000001', '+254711111111', 25000, 'success', 'SFL7KM9X21', 'stk_push', 0),
  ('d0000000-0000-4000-8000-000000000002', 'e0000000-0000-4000-8000-000000000001', 'c0000000-0000-4000-8000-000000000002', '+254722222222', 8000, 'success', 'SFL7KM9X22', 'stk_push', 0),
  ('d0000000-0000-4000-8000-000000000003', 'e0000000-0000-4000-8000-000000000001', 'c0000000-0000-4000-8000-000000000003', '+254733333333', 12000, 'success', 'SFL7KM9X23', 'stk_push', 0),
  ('d0000000-0000-4000-8000-000000000004', 'e0000000-0000-4000-8000-000000000001', 'c0000000-0000-4000-8000-000000000004', '+254744444444', 5000, 'pending', NULL, 'stk_push', NULL),
  ('d0000000-0000-4000-8000-000000000005', 'e0000000-0000-4000-8000-000000000001', 'c0000000-0000-4000-8000-000000000005', '+254755555555', 15000, 'success', 'SFL7KM9X25', 'stk_push', 0),
  ('d0000000-0000-4000-8000-000000000006', 'e0000000-0000-4000-8000-000000000001', 'c0000000-0000-4000-8000-000000000001', '+254711111111', 50000, 'success', 'SFL7KM9X26', 'stk_push', 0),
  ('d0000000-0000-4000-8000-000000000007', 'e0000000-0000-4000-8000-000000000001', 'c0000000-0000-4000-8000-000000000003', '+254733333333', 8000, 'failed', NULL, 'stk_push', 1032),
  ('d0000000-0000-4000-8000-000000000008', 'e0000000-0000-4000-8000-000000000001', 'c0000000-0000-4000-8000-000000000005', '+254755555555', 22000, 'success', 'SFL7KM9X28', 'stk_push', 0)
ON CONFLICT DO NOTHING;

-- STEP 4g: Demo reviews
INSERT INTO public.reviews (id, owner_admin_id, photographer_id, client_id, gallery_id, rating, review_text, status)
VALUES
  ('f0000000-0000-4000-8000-000000000001', 'e0000000-0000-4000-8000-000000000001', 'e0000000-0000-4000-8000-000000000001', 'c0000000-0000-4000-8000-000000000001', NULL, 5, 'Absolutely amazing work! The photos exceeded our expectations.', 'approved'),
  ('f0000000-0000-4000-8000-000000000002', 'e0000000-0000-4000-8000-000000000001', 'e0000000-0000-4000-8000-000000000001', 'c0000000-0000-4000-8000-000000000003', NULL, 5, 'Beautiful maternity shots, very professional!', 'approved'),
  ('f0000000-0000-4000-8000-000000000003', 'e0000000-0000-4000-8000-000000000001', 'e0000000-0000-4000-8000-000000000001', 'c0000000-0000-4000-8000-000000000005', NULL, 4, 'Great wedding coverage. Would recommend!', 'approved'),
  ('f0000000-0000-4000-8000-000000000004', 'e0000000-0000-4000-8000-000000000001', 'e0000000-0000-4000-8000-000000000001', 'c0000000-0000-4000-8000-000000000002', NULL, 5, 'Perfect corporate headshots, fast turnaround.', 'approved')
ON CONFLICT DO NOTHING;

-- STEP 4h: Demo BTS posts
INSERT INTO public.bts_posts (id, owner_admin_id, created_by, caption, content, image_url, visibility, media_url, media_type, expires_at, is_active)
VALUES
  ('a1000000-0000-4000-8000-000000000001', 'e0000000-0000-4000-8000-000000000001', 'e0000000-0000-4000-8000-000000000001', 'Behind the scenes at yesterday''s wedding shoot!', 'Behind the scenes at yesterday''s wedding shoot!', NULL, 'global', 'https://placehold.co/600x400', 'image', '2027-01-01T00:00:00Z', true),
  ('a1000000-0000-4000-8000-000000000002', 'e0000000-0000-4000-8000-000000000001', 'e0000000-0000-4000-8000-000000000001', 'New studio setup complete! Ready for portraits.', 'New studio setup complete! Ready for portraits.', NULL, 'global', 'https://placehold.co/600x400', 'image', '2027-01-01T00:00:00Z', true),
  ('a1000000-0000-4000-8000-000000000003', 'e0000000-0000-4000-8000-000000000001', 'e0000000-0000-4000-8000-000000000001', 'Golden hour magic at Karen Country Lodge', 'Golden hour magic at Karen Country Lodge', NULL, 'global', 'https://placehold.co/600x400', 'image', '2027-01-01T00:00:00Z', true)
ON CONFLICT DO NOTHING;

-- STEP 4i: Demo notifications
INSERT INTO public.notifications (id, user_id, owner_admin_id, type, title, body, read, is_read)
VALUES
  ('a2000000-0000-4000-8000-000000000001', 'e0000000-0000-4000-8000-000000000001', 'e0000000-0000-4000-8000-000000000001', 'booking', 'New Booking Request', 'Alice Wanjiku requested a booking for Jan 15', false, false),
  ('a2000000-0000-4000-8000-000000000002', 'e0000000-0000-4000-8000-000000000001', 'e0000000-0000-4000-8000-000000000001', 'payment', 'Payment Received', 'KES 25,000 received from Alice Wanjiku', false, false),
  ('a2000000-0000-4000-8000-000000000003', 'e0000000-0000-4000-8000-000000000001', 'e0000000-0000-4000-8000-000000000001', 'review', 'New Review', 'Brian Ochieng left a 5-star review', true, true)
ON CONFLICT DO NOTHING;

-- STEP 4j: Demo support messages
INSERT INTO public.support_messages (id, photographer_id, content, sender_role, is_read)
VALUES
  ('a3000000-0000-4000-8000-000000000001', 'e0000000-0000-4000-8000-000000000001', 'Hi, I need help setting up my payment gateway.', 'photographer', true),
  ('a3000000-0000-4000-8000-000000000002', 'e0000000-0000-4000-8000-000000000001', 'Hello! We can help with that. What M-Pesa type are you using?', 'super_admin', true),
  ('a3000000-0000-4000-8000-000000000003', 'e0000000-0000-4000-8000-000000000001', 'I have a Paybill number. How do I connect it?', 'photographer', false)
ON CONFLICT DO NOTHING;

-- STEP 4k: Demo SMS credit packages
-- (column is sms_count, not credits; guard against migration defaults already inserted)
INSERT INTO public.sms_credit_packages (id, name, sms_count, price, description, is_active)
SELECT v.id::uuid, v.name, v.sms_count, v.price::numeric, v.description, true
FROM (VALUES
  ('a4000000-0000-4000-8000-000000000001', 'Epix Starter', 50, 100::numeric, '50 SMS credits'),
  ('a4000000-0000-4000-8000-000000000002', 'Epix Growth', 200, 350::numeric, '200 SMS credits'),
  ('a4000000-0000-4000-8000-000000000003', 'Epix Business', 500, 750::numeric, '500 SMS credits'),
  ('a4000000-0000-4000-8000-000000000004', 'Epix Enterprise', 1500, 2000::numeric, '1500 SMS credits')
) AS v(id, name, sms_count, price, description)
WHERE NOT EXISTS (
  SELECT 1 FROM public.sms_credit_packages s WHERE s.name = v.name
);

-- Set demo admin's SMS credits
UPDATE public.user_profiles
SET sms_credits = 500
WHERE id = 'e0000000-0000-4000-8000-000000000001';

-- STEP 4l: Demo brand settings
-- (admin_id is UNIQUE — guard on it so a partial re-run can't 23505)
INSERT INTO public.brand_settings (id, admin_id, brand_name, studio_name, logo_url, primary_color, accent_color)
SELECT v.id::uuid, v.admin_id::uuid, v.brand_name, v.studio_name, NULL::text, v.primary_color, v.accent_color
FROM (VALUES
  ('a5000000-0000-4000-8000-000000000001', 'e0000000-0000-4000-8000-000000000001', 'Epix Visuals', 'Epix Visuals', '#1a1a2e', '#e94560')
) AS v(id, admin_id, brand_name, studio_name, primary_color, accent_color)
WHERE NOT EXISTS (
  SELECT 1 FROM public.brand_settings b WHERE b.admin_id = v.admin_id::uuid
);

-- STEP 4m: Demo payment gateway
INSERT INTO public.payment_gateways (id, admin_id, shortcode, business_name, is_active)
VALUES (
  'a6000000-0000-4000-8000-000000000001',
  'e0000000-0000-4000-8000-000000000001',
  '174379',
  'EPIX VISUALS',
  true
)
ON CONFLICT DO NOTHING;

-- STEP 4n: Demo platform settings
INSERT INTO public.platform_settings (key, value)
VALUES
  ('platform_whatsapp_number', '+254700000000'),
  ('platform_app_android_link', 'https://play.google.com/store/apps/details?id=com.epix.visuals'),
  ('platform_app_ios_link', 'https://apps.apple.com/app/epix-visuals/id123456789'),
  ('ussd_prefix', '*384*'),
  ('ussd_enabled', 'false')
ON CONFLICT DO NOTHING;

-- STEP 4o: Demo storage tiers
-- Real schema (split-apps/user-app migration): name, storage_mb, price_kes, display_order
INSERT INTO public.storage_tiers (id, name, storage_mb, price_kes, display_order, is_active)
VALUES
  ('ab000000-0000-4000-8000-000000000001', 'Basic', 51200, 500, 1, true),
  ('ab000000-0000-4000-8000-000000000002', 'Standard', 204800, 1500, 2, true),
  ('ab000000-0000-4000-8000-000000000003', 'Premium', 512000, 3000, 3, true),
  ('ab000000-0000-4000-8000-000000000004', 'Unlimited', 2048000, 8000, 4, true)
ON CONFLICT DO NOTHING;

-- STEP 4p: Demo social connections
INSERT INTO public.social_connections (id, photographer_id, platform, access_token, is_active)
VALUES
  ('a7000000-0000-4000-8000-000000000001', 'e0000000-0000-4000-8000-000000000001', 'instagram', NULL, false),
  ('a7000000-0000-4000-8000-000000000002', 'e0000000-0000-4000-8000-000000000001', 'facebook', NULL, false),
  ('a7000000-0000-4000-8000-000000000003', 'e0000000-0000-4000-8000-000000000001', 'twitter', NULL, false)
ON CONFLICT DO NOTHING;

-- STEP 4q: Demo announcements
INSERT INTO public.announcements (id, owner_admin_id, admin_id, created_by, title, description, content, is_active, expires_at)
VALUES
  ('a8000000-0000-4000-8000-000000000001', 'e0000000-0000-4000-8000-000000000001', 'e0000000-0000-4000-8000-000000000001', 'e0000000-0000-4000-8000-000000000001', 'New Year Promo!', '20% off all wedding packages booked in January', '20% off all wedding packages booked in January', true, '2027-01-31T23:59:59Z'),
  ('a8000000-0000-4000-8000-000000000002', 'e0000000-0000-4000-8000-000000000001', 'e0000000-0000-4000-8000-000000000001', 'e0000000-0000-4000-8000-000000000001', 'Studio Opening', 'New studio location now open in Westlands!', 'New studio location now open in Westlands!', true, '2027-06-30T23:59:59Z')
ON CONFLICT DO NOTHING;

-- STEP 4r: Demo galleries
INSERT INTO public.galleries (id, owner_admin_id, created_by_admin_id, client_id, name, access_code, is_paid, is_locked, price, shoot_type)
VALUES
  ('a9000000-0000-4000-8000-000000000001', 'e0000000-0000-4000-8000-000000000001', 'e0000000-0000-4000-8000-000000000001', 'c0000000-0000-4000-8000-000000000001', 'Wedding 2024', 'WED2024', true, false, 25000, 'Wedding'),
  ('a9000000-0000-4000-8000-000000000002', 'e0000000-0000-4000-8000-000000000001', 'e0000000-0000-4000-8000-000000000001', 'c0000000-0000-4000-8000-000000000002', 'Corporate Headshots', 'CORP001', true, false, 8000, 'Corporate'),
  ('a9000000-0000-4000-8000-000000000003', 'e0000000-0000-4000-8000-000000000001', 'e0000000-0000-4000-8000-000000000001', 'c0000000-0000-4000-8000-000000000003', 'Maternity Shoot', 'MAT2024', false, true, 12000, 'Maternity'),
  ('a9000000-0000-4000-8000-000000000004', 'e0000000-0000-4000-8000-000000000001', 'e0000000-0000-4000-8000-000000000001', 'c0000000-0000-4000-8000-000000000005', 'Beach Wedding', 'BEACH01', true, false, 25000, 'Wedding')
ON CONFLICT DO NOTHING;

-- STEP 4s: Demo SMS logs
INSERT INTO public.sms_logs (id, owner_admin_id, admin_id, client_id, phone_number, message, status, credits_used, cost)
VALUES
  ('aa000000-0000-4000-8000-000000000001', 'e0000000-0000-4000-8000-000000000001', 'e0000000-0000-4000-8000-000000000001', 'c0000000-0000-4000-8000-000000000001', '+254711111111', 'Your gallery is ready! Access code: WED2024', 'sent', 1, 0.80),
  ('aa000000-0000-4000-8000-000000000002', 'e0000000-0000-4000-8000-000000000001', 'e0000000-0000-4000-8000-000000000001', 'c0000000-0000-4000-8000-000000000002', '+254722222222', 'Payment received. Thank you!', 'sent', 1, 0.80),
  ('aa000000-0000-4000-8000-000000000003', 'e0000000-0000-4000-8000-000000000001', 'e0000000-0000-4000-8000-000000000001', 'c0000000-0000-4000-8000-000000000003', '+254733333333', 'Booking confirmed for Feb 1 at 9:00 AM', 'sent', 1, 0.80)
ON CONFLICT DO NOTHING;

-- ───────────────────────────────────────────────────────────────────
-- SECTION 5: FINAL VERIFICATION
-- ───────────────────────────────────────────────────────────────────

SELECT 'Tables created/verified:' AS info;
SELECT table_name FROM information_schema.tables
WHERE table_schema = 'public'
AND table_name IN ('clients','bookings','packages','transactions','reviews','bts_posts','announcements','notifications','support_messages','messages','user_profiles','galleries','brand_settings','admin_settings','receipt_settings','payment_gateways','platform_settings','sms_credit_packages','sms_logs','storage_tiers','social_connections')
ORDER BY table_name;

SELECT 'Demo data counts:' AS info;
SELECT 'auth.users' AS tbl, count(*) FROM auth.users WHERE id = 'e0000000-0000-4000-8000-000000000001'
UNION ALL SELECT 'user_profiles', count(*) FROM public.user_profiles WHERE id = 'e0000000-0000-4000-8000-000000000001'
UNION ALL SELECT 'clients', count(*) FROM public.clients WHERE owner_admin_id = 'e0000000-0000-4000-8000-000000000001'
UNION ALL SELECT 'bookings', count(*) FROM public.bookings WHERE owner_admin_id = 'e0000000-0000-4000-8000-000000000001'
UNION ALL SELECT 'packages', count(*) FROM public.packages WHERE owner_admin_id = 'e0000000-0000-4000-8000-000000000001'
UNION ALL SELECT 'transactions', count(*) FROM public.transactions WHERE owner_admin_id = 'e0000000-0000-4000-8000-000000000001'
UNION ALL SELECT 'reviews', count(*) FROM public.reviews WHERE owner_admin_id = 'e0000000-0000-4000-8000-000000000001'
UNION ALL SELECT 'galleries', count(*) FROM public.galleries WHERE owner_admin_id = 'e0000000-0000-4000-8000-000000000001';

SELECT 'Setup complete!' AS result;
