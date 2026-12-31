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

View deal opens the exact flight we show on Google Flights, where the price came from. That pays nothing. With these three settings present, a second link, Compare on Aviasales, opens the same route and dates there through Travelpayouts, and bookings made there earn commission.

First add flitesmart.com as a project in Travelpayouts and check that the project is connected to the Aviasales program; join it if not. Without that, clicks still open Aviasales but none of them are paid, and the log says `trs is not subscribed for brand`.

| Setting | Where to find it in Travelpayouts |
| --- | --- |
| `AVIASALES_TOKEN` | Profile, then API token |
| `TRAVELPAYOUTS_MARKER` | Your partner ID (a number) |
| `TRAVELPAYOUTS_PROJECT_ID` | The ID shown beside the project in your project list |

Pages read these at build time, so redeploy after changing them. To hide the Aviasales links, remove any one of them and redeploy.

`/api/book` turns each click into a tracked link. Travelpayouts reports show where the click came from as the SubID: `results`, `saved` or `alert_email`. If a log line says `untracked`, the visitor reached Aviasales but the click earns nothing; the line before it gives the reason.
