-- =============================================================================
-- PU Data — public membership Apply form (v1)
-- Target: TEST pu2 ONLY (ref vcugotjdsurpbntuxgcf, ap-southeast-2)
-- Do NOT apply this migration to LIVE (dopczkttxflbvlizctrl).
-- Repos: TEST site partnersunlimitedit/pu_staging
--
-- Public applicants have no login. The browser calls the apply-membership Edge
-- Function (anon key, verify_jwt=false). That function uses the service role
-- to call the svc_* functions below. Those functions are revoked from anon
-- and authenticated, so the public cannot insert members or set status=active
-- by calling PostgREST directly.
--
-- On submit: one Pending members row is created (never Active). The company
-- does not appear in the public directory (policy is status = 'active' only).
-- No Auth user is created. Admins review the submission on the existing
-- member detail page, then use the existing Approve and Invite login actions.
-- =============================================================================

CREATE SCHEMA IF NOT EXISTS private;

-- -----------------------------------------------------------------------------
-- 1) Country → continent map (same names as the public Apply form)
-- -----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS private.country_continents (
  country   text PRIMARY KEY,
  continent text NOT NULL,
  CONSTRAINT country_continents_continent_check
    CHECK (continent = ANY (ARRAY[
      'Asia','Oceania','Europe','Middle East','Africa',
      'North America','Central America','South America'
    ]))
);

CREATE TABLE IF NOT EXISTS private.country_aliases (
  alias_norm text PRIMARY KEY,
  country    text NOT NULL REFERENCES private.country_continents(country)
);

TRUNCATE private.country_aliases, private.country_continents;

INSERT INTO private.country_continents (country, continent) VALUES
  ('Algeria', 'Africa'),
  ('Angola', 'Africa'),
  ('Benin', 'Africa'),
  ('Botswana', 'Africa'),
  ('Burkina Faso', 'Africa'),
  ('Burundi', 'Africa'),
  ('Cameroon', 'Africa'),
  ('Cape Verde', 'Africa'),
  ('Central African Republic', 'Africa'),
  ('Chad', 'Africa'),
  ('Comoros', 'Africa'),
  ('Congo', 'Africa'),
  ('Côte d''Ivoire', 'Africa'),
  ('Democratic Republic of the Congo', 'Africa'),
  ('Djibouti', 'Africa'),
  ('Egypt', 'Africa'),
  ('Equatorial Guinea', 'Africa'),
  ('Eritrea', 'Africa'),
  ('Eswatini', 'Africa'),
  ('Ethiopia', 'Africa'),
  ('Gabon', 'Africa'),
  ('Gambia', 'Africa'),
  ('Ghana', 'Africa'),
  ('Guinea', 'Africa'),
  ('Guinea-Bissau', 'Africa'),
  ('Kenya', 'Africa'),
  ('Lesotho', 'Africa'),
  ('Liberia', 'Africa'),
  ('Libya', 'Africa'),
  ('Madagascar', 'Africa'),
  ('Malawi', 'Africa'),
  ('Mali', 'Africa'),
  ('Mauritania', 'Africa'),
  ('Mauritius', 'Africa'),
  ('Morocco', 'Africa'),
  ('Mozambique', 'Africa'),
  ('Namibia', 'Africa'),
  ('Niger', 'Africa'),
  ('Nigeria', 'Africa'),
  ('Rwanda', 'Africa'),
  ('Sao Tome and Principe', 'Africa'),
  ('Senegal', 'Africa'),
  ('Seychelles', 'Africa'),
  ('Sierra Leone', 'Africa'),
  ('Somalia', 'Africa'),
  ('South Africa', 'Africa'),
  ('South Sudan', 'Africa'),
  ('Sudan', 'Africa'),
  ('Tanzania', 'Africa'),
  ('Togo', 'Africa'),
  ('Tunisia', 'Africa'),
  ('Uganda', 'Africa'),
  ('Zambia', 'Africa'),
  ('Zimbabwe', 'Africa'),
  ('Afghanistan', 'Asia'),
  ('Armenia', 'Asia'),
  ('Azerbaijan', 'Asia'),
  ('Bangladesh', 'Asia'),
  ('Bhutan', 'Asia'),
  ('Brunei', 'Asia'),
  ('Cambodia', 'Asia'),
  ('China', 'Asia'),
  ('Georgia', 'Asia'),
  ('Hong Kong', 'Asia'),
  ('India', 'Asia'),
  ('Indonesia', 'Asia'),
  ('Japan', 'Asia'),
  ('Kazakhstan', 'Asia'),
  ('Korea', 'Asia'),
  ('Kyrgyzstan', 'Asia'),
  ('Laos', 'Asia'),
  ('Macau', 'Asia'),
  ('Malaysia', 'Asia'),
  ('Maldives', 'Asia'),
  ('Mongolia', 'Asia'),
  ('Myanmar', 'Asia'),
  ('Nepal', 'Asia'),
  ('North Korea', 'Asia'),
  ('Pakistan', 'Asia'),
  ('Philippines', 'Asia'),
  ('Singapore', 'Asia'),
  ('Sri Lanka', 'Asia'),
  ('Taiwan', 'Asia'),
  ('Tajikistan', 'Asia'),
  ('Thailand', 'Asia'),
  ('Timor-Leste', 'Asia'),
  ('Turkmenistan', 'Asia'),
  ('Uzbekistan', 'Asia'),
  ('Vietnam', 'Asia'),
  ('Bahamas', 'Central America'),
  ('Barbados', 'Central America'),
  ('Belize', 'Central America'),
  ('Costa Rica', 'Central America'),
  ('Cuba', 'Central America'),
  ('Dominican Republic', 'Central America'),
  ('El Salvador', 'Central America'),
  ('Guatemala', 'Central America'),
  ('Haiti', 'Central America'),
  ('Honduras', 'Central America'),
  ('Jamaica', 'Central America'),
  ('Nicaragua', 'Central America'),
  ('Panama', 'Central America'),
  ('Puerto Rico', 'Central America'),
  ('Trinidad and Tobago', 'Central America'),
  ('Albania', 'Europe'),
  ('Andorra', 'Europe'),
  ('Austria', 'Europe'),
  ('Belarus', 'Europe'),
  ('Belgium', 'Europe'),
  ('Bosnia and Herzegovina', 'Europe'),
  ('Bulgaria', 'Europe'),
  ('Croatia', 'Europe'),
  ('Cyprus', 'Europe'),
  ('Czech Republic', 'Europe'),
  ('Denmark', 'Europe'),
  ('Estonia', 'Europe'),
  ('Finland', 'Europe'),
  ('France', 'Europe'),
  ('Germany', 'Europe'),
  ('Greece', 'Europe'),
  ('Hungary', 'Europe'),
  ('Iceland', 'Europe'),
  ('Ireland', 'Europe'),
  ('Italy', 'Europe'),
  ('Kosovo', 'Europe'),
  ('Latvia', 'Europe'),
  ('Liechtenstein', 'Europe'),
  ('Lithuania', 'Europe'),
  ('Luxembourg', 'Europe'),
  ('Malta', 'Europe'),
  ('Moldova', 'Europe'),
  ('Monaco', 'Europe'),
  ('Montenegro', 'Europe'),
  ('Netherlands', 'Europe'),
  ('North Macedonia', 'Europe'),
  ('Northern Ireland', 'Europe'),
  ('Norway', 'Europe'),
  ('Poland', 'Europe'),
  ('Portugal', 'Europe'),
  ('Romania', 'Europe'),
  ('Russia', 'Europe'),
  ('San Marino', 'Europe'),
  ('Serbia', 'Europe'),
  ('Slovakia', 'Europe'),
  ('Slovenia', 'Europe'),
  ('Spain', 'Europe'),
  ('Sweden', 'Europe'),
  ('Switzerland', 'Europe'),
  ('Turkiye', 'Europe'),
  ('Ukraine', 'Europe'),
  ('United Kingdom', 'Europe'),
  ('Vatican City', 'Europe'),
  ('Bahrain', 'Middle East'),
  ('Iran', 'Middle East'),
  ('Iraq', 'Middle East'),
  ('Israel', 'Middle East'),
  ('Jordan', 'Middle East'),
  ('Kuwait', 'Middle East'),
  ('Lebanon', 'Middle East'),
  ('Oman', 'Middle East'),
  ('Palestine', 'Middle East'),
  ('Qatar', 'Middle East'),
  ('Saudi Arabia', 'Middle East'),
  ('Syria', 'Middle East'),
  ('UAE', 'Middle East'),
  ('Yemen', 'Middle East'),
  ('Bermuda', 'North America'),
  ('Canada', 'North America'),
  ('Greenland', 'North America'),
  ('Mexico', 'North America'),
  ('United States', 'North America'),
  ('Australia', 'Oceania'),
  ('Fiji', 'Oceania'),
  ('French Polynesia', 'Oceania'),
  ('Guam', 'Oceania'),
  ('New Caledonia', 'Oceania'),
  ('New Zealand', 'Oceania'),
  ('Papua New Guinea', 'Oceania'),
  ('Samoa', 'Oceania'),
  ('Solomon Islands', 'Oceania'),
  ('Tonga', 'Oceania'),
  ('Vanuatu', 'Oceania'),
  ('Argentina', 'South America'),
  ('Bolivia', 'South America'),
  ('Brazil', 'South America'),
  ('Chile', 'South America'),
  ('Colombia', 'South America'),
  ('Ecuador', 'South America'),
  ('Guyana', 'South America'),
  ('Paraguay', 'South America'),
  ('Peru', 'South America'),
  ('Suriname', 'South America'),
  ('Uruguay', 'South America'),
  ('Venezuela', 'South America');

INSERT INTO private.country_aliases (alias_norm, country) VALUES
  ('america', 'United States'),
  ('brasil', 'Brazil'),
  ('britain', 'United Kingdom'),
  ('burma', 'Myanmar'),
  ('congo, democratic republic of the', 'Democratic Republic of the Congo'),
  ('congo, republic of the', 'Congo'),
  ('cote d''ivoire', 'Côte d''Ivoire'),
  ('cote divoire', 'Côte d''Ivoire'),
  ('cote d’ivoire', 'Côte d''Ivoire'),
  ('czech', 'Czech Republic'),
  ('czechia', 'Czech Republic'),
  ('democratic people''s republic of korea', 'North Korea'),
  ('dprk', 'North Korea'),
  ('drc', 'Democratic Republic of the Congo'),
  ('east timor', 'Timor-Leste'),
  ('england', 'United Kingdom'),
  ('great britain', 'United Kingdom'),
  ('hk', 'Hong Kong'),
  ('holland', 'Netherlands'),
  ('hong kong sar', 'Hong Kong'),
  ('hong kong, china', 'Hong Kong'),
  ('ivory coast', 'Côte d''Ivoire'),
  ('kampuchea', 'Cambodia'),
  ('kingdom of saudi arabia', 'Saudi Arabia'),
  ('korea, north', 'North Korea'),
  ('korea, republic of', 'Korea'),
  ('korea, south', 'Korea'),
  ('ksa', 'Saudi Arabia'),
  ('macao', 'Macau'),
  ('macao sar', 'Macau'),
  ('macau sar', 'Macau'),
  ('macedonia', 'North Macedonia'),
  ('mainland china', 'China'),
  ('p.r. china', 'China'),
  ('people''s republic of china', 'China'),
  ('pr china', 'China'),
  ('prc', 'China'),
  ('republic of china', 'Taiwan'),
  ('republic of ireland', 'Ireland'),
  ('republic of korea', 'Korea'),
  ('republic of the congo', 'Congo'),
  ('roc', 'Taiwan'),
  ('rok', 'Korea'),
  ('russia federation', 'Russia'),
  ('russian federation', 'Russia'),
  ('scotland', 'United Kingdom'),
  ('south korea', 'Korea'),
  ('swaziland', 'Eswatini'),
  ('taiwan, china', 'Taiwan'),
  ('the netherlands', 'Netherlands'),
  ('the united arab emirates', 'UAE'),
  ('turkey', 'Turkiye'),
  ('türkiye', 'Turkiye'),
  ('u.a.e.', 'UAE'),
  ('u.k.', 'United Kingdom'),
  ('u.s.', 'United States'),
  ('u.s.a', 'United States'),
  ('u.s.a.', 'United States'),
  ('uae', 'UAE'),
  ('uk', 'United Kingdom'),
  ('united arab emirates', 'UAE'),
  ('united states of america', 'United States'),
  ('us', 'United States'),
  ('usa', 'United States'),
  ('usa.', 'United States'),
  ('viet nam', 'Vietnam'),
  ('viet-nam', 'Vietnam'),
  ('wales', 'United Kingdom');

REVOKE ALL ON TABLE private.country_continents FROM PUBLIC, anon, authenticated;
REVOKE ALL ON TABLE private.country_aliases FROM PUBLIC, anon, authenticated;
GRANT SELECT ON TABLE private.country_continents TO service_role;
GRANT SELECT ON TABLE private.country_aliases TO service_role;

-- -----------------------------------------------------------------------------
-- 2) Apply rate-limit log and one-time upload tokens (not in the Data API)
-- -----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS private.membership_apply_events (
  id          bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  created_at  timestamptz NOT NULL DEFAULT now(),
  ip          inet,
  email_norm  text,
  action      text NOT NULL,
  member_id   bigint,
  outcome     text NOT NULL
);

CREATE INDEX IF NOT EXISTS membership_apply_events_created_idx
  ON private.membership_apply_events (created_at);
CREATE INDEX IF NOT EXISTS membership_apply_events_ip_idx
  ON private.membership_apply_events (ip, created_at);
CREATE INDEX IF NOT EXISTS membership_apply_events_email_idx
  ON private.membership_apply_events (email_norm, created_at);

CREATE TABLE IF NOT EXISTS private.membership_apply_uploads (
  member_id   bigint PRIMARY KEY REFERENCES public.members(id) ON DELETE CASCADE,
  token_hash  text NOT NULL,
  expires_at  timestamptz NOT NULL,
  created_at  timestamptz NOT NULL DEFAULT now()
);

ALTER TABLE private.membership_apply_events ENABLE ROW LEVEL SECURITY;
ALTER TABLE private.membership_apply_uploads ENABLE ROW LEVEL SECURITY;
-- No policies: only service_role / postgres (bypassrls) can read or write.

REVOKE ALL ON TABLE private.membership_apply_events FROM PUBLIC, anon, authenticated;
REVOKE ALL ON TABLE private.membership_apply_uploads FROM PUBLIC, anon, authenticated;
GRANT ALL ON TABLE private.membership_apply_events TO service_role;
GRANT ALL ON TABLE private.membership_apply_uploads TO service_role;

-- -----------------------------------------------------------------------------
-- 3) Members: application columns. Never grant these to anon/authenticated.
--    Admin RPCs are SECURITY DEFINER and return the full members row.
-- -----------------------------------------------------------------------------
ALTER TABLE public.members
  ADD COLUMN IF NOT EXISTS application_received_at timestamptz,
  ADD COLUMN IF NOT EXISTS application_source text,
  ADD COLUMN IF NOT EXISTS application_payload jsonb;

REVOKE ALL (
  application_received_at,
  application_source,
  application_payload
) ON public.members FROM PUBLIC, anon, authenticated;

-- -----------------------------------------------------------------------------
-- 4) Private storage bucket for logos and licence files (TEST only)
-- -----------------------------------------------------------------------------
INSERT INTO storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
VALUES (
  'membership-applications',
  'membership-applications',
  false,
  10485760,
  ARRAY[
    'image/jpeg',
    'image/png',
    'image/webp',
    'image/gif',
    'application/pdf'
  ]
)
ON CONFLICT (id) DO UPDATE
  SET public = false,
      file_size_limit = 10485760,
      allowed_mime_types = EXCLUDED.allowed_mime_types;

DROP POLICY IF EXISTS "Admins can read membership application files" ON storage.objects;
CREATE POLICY "Admins can read membership application files"
  ON storage.objects
  FOR SELECT
  TO authenticated
  USING (bucket_id = 'membership-applications' AND public.is_admin());

-- No INSERT/UPDATE/DELETE policies for anon or authenticated. Uploads go
-- through the Edge Function (service_role bypasses storage RLS).

-- -----------------------------------------------------------------------------
-- 5) Helpers
-- -----------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION private.norm_space(p text)
RETURNS text
LANGUAGE sql
IMMUTABLE
SET search_path = ''
AS $$
  SELECT NULLIF(btrim(regexp_replace(COALESCE(p, ''), '\s+', ' ', 'g')), '');
$$;

CREATE OR REPLACE FUNCTION private.is_email(p text)
RETURNS boolean
LANGUAGE sql
IMMUTABLE
SET search_path = ''
AS $$
  SELECT p IS NOT NULL
     AND length(p) <= 254
     AND p ~ '^[^@\s]+@[^@\s]+\.[^@\s]+$';
$$;

CREATE OR REPLACE FUNCTION private.resolve_country(p_country text, OUT country text, OUT continent text)
LANGUAGE plpgsql
STABLE
SET search_path = ''
AS $$
DECLARE
  v_raw text := private.norm_space(p_country);
  v_key text;
  v_country text;
  v_continent text;
BEGIN
  country := NULL;
  continent := NULL;
  IF v_raw IS NULL THEN
    RETURN;
  END IF;
  v_key := lower(v_raw);

  SELECT a.country INTO v_country
    FROM private.country_aliases a
   WHERE a.alias_norm = v_key;

  IF v_country IS NULL THEN
    SELECT c.country INTO v_country
      FROM private.country_continents c
     WHERE lower(c.country) = v_key;
  END IF;

  IF v_country IS NOT NULL THEN
    SELECT c.continent INTO v_continent
      FROM private.country_continents c
     WHERE c.country = v_country;
  END IF;

  country := v_country;
  continent := v_continent;
END;
$$;

CREATE OR REPLACE FUNCTION private.apply_fail(p_code text, p_message text)
RETURNS jsonb
LANGUAGE sql
IMMUTABLE
SET search_path = ''
AS $$
  SELECT jsonb_build_object('ok', false, 'code', p_code, 'message', p_message);
$$;

CREATE OR REPLACE FUNCTION private.check_apply_rate(p_ip inet, p_email text)
RETURNS jsonb
LANGUAGE plpgsql
SET search_path = ''
AS $$
DECLARE
  v_ip_hour int;
  v_email_day int;
  v_global_hour int;
BEGIN
  SELECT count(*) INTO v_ip_hour
    FROM private.membership_apply_events e
   WHERE e.action = 'submit'
     AND e.outcome IN ('ok', 'duplicate')
     AND e.ip IS NOT DISTINCT FROM p_ip
     AND e.created_at > now() - interval '1 hour';

  IF p_ip IS NOT NULL AND v_ip_hour >= 8 THEN
    RETURN private.apply_fail('rate_limited', 'Too many applications from this network. Please try again later, or email info@partnersunlimited.net.');
  END IF;

  SELECT count(*) INTO v_email_day
    FROM private.membership_apply_events e
   WHERE e.action = 'submit'
     AND e.outcome IN ('ok', 'duplicate')
     AND e.email_norm = p_email
     AND e.created_at > now() - interval '1 day';

  IF p_email IS NOT NULL AND v_email_day >= 3 THEN
    RETURN private.apply_fail('rate_limited', 'Too many applications from this email address. Please try again later, or email info@partnersunlimited.net.');
  END IF;

  SELECT count(*) INTO v_global_hour
    FROM private.membership_apply_events e
   WHERE e.action = 'submit'
     AND e.outcome IN ('ok', 'duplicate')
     AND e.created_at > now() - interval '1 hour';

  IF v_global_hour >= 60 THEN
    RETURN private.apply_fail('rate_limited', 'The application form is busy right now. Please try again later, or email info@partnersunlimited.net.');
  END IF;

  RETURN jsonb_build_object('ok', true);
END;
$$;

CREATE OR REPLACE FUNCTION private.apply_obj_text(p jsonb, p_key text, p_max int)
RETURNS text
LANGUAGE sql
IMMUTABLE
SET search_path = ''
AS $$
  SELECT CASE
    WHEN p IS NULL OR p ->> p_key IS NULL THEN NULL
    ELSE left(private.norm_space(p ->> p_key), p_max)
  END;
$$;

CREATE OR REPLACE FUNCTION private.normalize_website(p text)
RETURNS text
LANGUAGE plpgsql
IMMUTABLE
SET search_path = ''
AS $$
DECLARE
  v text := private.norm_space(p);
BEGIN
  IF v IS NULL THEN
    RETURN NULL;
  END IF;
  IF v ~* '^(javascript|data|vbscript|file):' THEN
    RAISE EXCEPTION 'invalid website' USING ERRCODE = '22023';
  END IF;
  IF v !~* '^https?://' THEN
    v := 'https://' || v;
  END IF;
  IF length(v) > 300 THEN
    RAISE EXCEPTION 'invalid website' USING ERRCODE = '22023';
  END IF;
  RETURN v;
END;
$$;

REVOKE ALL ON FUNCTION private.norm_space(text) FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION private.is_email(text) FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION private.resolve_country(text) FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION private.apply_fail(text, text) FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION private.check_apply_rate(inet, text) FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION private.apply_obj_text(jsonb, text, int) FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION private.normalize_website(text) FROM PUBLIC, anon, authenticated;

-- -----------------------------------------------------------------------------
-- 6) Public apply path (service_role only)
-- -----------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.svc_apply_for_membership(
  p_payload jsonb,
  p_ip text DEFAULT NULL,
  p_user_agent text DEFAULT NULL
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_ip inet;
  v_company text;
  v_country_in text;
  v_resolved record;
  v_reg_address text;
  v_office_address text;
  v_reg_no text;
  v_website text;
  v_background text;
  v_year text;
  v_employees text;
  v_branches text;
  v_other_networks text;
  v_services text[];
  v_services_other text;
  v_licenses text[];
  v_licenses_other text;
  v_coord_name text;
  v_coord_title text;
  v_coord_mobile text;
  v_coord_email text;
  v_ref1 jsonb;
  v_ref2 jsonb;
  v_owner1 jsonb;
  v_owner2 jsonb;
  v_rep1 jsonb;
  v_rep2 jsonb;
  v_rate jsonb;
  v_existing public.members;
  v_member public.members;
  v_token text;
  v_token_hash text;
  v_expires timestamptz;
  v_address text;
  v_notes text;
  v_received text;
  v_payload jsonb;
  v_item text;
  v_allowed_services text[] := ARRAY[
    'Air','Ocean','Trucking','Warehousing','Customs Brokerage','Project'
  ];
  v_allowed_licenses text[] := ARRAY['FIATA','IATA'];
  v_svc text[];
  v_lic text[];
BEGIN
  BEGIN
    v_ip := NULLIF(btrim(COALESCE(p_ip, '')), '')::inet;
  EXCEPTION WHEN OTHERS THEN
    v_ip := NULL;
  END;

  IF p_payload IS NULL OR jsonb_typeof(p_payload) <> 'object' THEN
    RETURN private.apply_fail('invalid', 'The application could not be read. Please try again.');
  END IF;

  -- Honeypot is handled in the Edge Function (pretend success, no insert).

  IF p_payload->>'agree_terms' IS DISTINCT FROM 'true'
     AND p_payload->'agree_terms' IS DISTINCT FROM 'true'::jsonb THEN
    RETURN private.apply_fail('invalid', 'Please confirm that you have read and agree to the Terms & Conditions.');
  END IF;
  IF p_payload->>'agree_declaration' IS DISTINCT FROM 'true'
     AND p_payload->'agree_declaration' IS DISTINCT FROM 'true'::jsonb THEN
    RETURN private.apply_fail('invalid', 'Please confirm the applicant declaration.');
  END IF;

  v_company := private.apply_obj_text(p_payload, 'company_name', 200);
  v_country_in := private.apply_obj_text(p_payload, 'country', 120);
  SELECT * INTO v_resolved FROM private.resolve_country(v_country_in);

  v_reg_address := private.apply_obj_text(p_payload, 'registered_address', 500);
  v_office_address := private.apply_obj_text(p_payload, 'office_address', 500);
  v_reg_no := private.apply_obj_text(p_payload, 'registration_number', 120);
  BEGIN
    v_website := private.normalize_website(private.apply_obj_text(p_payload, 'website', 300));
  EXCEPTION WHEN OTHERS THEN
    RETURN private.apply_fail('invalid', 'Please enter a valid company website, or leave it blank.');
  END;
  v_background := private.apply_obj_text(p_payload, 'company_background', 5000);
  v_year := private.apply_obj_text(p_payload, 'year_established', 20);
  v_employees := private.apply_obj_text(p_payload, 'employee_count', 80);
  v_branches := private.apply_obj_text(p_payload, 'branch_offices', 1000);
  v_other_networks := private.apply_obj_text(p_payload, 'other_networks', 1000);
  v_services_other := private.apply_obj_text(p_payload, 'services_other', 300);
  v_licenses_other := private.apply_obj_text(p_payload, 'licenses_other', 300);

  v_coord_name := private.apply_obj_text(p_payload #> '{coordinator}', 'full_name', 200);
  v_coord_title := private.apply_obj_text(p_payload #> '{coordinator}', 'job_title', 200);
  v_coord_mobile := private.apply_obj_text(p_payload #> '{coordinator}', 'mobile', 100);
  v_coord_email := lower(COALESCE(private.apply_obj_text(p_payload #> '{coordinator}', 'email', 254), ''));
  v_coord_email := NULLIF(v_coord_email, '');

  v_ref1 := p_payload -> 'reference1';
  v_ref2 := p_payload -> 'reference2';
  v_owner1 := p_payload -> 'owner1';
  v_owner2 := p_payload -> 'owner2';
  v_rep1 := p_payload -> 'rep1';
  v_rep2 := p_payload -> 'rep2';

  IF v_company IS NULL THEN
    RETURN private.apply_fail('invalid', 'Registered Company Name is required.');
  END IF;
  IF v_resolved.country IS NULL OR v_resolved.continent IS NULL THEN
    RETURN private.apply_fail('invalid', 'Please choose a Country/Territory from the list, or email info@partnersunlimited.net.');
  END IF;
  IF v_reg_address IS NULL THEN
    RETURN private.apply_fail('invalid', 'Registered Business Address is required.');
  END IF;
  IF v_reg_no IS NULL THEN
    RETURN private.apply_fail('invalid', 'Company Registration Number is required.');
  END IF;
  IF v_coord_name IS NULL OR v_coord_title IS NULL OR v_coord_mobile IS NULL OR v_coord_email IS NULL THEN
    RETURN private.apply_fail('invalid', 'Primary Membership Coordinator name, job title, mobile / WhatsApp and business email are required.');
  END IF;
  IF NOT private.is_email(v_coord_email) THEN
    RETURN private.apply_fail('invalid', 'Please enter a valid business email for the Primary Membership Coordinator.');
  END IF;

  -- References: the Google Form asks for two overseas partners.
  IF private.apply_obj_text(v_ref1, 'company_name', 200) IS NULL
     OR private.apply_obj_text(v_ref1, 'country', 120) IS NULL
     OR private.apply_obj_text(v_ref1, 'contact_person', 200) IS NULL
     OR NOT private.is_email(lower(COALESCE(private.apply_obj_text(v_ref1, 'email', 254), ''))) THEN
    RETURN private.apply_fail('invalid', 'Please provide all details for Reference 1 (company name, country, contact person and business email).');
  END IF;
  IF private.apply_obj_text(v_ref2, 'company_name', 200) IS NULL
     OR private.apply_obj_text(v_ref2, 'country', 120) IS NULL
     OR private.apply_obj_text(v_ref2, 'contact_person', 200) IS NULL
     OR NOT private.is_email(lower(COALESCE(private.apply_obj_text(v_ref2, 'email', 254), ''))) THEN
    RETURN private.apply_fail('invalid', 'Please provide all details for Reference 2 (company name, country, contact person and business email).');
  END IF;

  IF private.apply_obj_text(v_owner1, 'name', 200) IS NULL
     OR private.apply_obj_text(v_owner1, 'contact', 300) IS NULL THEN
    RETURN private.apply_fail('invalid', 'Please provide Business Owner 1 name and contact number and email.');
  END IF;

  -- Optional additional emails, when present, must be valid.
  IF private.apply_obj_text(v_rep1, 'email', 254) IS NOT NULL
     AND NOT private.is_email(lower(private.apply_obj_text(v_rep1, 'email', 254))) THEN
    RETURN private.apply_fail('invalid', 'Please enter a valid email for Additional PU Representative 1, or leave it blank.');
  END IF;
  IF private.apply_obj_text(v_rep2, 'email', 254) IS NOT NULL
     AND NOT private.is_email(lower(private.apply_obj_text(v_rep2, 'email', 254))) THEN
    RETURN private.apply_fail('invalid', 'Please enter a valid email for Additional PU Representative 2, or leave it blank.');
  END IF;

  v_svc := ARRAY[]::text[];
  IF jsonb_typeof(p_payload -> 'services') = 'array' THEN
    FOR v_item IN SELECT jsonb_array_elements_text(p_payload -> 'services')
    LOOP
      v_item := private.norm_space(v_item);
      IF v_item = ANY (v_allowed_services) AND NOT (v_item = ANY (v_svc)) THEN
        v_svc := v_svc || v_item;
      END IF;
    END LOOP;
  END IF;
  v_services := v_svc;

  v_lic := ARRAY[]::text[];
  IF jsonb_typeof(p_payload -> 'licenses') = 'array' THEN
    FOR v_item IN SELECT jsonb_array_elements_text(p_payload -> 'licenses')
    LOOP
      v_item := private.norm_space(v_item);
      IF v_item = ANY (v_allowed_licenses) AND NOT (v_item = ANY (v_lic)) THEN
        v_lic := v_lic || v_item;
      END IF;
    END LOOP;
  END IF;
  v_licenses := v_lic;

  v_rate := private.check_apply_rate(v_ip, v_coord_email);
  IF (v_rate->>'ok') IS DISTINCT FROM 'true' THEN
    INSERT INTO private.membership_apply_events (ip, email_norm, action, outcome)
    VALUES (v_ip, v_coord_email, 'submit', 'rate_limited');
    RETURN v_rate;
  END IF;

  -- Serialise duplicate checks for the same company + country.
  PERFORM pg_advisory_xact_lock(
    hashtextextended(lower(v_company) || chr(31) || lower(v_resolved.country), 0)
  );

  SELECT m.* INTO v_existing
    FROM public.members m
   WHERE m.status IN ('pending', 'active')
     AND lower(m.company_name) = lower(v_company)
     AND lower(m.country) = lower(v_resolved.country)
   ORDER BY m.id
   LIMIT 1
   FOR UPDATE;

  v_received := to_char(timezone('Asia/Hong_Kong', now()), 'FMDay, DD FMMonth YYYY, HH24:MI') || ' (Asia/Hong_Kong)';

  IF v_existing.id IS NOT NULL THEN
    v_notes := COALESCE(v_existing.notes, '');
    IF v_notes <> '' THEN
      v_notes := v_notes || E'\n\n';
    END IF;
    v_notes := v_notes
      || 'Application received again '
      || v_received
      || ' from '
      || v_coord_name
      || ', '
      || v_coord_email
      || '. Same company name and country — no second member created.';
    IF length(v_notes) > 4000 THEN
      v_notes := left(v_notes, 3990) || '…';
    END IF;
    UPDATE public.members
       SET notes = v_notes,
           updated_at = now()
     WHERE id = v_existing.id;
    INSERT INTO private.membership_apply_events (ip, email_norm, action, member_id, outcome)
    VALUES (v_ip, v_coord_email, 'submit', v_existing.id, 'duplicate');
    RETURN private.apply_fail(
      'duplicate',
      'An application or membership for this company and country is already on file. Please email info@partnersunlimited.net instead of sending another form.'
    );
  END IF;

  v_address := COALESCE(v_office_address, v_reg_address);
  v_notes := 'Application received ' || v_received || ' via the website Apply form.';

  v_payload := jsonb_strip_nulls(jsonb_build_object(
    'company_name', v_company,
    'country', v_resolved.country,
    'continent', v_resolved.continent,
    'registered_address', v_reg_address,
    'office_address', v_office_address,
    'registration_number', v_reg_no,
    'website', v_website,
    'services', to_jsonb(v_services),
    'services_other', v_services_other,
    'licenses', to_jsonb(v_licenses),
    'licenses_other', v_licenses_other,
    'company_background', v_background,
    'year_established', v_year,
    'employee_count', v_employees,
    'branch_offices', v_branches,
    'other_networks', v_other_networks,
    'reference1', jsonb_build_object(
      'company_name', private.apply_obj_text(v_ref1, 'company_name', 200),
      'country', private.apply_obj_text(v_ref1, 'country', 120),
      'contact_person', private.apply_obj_text(v_ref1, 'contact_person', 200),
      'email', lower(private.apply_obj_text(v_ref1, 'email', 254))
    ),
    'reference2', jsonb_build_object(
      'company_name', private.apply_obj_text(v_ref2, 'company_name', 200),
      'country', private.apply_obj_text(v_ref2, 'country', 120),
      'contact_person', private.apply_obj_text(v_ref2, 'contact_person', 200),
      'email', lower(private.apply_obj_text(v_ref2, 'email', 254))
    ),
    'owner1', jsonb_build_object(
      'name', private.apply_obj_text(v_owner1, 'name', 200),
      'contact', private.apply_obj_text(v_owner1, 'contact', 300)
    ),
    'owner2', jsonb_strip_nulls(jsonb_build_object(
      'name', private.apply_obj_text(v_owner2, 'name', 200),
      'contact', private.apply_obj_text(v_owner2, 'contact', 300)
    )),
    'coordinator', jsonb_build_object(
      'full_name', v_coord_name,
      'job_title', v_coord_title,
      'mobile', v_coord_mobile,
      'email', v_coord_email
    ),
    'rep1', jsonb_strip_nulls(jsonb_build_object(
      'name', private.apply_obj_text(v_rep1, 'name', 200),
      'title', private.apply_obj_text(v_rep1, 'title', 200),
      'mobile', private.apply_obj_text(v_rep1, 'mobile', 100),
      'email', CASE WHEN private.apply_obj_text(v_rep1, 'email', 254) IS NULL THEN NULL
                    ELSE lower(private.apply_obj_text(v_rep1, 'email', 254)) END
    )),
    'rep2', jsonb_strip_nulls(jsonb_build_object(
      'name', private.apply_obj_text(v_rep2, 'name', 200),
      'title', private.apply_obj_text(v_rep2, 'title', 200),
      'mobile', private.apply_obj_text(v_rep2, 'mobile', 100),
      'email', CASE WHEN private.apply_obj_text(v_rep2, 'email', 254) IS NULL THEN NULL
                    ELSE lower(private.apply_obj_text(v_rep2, 'email', 254)) END
    )),
    'agree_terms', true,
    'agree_declaration', true,
    'files', '[]'::jsonb,
    'user_agent', left(private.norm_space(p_user_agent), 300)
  ));

  INSERT INTO public.members (
    continent, country, company_name, contact_person, website, description,
    email, address,
    network_name, network_email, network_phone,
    status, notes,
    application_received_at, application_source, application_payload
  ) VALUES (
    v_resolved.continent,
    v_resolved.country,
    v_company,
    v_coord_name,
    v_website,
    v_background,
    v_coord_email,
    v_address,
    v_coord_name,
    v_coord_email,
    v_coord_mobile,
    'pending',
    v_notes,
    now(),
    'website_apply',
    v_payload
  )
  RETURNING * INTO v_member;

  -- Never create an Auth user here. Invite login stays an admin action.

  v_token := encode(extensions.gen_random_bytes(32), 'hex');
  v_token_hash := encode(extensions.digest(v_token, 'sha256'), 'hex');
  v_expires := now() + interval '30 minutes';

  INSERT INTO private.membership_apply_uploads (member_id, token_hash, expires_at)
  VALUES (v_member.id, v_token_hash, v_expires);

  INSERT INTO private.membership_apply_events (ip, email_norm, action, member_id, outcome)
  VALUES (v_ip, v_coord_email, 'submit', v_member.id, 'ok');

  -- Notify info@partnersunlimited.net from the apply-membership Edge Function
  -- after this function returns ok (not from SQL). Sending stays off until
  -- TEST function secrets are set. See docs/membership-apply-v1.md.

  RETURN jsonb_build_object(
    'ok', true,
    'member_id', v_member.id,
    'upload_token', v_token,
    'upload_expires_at', v_expires
  );
END;
$$;

CREATE OR REPLACE FUNCTION public.svc_apply_commit_file(
  p_member_id bigint,
  p_token text,
  p_kind text,
  p_path text,
  p_original_name text,
  p_mime text,
  p_size integer
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_hash text;
  v_row private.membership_apply_uploads;
  v_member public.members;
  v_files jsonb;
  v_kind text;
  v_mime text;
  v_name text;
  v_path text;
  v_count int;
BEGIN
  IF p_member_id IS NULL OR NULLIF(btrim(COALESCE(p_token, '')), '') IS NULL THEN
    RETURN private.apply_fail('invalid', 'Upload is not authorised.');
  END IF;

  v_kind := private.norm_space(p_kind);
  IF v_kind IS NULL OR v_kind NOT IN ('logo', 'licenses') THEN
    RETURN private.apply_fail('invalid', 'Unknown upload field.');
  END IF;

  v_mime := lower(private.norm_space(p_mime));
  IF v_mime IS NULL OR v_mime NOT IN (
    'image/jpeg', 'image/png', 'image/webp', 'image/gif', 'application/pdf'
  ) THEN
    RETURN private.apply_fail('invalid', 'Please upload a JPEG, PNG, WebP, GIF or PDF file.');
  END IF;

  IF p_size IS NULL OR p_size <= 0 OR p_size > 10485760 THEN
    RETURN private.apply_fail('invalid', 'Each file must be 10 MB or smaller.');
  END IF;

  v_path := private.norm_space(p_path);
  IF v_path IS NULL
     OR v_path NOT LIKE (p_member_id::text || '/' || v_kind || '/%')
     OR v_path ~ '[^a-zA-Z0-9._/-]'
     OR v_path LIKE '%..%' THEN
    RETURN private.apply_fail('invalid', 'Invalid upload path.');
  END IF;

  v_name := left(COALESCE(private.norm_space(p_original_name), 'file'), 200);

  v_hash := encode(extensions.digest(p_token, 'sha256'), 'hex');

  SELECT * INTO v_row
    FROM private.membership_apply_uploads u
   WHERE u.member_id = p_member_id
   FOR UPDATE;

  IF v_row.member_id IS NULL OR v_row.token_hash IS DISTINCT FROM v_hash THEN
    RETURN private.apply_fail('invalid', 'Upload is not authorised.');
  END IF;
  IF v_row.expires_at < now() THEN
    RETURN private.apply_fail('expired', 'The upload window has expired. Your application is still on file — please email any remaining files to info@partnersunlimited.net.');
  END IF;

  SELECT m.* INTO v_member FROM public.members m WHERE m.id = p_member_id FOR UPDATE;
  IF v_member.id IS NULL OR v_member.status <> 'pending' OR v_member.application_source IS DISTINCT FROM 'website_apply' THEN
    RETURN private.apply_fail('invalid', 'Upload is not authorised.');
  END IF;

  v_files := COALESCE(v_member.application_payload -> 'files', '[]'::jsonb);
  SELECT count(*) INTO v_count
    FROM jsonb_array_elements(v_files) f
   WHERE f->>'kind' = v_kind;
  IF v_count >= 5 THEN
    RETURN private.apply_fail('too_many', 'You can upload up to 5 files for this field.');
  END IF;

  v_files := v_files || jsonb_build_array(jsonb_build_object(
    'kind', v_kind,
    'path', v_path,
    'original_name', v_name,
    'mime', v_mime,
    'size', p_size,
    'uploaded_at', now()
  ));

  UPDATE public.members
     SET application_payload = jsonb_set(
           COALESCE(application_payload, '{}'::jsonb),
           '{files}',
           v_files,
           true
         ),
         updated_at = now()
   WHERE id = p_member_id;

  INSERT INTO private.membership_apply_events (action, member_id, outcome)
  VALUES ('upload', p_member_id, 'ok');

  RETURN jsonb_build_object('ok', true, 'kind', v_kind, 'count', v_count + 1);
END;
$$;

-- Used by the Edge Function to confirm a token before streaming a file to Storage.
CREATE OR REPLACE FUNCTION public.svc_apply_prepare_upload(
  p_member_id bigint,
  p_token text,
  p_kind text
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_hash text;
  v_row private.membership_apply_uploads;
  v_kind text;
  v_count int;
  v_files jsonb;
BEGIN
  v_kind := private.norm_space(p_kind);
  IF p_member_id IS NULL OR NULLIF(btrim(COALESCE(p_token, '')), '') IS NULL
     OR v_kind IS NULL OR v_kind NOT IN ('logo', 'licenses') THEN
    RETURN private.apply_fail('invalid', 'Upload is not authorised.');
  END IF;

  v_hash := encode(extensions.digest(p_token, 'sha256'), 'hex');
  SELECT * INTO v_row
    FROM private.membership_apply_uploads u
   WHERE u.member_id = p_member_id
   FOR UPDATE;

  IF v_row.member_id IS NULL OR v_row.token_hash IS DISTINCT FROM v_hash THEN
    RETURN private.apply_fail('invalid', 'Upload is not authorised.');
  END IF;
  IF v_row.expires_at < now() THEN
    RETURN private.apply_fail('expired', 'The upload window has expired. Your application is still on file — please email any remaining files to info@partnersunlimited.net.');
  END IF;

  SELECT COALESCE(m.application_payload -> 'files', '[]'::jsonb) INTO v_files
    FROM public.members m
   WHERE m.id = p_member_id
     AND m.status = 'pending'
     AND m.application_source = 'website_apply';
  IF v_files IS NULL THEN
    RETURN private.apply_fail('invalid', 'Upload is not authorised.');
  END IF;

  SELECT count(*) INTO v_count
    FROM jsonb_array_elements(v_files) f
   WHERE f->>'kind' = v_kind;
  IF v_count >= 5 THEN
    RETURN private.apply_fail('too_many', 'You can upload up to 5 files for this field.');
  END IF;

  RETURN jsonb_build_object('ok', true, 'kind', v_kind, 'count', v_count);
END;
$$;

REVOKE ALL ON FUNCTION public.svc_apply_for_membership(jsonb, text, text) FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.svc_apply_commit_file(bigint, text, text, text, text, text, integer) FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.svc_apply_prepare_upload(bigint, text, text) FROM PUBLIC, anon, authenticated;

GRANT EXECUTE ON FUNCTION public.svc_apply_for_membership(jsonb, text, text) TO service_role;
GRANT EXECUTE ON FUNCTION public.svc_apply_commit_file(bigint, text, text, text, text, text, integer) TO service_role;
GRANT EXECUTE ON FUNCTION public.svc_apply_prepare_upload(bigint, text, text) TO service_role;
