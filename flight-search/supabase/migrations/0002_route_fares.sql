-- route_fares: round-trip economy fares that real searches found, for the public route pages.
-- One row per route and pair of dates; a newer search replaces the older price.
CREATE TABLE IF NOT EXISTS route_fares (
  origin         CHAR(3) NOT NULL,
  destination    CHAR(3) NOT NULL,
  departure_date DATE NOT NULL,
  return_date    DATE NOT NULL,
  price          NUMERIC(10,2) NOT NULL CHECK (price > 0),
  airline        TEXT NOT NULL,
  stops          SMALLINT NOT NULL,
  observed_at    TIMESTAMPTZ NOT NULL,
  PRIMARY KEY (origin, destination, departure_date, return_date)
);

-- Only the site's server (service role) reads or writes this table.
ALTER TABLE route_fares ENABLE ROW LEVEL SECURITY;

-- What the pages may show: trips that haven't left yet, with prices seen in the last 30 days.
CREATE OR REPLACE VIEW current_route_fares WITH (security_invoker = true) AS
  SELECT * FROM route_fares
  WHERE departure_date > CURRENT_DATE
    AND observed_at > NOW() - INTERVAL '30 days';

CREATE OR REPLACE VIEW route_fare_summary WITH (security_invoker = true) AS
  SELECT origin, destination,
         COUNT(*)::INT    AS fares,
         MIN(price)       AS min_price,
         MAX(observed_at) AS last_seen
  FROM current_route_fares
  GROUP BY origin, destination;

GRANT SELECT, INSERT, UPDATE ON route_fares TO service_role;
GRANT SELECT ON current_route_fares, route_fare_summary TO service_role;
