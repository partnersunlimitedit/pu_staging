-- =============================================================================
-- PU Data — admin review of website membership applications (v1.2)
-- Target: TEST pu2 ONLY (ref vcugotjdsurpbntuxgcf, ap-southeast-2)
-- Do NOT apply this migration to LIVE (dopczkttxflbvlizctrl).
-- Depends on membership_apply_v1 (and the v1.1 country-resolve fix).
--
-- Records an explicit approval or rejection so hidden members (status=pending
-- via Hide) are not mixed with new website applications in the Applications
-- queue. No Auth user is created. No email is sent.
-- =============================================================================

ALTER TABLE public.members
  ADD COLUMN IF NOT EXISTS application_decision text,
  ADD COLUMN IF NOT EXISTS application_decided_at timestamptz;

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint
    WHERE conname = 'members_application_decision_check'
      AND conrelid = 'public.members'::regclass
  ) THEN
    ALTER TABLE public.members
      ADD CONSTRAINT members_application_decision_check
      CHECK (application_decision IS NULL OR application_decision IN ('approved', 'rejected'));
  END IF;
END $$;

REVOKE ALL (application_decision, application_decided_at)
  ON public.members FROM PUBLIC, anon, authenticated;

CREATE OR REPLACE FUNCTION public.admin_review_application(
  p_member_id bigint,
  p_decision text,
  p_note text DEFAULT NULL
)
RETURNS public.members
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  r public.members;
  v_decision text := lower(btrim(COALESCE(p_decision, '')));
  v_note text := NULLIF(btrim(COALESCE(p_note, '')), '');
  v_stamp text;
  v_notes text;
  v_line text;
BEGIN
  IF NOT public.is_admin() THEN
    RAISE EXCEPTION 'not authorized' USING ERRCODE = '42501';
  END IF;
  IF p_member_id IS NULL OR v_decision NOT IN ('approved', 'rejected') THEN
    RAISE EXCEPTION 'p_member_id and a decision of approved or rejected are required'
      USING ERRCODE = '22023';
  END IF;
  IF v_note IS NOT NULL THEN
    v_note := left(v_note, 1000);
  END IF;

  SELECT m.* INTO r
    FROM public.members m
   WHERE m.id = p_member_id
   FOR UPDATE;

  IF r.id IS NULL THEN
    RAISE EXCEPTION 'member not found' USING ERRCODE = 'P0002';
  END IF;
  IF r.application_source IS DISTINCT FROM 'website_apply' THEN
    RAISE EXCEPTION 'not a website application' USING ERRCODE = '22023';
  END IF;
  IF r.application_decision IS NOT NULL THEN
    RAISE EXCEPTION 'application already %', r.application_decision
      USING ERRCODE = 'PU003';
  END IF;
  IF r.status IS DISTINCT FROM 'pending' THEN
    RAISE EXCEPTION 'application is not awaiting review' USING ERRCODE = '22023';
  END IF;

  v_stamp := to_char(timezone('Asia/Hong_Kong', now()), 'FMDay, DD FMMonth YYYY, HH24:MI')
             || ' (Asia/Hong_Kong)';
  IF v_decision = 'approved' THEN
    v_line := 'Application approved ' || v_stamp || ' via the Applications page.';
  ELSE
    v_line := 'Application rejected ' || v_stamp || ' via the Applications page.';
  END IF;
  IF v_note IS NOT NULL THEN
    v_line := v_line || ' Reason: ' || v_note;
  END IF;

  v_notes := COALESCE(r.notes, '');
  IF v_notes <> '' THEN
    v_notes := v_notes || E'\n\n';
  END IF;
  v_notes := v_notes || v_line;
  IF length(v_notes) > 4000 THEN
    v_notes := left(v_notes, 3990) || '…';
  END IF;

  UPDATE public.members m
     SET status = CASE WHEN v_decision = 'approved' THEN 'active' ELSE 'removed' END,
         application_decision = v_decision,
         application_decided_at = now(),
         notes = v_notes,
         updated_at = now()
   WHERE m.id = p_member_id
   RETURNING * INTO r;

  RETURN r;
END;
$$;

REVOKE ALL ON FUNCTION public.admin_review_application(bigint, text, text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.admin_review_application(bigint, text, text) TO authenticated, service_role;
