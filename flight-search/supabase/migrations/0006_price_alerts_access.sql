-- Run once in the Supabase SQL editor. It changes who can read and change price alerts, not the
-- alerts themselves, and running it twice is safe. If any part fails, nothing is changed.
--
-- The site's server adds and checks alerts with its own key, which these rules don't apply to.
-- A signed-in person's browser only needs to see, edit, pause and delete their own.
BEGIN;

ALTER TABLE public.price_alerts ENABLE ROW LEVEL SECURITY;

-- Older rules were made by hand, so remove every one, whatever it is called.
DO $$
DECLARE
  rule RECORD;
BEGIN
  FOR rule IN SELECT policyname FROM pg_policies WHERE schemaname = 'public' AND tablename = 'price_alerts' LOOP
    EXECUTE format('DROP POLICY %I ON public.price_alerts', rule.policyname);
  END LOOP;
END;
$$;

-- No visitor needs this table, and nobody can add an alert except through the site's server. People
-- can change what they chose, but not whose alert it is, which address it emails, or its check times.
REVOKE ALL ON public.price_alerts FROM PUBLIC, anon, authenticated;
GRANT SELECT, DELETE ON public.price_alerts TO authenticated;
GRANT UPDATE (
  origin, origin_name, destination, max_price, flexibility,
  custom_date_start, custom_date_end, trip_days, is_active, last_alerted_at
) ON public.price_alerts TO authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.price_alerts TO service_role;

CREATE POLICY "Read own alerts" ON public.price_alerts
  FOR SELECT TO authenticated USING ((SELECT auth.uid()) = user_id);
CREATE POLICY "Change own alerts" ON public.price_alerts
  FOR UPDATE TO authenticated USING ((SELECT auth.uid()) = user_id) WITH CHECK ((SELECT auth.uid()) = user_id);
CREATE POLICY "Delete own alerts" ON public.price_alerts
  FOR DELETE TO authenticated USING ((SELECT auth.uid()) = user_id);

COMMIT;

-- Should list exactly three rules: delete, read and change own alerts.
SELECT policyname, cmd, roles, qual, with_check FROM pg_policies
WHERE schemaname = 'public' AND tablename = 'price_alerts' ORDER BY policyname;
