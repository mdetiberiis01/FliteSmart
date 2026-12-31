-- Run once in the Supabase SQL editor. It only adds a table and columns: nothing existing
-- is changed or removed, and running it twice is safe.

-- saved_flights: a snapshot of a search result, kept by a signed-in user
CREATE TABLE IF NOT EXISTS saved_flights (
  id              UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id         UUID NOT NULL DEFAULT auth.uid() REFERENCES auth.users (id) ON DELETE CASCADE,
  flight_key      TEXT NOT NULL CHECK (length(flight_key) <= 100),
  origin          CHAR(3) NOT NULL,
  destination     CHAR(3) NOT NULL,
  departure_date  DATE NOT NULL,
  return_date     DATE,
  price           NUMERIC(10,2) NOT NULL CHECK (price > 0),
  cabin_class     TEXT NOT NULL DEFAULT 'economy',
  travelers       INT NOT NULL DEFAULT 1,
  -- Airline, stops, times and names, exactly as shown when the flight was saved
  details         JSONB NOT NULL CHECK (pg_column_size(details) <= 8192),
  created_at      TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  CONSTRAINT uq_saved_flight UNIQUE (user_id, flight_key)
);

-- Each person can see, add and remove only their own saved flights.
ALTER TABLE saved_flights ENABLE ROW LEVEL SECURITY;
GRANT SELECT, INSERT, DELETE ON saved_flights TO authenticated;

DROP POLICY IF EXISTS "Read own saved flights" ON saved_flights;
CREATE POLICY "Read own saved flights" ON saved_flights
  FOR SELECT TO authenticated USING ((SELECT auth.uid()) = user_id);

DROP POLICY IF EXISTS "Add own saved flights" ON saved_flights;
CREATE POLICY "Add own saved flights" ON saved_flights
  FOR INSERT TO authenticated WITH CHECK ((SELECT auth.uid()) = user_id);

DROP POLICY IF EXISTS "Remove own saved flights" ON saved_flights;
CREATE POLICY "Remove own saved flights" ON saved_flights
  FOR DELETE TO authenticated USING ((SELECT auth.uid()) = user_id);

-- price_alerts: remember what was checked and what was last emailed
ALTER TABLE price_alerts
  ADD COLUMN IF NOT EXISTS last_alerted_price NUMERIC(10,2),
  ADD COLUMN IF NOT EXISTS last_checked_at    TIMESTAMPTZ,
  ADD COLUMN IF NOT EXISTS last_seen_price    NUMERIC(10,2),
  ADD COLUMN IF NOT EXISTS check_count        INT NOT NULL DEFAULT 0;
