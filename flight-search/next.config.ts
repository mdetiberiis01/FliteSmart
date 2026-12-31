import type { NextConfig } from "next";

// Booking links pay commission only when all three settings are present. Until then
// they keep opening Google Flights. Pages read this at build time, so redeploy after a change.
const hasTravelpayouts = Boolean(
  process.env.AVIASALES_TOKEN && process.env.TRAVELPAYOUTS_MARKER && process.env.TRAVELPAYOUTS_PROJECT_ID
);

const nextConfig: NextConfig = {
  turbopack: {},
  env: { BOOKING_PARTNER: hasTravelpayouts ? "aviasales" : "" },
};

export default nextConfig;
