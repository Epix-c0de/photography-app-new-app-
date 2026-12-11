-- Authenticated users may update their own profile, but only trusted
-- server-side operations may change the account role.
CREATE OR REPLACE FUNCTION public.prevent_user_profile_role_change()
RETURNS trigger
LANGUAGE plpgsql
SET search_path = public, pg_temp
AS $$
BEGIN
  IF auth.uid() IS NOT NULL
     AND NEW.role IS DISTINCT FROM COALESCE(OLD.role, 'client') THEN
    RAISE EXCEPTION 'Profile role changes require a trusted server operation'
      USING ERRCODE = '42501';
  END IF;

  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS prevent_user_profile_role_change ON public.user_profiles;
CREATE TRIGGER prevent_user_profile_role_change
  BEFORE INSERT OR UPDATE OF role ON public.user_profiles
  FOR EACH ROW
  EXECUTE FUNCTION public.prevent_user_profile_role_change();

CREATE OR REPLACE FUNCTION public.notify_package_update()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
BEGIN
  IF TG_OP = 'INSERT'
     OR (TG_OP = 'UPDATE' AND OLD.is_active IS DISTINCT FROM NEW.is_active AND NEW.is_active = true) THEN
    INSERT INTO public.notifications (user_id, title, message, type, data, owner_admin_id)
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
