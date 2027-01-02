This is a [Next.js](https://nextjs.org) project bootstrapped with [`create-next-app`](https://nextjs.org/docs/app/api-reference/cli/create-next-app).

## Getting Started

First, run the development server:

```bash
npm run dev
# or
yarn dev
# or
pnpm dev
# or
bun dev
```

Open [http://localhost:3000](http://localhost:3000) with your browser to see the result.

You can start editing the page by modifying `app/page.tsx`. The page auto-updates as you edit the file.

This project uses [`next/font`](https://nextjs.org/docs/app/building-your-application/optimizing/fonts) to automatically optimize and load [Geist](https://vercel.com/font), a new font family for Vercel.

## Learn More

To learn more about Next.js, take a look at the following resources:

- [Next.js Documentation](https://nextjs.org/docs) - learn about Next.js features and API.
- [Learn Next.js](https://nextjs.org/learn) - an interactive Next.js tutorial.

You can check out [the Next.js GitHub repository](https://github.com/vercel/next.js) - your feedback and contributions are welcome!

## Deploy on Vercel

The easiest way to deploy your Next.js app is to use the [Vercel Platform](https://vercel.com/new?utm_medium=default-template&filter=next.js&utm_source=create-next-app&utm_campaign=create-next-app-readme) from the creators of Next.js.

Check out our [Next.js deployment documentation](https://nextjs.org/docs/app/building-your-application/deploying) for more details.

## Booking links and commission

View deal opens the flight we show on the site its price came from.

- **Aviasales** is asked first for economy fares. It is free and returns prices that other people's searches found, so busy routes in the next two months are covered well and others barely. We only use prices found today or yesterday, and open the same ticket. Bookings there earn commission.
- **Google Flights** (paid SerpApi lookups) fills in every date Aviasales has no price for, other cabins, and all price alerts. Those links open the exact flight and pay nothing, with a second link, Compare on Aviasales, that does.

The two are never mixed: price history, deal ratings and the public route pages use Google prices only.

Commission needs these three settings:

First add flitesmart.com as a project in Travelpayouts and check that the project is connected to the Aviasales program; join it if not. Without that, clicks still open Aviasales but none of them are paid, and the log says `trs is not subscribed for brand`.

| Setting | Where to find it in Travelpayouts |
| --- | --- |
| `AVIASALES_TOKEN` | Profile, then API token |
| `TRAVELPAYOUTS_MARKER` | Your partner ID (a number) |
| `TRAVELPAYOUTS_PROJECT_ID` | The ID shown beside the project in your project list |

Pages read these at build time, so redeploy after changing them. Removing one stops the commission and the compare links. To stop using Aviasales prices too, remove `AVIASALES_TOKEN`.

`/api/book` turns each click into a tracked link. Travelpayouts reports show where the click came from as the SubID: `results`, `saved`, `home` or `alert_email`. If a log line says `untracked`, the visitor reached Aviasales but the click earns nothing; the line before it gives the reason.

## Homepage data

Everything priced on the homepage is real, and a section with no data is left out.

- **Destination photos** use free Aviasales fares. Once a visitor chooses an airport, they can also use paid lookups, which are limited per visitor.
- **Best recent deals** use free Aviasales fares, and Google fares that searches saved in the last 7 days. A deal is a route's cheapest date when it is at least 15% below the middle price of 5 or more dates. Each route is compared with prices from one source only. There have to be at least 3 deals.
- **Popular routes and the month chart** use fares saved by earlier searches, and refresh hourly.
- **The price chart and sample email** usually make one paid lookup every 3 days, about 10 a month for each Vercel environment. They try up to 3 routes, because Google has no history for some. They stop once the plan has 250 lookups left.

Google returns about 60 days of price history, so nothing may call it a year.

## Hotels

The Hotels tab suggests cities, towns, islands and countries instead of airports. They come from `data/places.tsv.gz`, built by `scripts/build-places.py` from [GeoNames](https://www.geonames.org) (CC BY 4.0), which has to be credited.

Hotel prices come from Google Hotels through SerpApi, and use the same monthly allowance as flights. One lookup prices a whole city for one pair of dates.

| Search | Paid lookups at most |
| --- | --- |
| Flights to one city / a region | 18 / 36 |
| Hotels in one city / a region | 12 / 18 |
| Flight + hotel to one city / a region | 24 / 36 |

Visitors' paid lookups are limited, with the numbers in `lib/search/search-budget.ts`:

- 40 a day for a visitor, or 80 signed in. Everyone on one internet connection shares three times that. Homepage fares have their own 20 a day.
- 750 in a SerpApi billing month for all visitors together, and none once the plan has 250 left, so that price alerts keep working.

A search that a saved reply answers isn't counted. Past a limit, searches use free Aviasales fares and saved replies only. Counts are in the `paid_lookups` table, so **the limits are off until `supabase/migrations/0004_paid_lookups.sql` has been run**.

A combo takes the cheapest flight for each date, prices hotels for the nights it gives, and ranks by the total. Hotels are priced as rooms of two, and only those that guests rate 3.5 or higher are shown. View hotel opens the same hotel, dates and guests on Google Hotels, and pays no commission.

## Price alerts and sign-up

The daily run (`/api/alerts/check`, noon UTC) checks each trip once, however many people watch it, and emails `ALERTS_OWNER_EMAIL` when prices or emails fail. Without that setting it writes to hello@flitesmart.com. Limits on alerts are in `lib/search/search-budget.ts`, and on sign-up emails in `lib/auth/signup-limits.ts`. The sign-up limits need migration `0005_signup_limits_and_alert_checks.sql`.
