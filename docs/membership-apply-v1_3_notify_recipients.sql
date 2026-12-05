-- =============================================================================
-- PU — admin-managed recipients for new website Apply notifications (v1.3)
-- Target: TEST pu2 ONLY (ref vcugotjdsurpbntuxgcf, ap-southeast-2)
-- Do NOT apply this migration to LIVE (dopczkttxflbvlizctrl).
-- Depends on membership_apply_v1 (private.is_email, public.is_admin).
--
-- Admins can view / add / remove which addresses receive the new-application
-- email. Default seed is info@partnersunlimited.net. At least one recipient
-- must always remain. No Auth user is created. No email is sent by this SQL.
-- =============================================================================

CREATE TABLE IF NOT EXISTS private.application_notify_recipients (
  id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  email text NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  created_by uuid NULL,
  CONSTRAINT application_notify_recipients_email_format
    CHECK (private.is_email(email)),
  CONSTRAINT application_notify_recipients_email_lower
    CHECK (email = lower(email))
);

CREATE UNIQUE INDEX IF NOT EXISTS application_notify_recipients_email_uidx
  ON private.application_notify_recipients (email);

ALTER TABLE private.application_notify_recipients ENABLE ROW LEVEL SECURITY;

REVOKE ALL ON TABLE private.application_notify_recipients
  FROM PUBLIC, anon, authenticated;
GRANT SELECT, INSERT, DELETE ON TABLE private.application_notify_recipients
  TO service_role;

-- Seed the default recipient when the table is empty.
INSERT INTO private.application_notify_recipients (email)
SELECT 'info@partnersunlimited.net'
WHERE NOT EXISTS (SELECT 1 FROM private.application_notify_recipients);

-- ---------------------------------------------------------------------------
-- Admin list
-- ---------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.admin_list_application_notify_emails()
RETURNS TABLE (email text, created_at timestamptz)
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
BEGIN
  IF NOT public.is_admin() THEN
    RAISE EXCEPTION 'not authorized' USING ERRCODE = '42501';
  END IF;
  RETURN QUERY
    SELECT r.email, r.created_at
      FROM private.application_notify_recipients r
     ORDER BY r.email;
END;
$$;

-- ---------------------------------------------------------------------------
-- Admin add (trim, lower, validate, dedupe)
-- ---------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.admin_add_application_notify_email(p_email text)
RETURNS TABLE (email text, created_at timestamptz)
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_email text := lower(btrim(COALESCE(p_email, '')));
BEGIN
  IF NOT public.is_admin() THEN
    RAISE EXCEPTION 'not authorized' USING ERRCODE = '42501';
  END IF;
  IF v_email = '' OR NOT private.is_email(v_email) THEN
    RAISE EXCEPTION 'a valid email address is required' USING ERRCODE = '22023';
  END IF;
  IF EXISTS (
    SELECT 1 FROM private.application_notify_recipients r WHERE r.email = v_email
  ) THEN
    RAISE EXCEPTION 'that email is already on the list' USING ERRCODE = '23505';
  END IF;

  INSERT INTO private.application_notify_recipients (email, created_by)
  VALUES (v_email, auth.uid());

  RETURN QUERY
    SELECT r.email, r.created_at
      FROM private.application_notify_recipients r
     ORDER BY r.email;
END;
$$;

-- ---------------------------------------------------------------------------
-- Admin remove — refuses to delete the last address
-- ---------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.admin_remove_application_notify_email(p_email text)
RETURNS TABLE (email text, created_at timestamptz)
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_email text := lower(btrim(COALESCE(p_email, '')));
  v_count int;
BEGIN
  IF NOT public.is_admin() THEN
    RAISE EXCEPTION 'not authorized' USING ERRCODE = '42501';
  END IF;
  IF v_email = '' OR NOT private.is_email(v_email) THEN
    RAISE EXCEPTION 'a valid email address is required' USING ERRCODE = '22023';
  END IF;

  SELECT count(*) INTO v_count FROM private.application_notify_recipients;
  IF v_count <= 1 THEN
    RAISE EXCEPTION 'at least one notification email is required'
      USING ERRCODE = 'P0001';
  END IF;

  DELETE FROM private.application_notify_recipients r
   WHERE r.email = v_email;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'email not found on the list' USING ERRCODE = 'P0002';
  END IF;

  RETURN QUERY
    SELECT r.email, r.created_at
      FROM private.application_notify_recipients r
     ORDER BY r.email;
END;
$$;

-- ---------------------------------------------------------------------------
-- Service-role list for the apply-membership Edge Function
-- ---------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.svc_list_application_notify_emails()
RETURNS text[]
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_emails text[];
BEGIN
  SELECT coalesce(array_agg(r.email ORDER BY r.email), ARRAY[]::text[])
    INTO v_emails
    FROM private.application_notify_recipients r;
  RETURN v_emails;
END;
$$;

REVOKE ALL ON FUNCTION public.admin_list_application_notify_emails() FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION public.admin_add_application_notify_email(text) FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION public.admin_remove_application_notify_email(text) FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION public.svc_list_application_notify_emails() FROM PUBLIC, anon, authenticated;

GRANT EXECUTE ON FUNCTION public.admin_list_application_notify_emails() TO authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.admin_add_application_notify_email(text) TO authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.admin_remove_application_notify_email(text) TO authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.svc_list_application_notify_emails() TO service_role;
