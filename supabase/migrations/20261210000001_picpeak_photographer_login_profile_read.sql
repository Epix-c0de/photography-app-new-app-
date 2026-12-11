-- The PicPeak login exchange verifies a Supabase user's photographer role
-- server-side. Grant only the profile columns it needs to the backend role.
-- Do not grant this access to anon or authenticated clients.
GRANT SELECT (id, email, role)
  ON TABLE public.user_profiles
  TO service_role;
