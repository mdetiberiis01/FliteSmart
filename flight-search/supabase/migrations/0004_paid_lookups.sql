-- Run once in the Supabase SQL editor. It only adds one table and two functions: nothing
-- existing is changed or removed, and running it twice is safe.

-- paid_lookups: one row for each SerpApi lookup that visitors' searches made, to limit them.
-- People and networks are stored as keyed hashes, never as names, emails or addresses, and
-- rows are deleted after about two months.
CREATE TABLE IF NOT EXISTS paid_lookups (
  id          BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  lookup_key  TEXT NOT NULL,
  -- True once a reply has been saved, so the same lookup can be answered from it
  reusable    BOOLEAN NOT NULL DEFAULT FALSE,
  -- False when it turned out to cost nothing, such as after a provider error
  charged     BOOLEAN NOT NULL DEFAULT TRUE,
  kind        TEXT NOT NULL,
  person      TEXT NOT NULL,
  network     TEXT NOT NULL,
  created_at  TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS paid_lookups_key     ON paid_lookups (lookup_key) WHERE reusable;
CREATE INDEX IF NOT EXISTS paid_lookups_created ON paid_lookups (created_at);

-- Only the site's server (service role) reads or writes this table.
ALTER TABLE paid_lookups ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON paid_lookups FROM anon, authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON paid_lookups TO service_role;

-- Counts one lookup if every limit allows it. Days start at midnight UTC.
--   saved:    the same lookup was made recently, so this one is free and isn't counted
--   counted:  go ahead, and report the outcome to settle_paid_lookup with this id
--   person, network, site: that limit has been reached
-- p_force counts a lookup that has already been paid for, whatever the limits say.
CREATE OR REPLACE FUNCTION claim_paid_lookup(
  p_key TEXT, p_kind TEXT, p_person TEXT, p_network TEXT,
  p_person_limit INT, p_network_limit INT, p_site_limit INT, p_site_since TIMESTAMPTZ,
  p_force BOOLEAN DEFAULT FALSE
) RETURNS TABLE (outcome TEXT, id BIGINT)
LANGUAGE plpgsql SET search_path = '' AS $$
DECLARE
  today TIMESTAMPTZ := date_trunc('day', NOW(), 'UTC');
  new_id BIGINT;
BEGIN
  -- One claim at a time, so that lookups made side by side can't all take the last place.
  PERFORM pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtext('paid_lookups'));

  IF NOT p_force THEN
    IF EXISTS (SELECT 1 FROM public.paid_lookups l WHERE l.lookup_key = p_key AND l.reusable) THEN
      RETURN QUERY SELECT 'saved'::TEXT, NULL::BIGINT; RETURN;
    END IF;
    IF (SELECT COUNT(*) FROM public.paid_lookups l
        WHERE l.charged AND l.created_at >= p_site_since) >= p_site_limit THEN
      RETURN QUERY SELECT 'site'::TEXT, NULL::BIGINT; RETURN;
    END IF;
    IF (SELECT COUNT(*) FROM public.paid_lookups l
        WHERE l.charged AND l.created_at >= today AND l.kind = p_kind AND l.person = p_person) >= p_person_limit THEN
      RETURN QUERY SELECT 'person'::TEXT, NULL::BIGINT; RETURN;
    END IF;
    IF (SELECT COUNT(*) FROM public.paid_lookups l
        WHERE l.charged AND l.created_at >= today AND l.kind = p_kind AND l.network = p_network) >= p_network_limit THEN
      RETURN QUERY SELECT 'network'::TEXT, NULL::BIGINT; RETURN;
    END IF;
  END IF;

  DELETE FROM public.paid_lookups l WHERE l.created_at < NOW() - INTERVAL '62 days';
  INSERT INTO public.paid_lookups (lookup_key, reusable, kind, person, network)
    VALUES (p_key, p_force, p_kind, p_person, p_network) RETURNING paid_lookups.id INTO new_id;
  RETURN QUERY SELECT 'counted'::TEXT, new_id;
END;
$$;

CREATE OR REPLACE FUNCTION settle_paid_lookup(p_id BIGINT, p_charged BOOLEAN, p_reusable BOOLEAN) RETURNS VOID
LANGUAGE sql SET search_path = '' AS $$
  UPDATE public.paid_lookups SET charged = p_charged, reusable = p_reusable WHERE id = p_id;
$$;

REVOKE ALL ON FUNCTION claim_paid_lookup(TEXT, TEXT, TEXT, TEXT, INT, INT, INT, TIMESTAMPTZ, BOOLEAN) FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION settle_paid_lookup(BIGINT, BOOLEAN, BOOLEAN) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION claim_paid_lookup(TEXT, TEXT, TEXT, TEXT, INT, INT, INT, TIMESTAMPTZ, BOOLEAN) TO service_role;
GRANT EXECUTE ON FUNCTION settle_paid_lookup(BIGINT, BOOLEAN, BOOLEAN) TO service_role;
