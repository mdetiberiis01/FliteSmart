-- Run once in the Supabase SQL editor. It only adds one table, one function and one column:
-- nothing existing is changed or removed, and running it twice is safe.

-- price_alerts: when a check was last started. last_checked_at is now only set when prices came
-- back, so a start that is later than it means the last check failed.
ALTER TABLE price_alerts
  ADD COLUMN IF NOT EXISTS last_attempted_at TIMESTAMPTZ;

-- signup_emails: one row for each confirmation email we were asked to send, to limit them.
-- Addresses and networks are stored as keyed hashes, and rows are deleted after two days.
CREATE TABLE IF NOT EXISTS signup_emails (
  id          BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  email       TEXT NOT NULL,
  network     TEXT NOT NULL,
  created_at  TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS signup_emails_created ON signup_emails (created_at);

-- Only the site's server (service role) reads or writes this table.
ALTER TABLE signup_emails ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON signup_emails FROM anon, authenticated;
GRANT SELECT, INSERT, DELETE ON signup_emails TO service_role;

-- Counts one confirmation email if every limit for the last 24 hours allows it.
-- Returns 'ok', or the limit that was reached: 'email', 'network' or 'site'.
CREATE OR REPLACE FUNCTION claim_signup_email(
  p_email TEXT, p_network TEXT, p_email_limit INT, p_network_limit INT, p_site_limit INT
) RETURNS TEXT
LANGUAGE plpgsql SET search_path = '' AS $$
DECLARE
  since TIMESTAMPTZ := NOW() - INTERVAL '24 hours';
BEGIN
  -- One claim at a time, so that requests made side by side can't all take the last place.
  PERFORM pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtext('signup_emails'));

  IF (SELECT COUNT(*) FROM public.signup_emails s
      WHERE s.created_at >= since AND s.email = p_email) >= p_email_limit THEN
    RETURN 'email';
  END IF;
  IF (SELECT COUNT(*) FROM public.signup_emails s
      WHERE s.created_at >= since AND s.network = p_network) >= p_network_limit THEN
    RETURN 'network';
  END IF;
  IF (SELECT COUNT(*) FROM public.signup_emails s WHERE s.created_at >= since) >= p_site_limit THEN
    RETURN 'site';
  END IF;

  DELETE FROM public.signup_emails s WHERE s.created_at < NOW() - INTERVAL '2 days';
  INSERT INTO public.signup_emails (email, network) VALUES (p_email, p_network);
  RETURN 'ok';
END;
$$;

REVOKE ALL ON FUNCTION claim_signup_email(TEXT, TEXT, INT, INT, INT) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION claim_signup_email(TEXT, TEXT, INT, INT, INT) TO service_role;
