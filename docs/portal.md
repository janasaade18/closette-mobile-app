# Closette Partner Portal

The partner portal is the web app for brand and admin accounts. Brands manage their catalog and profile. Admins manage brands and users. Shoppers use the phone app.

## Run locally

```bash
npm run portal
```

Open the URL Expo prints, usually `http://localhost:8081`.

## Build

```bash
npm run build:portal
```

This writes a static site to `dist/`.

## Vercel

1. Import this repository in Vercel.
2. Leave the framework preset as Other, or let `vercel.json` supply the build.
3. Confirm the build command is `npx expo export -p web` and the output directory is `dist`.
4. Add the environment variables below for Production, Preview, and Development.
5. Deploy. `vercel.json` rewrites every path to `index.html` so Expo Router can handle client routes.

## Environment variables

Set these in Vercel:

- `EXPO_PUBLIC_SUPABASE_URL` — the Supabase project URL
- `EXPO_PUBLIC_SUPABASE_ANON_KEY` — the Supabase anon key
- `EXPO_PUBLIC_API_URL` — a public HTTPS URL for the Nest API. A local IP such as `http://192.168.x.x:3000` will not work from a hosted site.

Set this in the mobile app env so brand and admin accounts on the phone can open the portal:

- `EXPO_PUBLIC_PORTAL_URL` — the public portal URL, for example the Vercel deployment URL

## Payments

Shoppers pay inside the phone app. Brands link Stripe on this site, and Stripe sends them back to `/brand/finance`. Give its address to the payment functions as `PORTAL_URL`. The rest of the setup is in `docs/payments.md` in the backend repository.
