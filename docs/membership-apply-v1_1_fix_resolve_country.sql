-- Fix ambiguous OUT parameter in private.resolve_country (TEST already has membership_apply_v1).
-- Include this after v1 on TEST. The corrected function is also folded into membership-apply-v1.sql
-- for a clean apply on a fresh database (e.g. later go-live).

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

REVOKE ALL ON FUNCTION private.resolve_country(text) FROM PUBLIC, anon, authenticated;
