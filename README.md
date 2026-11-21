# SMTN Cargo

Website and staff dashboard for SMTN International: parcels and barrels between
Toronto and Lagos. Runs on Cloudflare Workers with a D1 database.

- **Public site:** home, prices with a calculator, tracking, pickup pass (QR),
  delivery requests, help, contact.
- **Staff dashboard** at `/dashboard` (not linked from the site): overview, new
  orders, shipments, customers, manifest import (Word, PDF, CSV), email outbox,
  printable 4×6 labels with QR codes, PDF manifests, ⌘K search.

Stack: React Router 7 · React 19 · Mantine 8 · Cloudflare Workers, D1 and Email
Service · Google sign-in.

## Run it locally

```bash
pnpm install
cp .dev.vars.example .dev.vars      # DEMO=1: sample data, held emails
pnpm db:migrate:local
pnpm dev                            # http://localhost:5173
```

Open `http://localhost:5173/dashboard` and sign in with an address from
`STAFF_EMAILS` in `.dev.vars` (for example `staff@example.com`). Locally the
sign-in code is shown on screen instead of emailed.
Local development uses a database file under `.wrangler/` on your computer. It
never touches production data, and in demo mode no email leaves the machine:
messages are held in **Emails** in the dashboard.

```bash
pnpm test        # pricing and manifest import
pnpm typecheck
```

## Deploy to Cloudflare

The Worker is named `smtnold` on purpose: `smtn` is the live Worker for
smtncargo.com and must not be overwritten.

1. **Database.** `npx wrangler d1 create smtnold`, put the printed id in
   `wrangler.jsonc` (`database_id`), then `pnpm db:migrate:remote`.
2. **Email.** In the Cloudflare dashboard, set up Email Service for
   smtninternational.com so the Worker may send as `MAIL_FROM`.
3. **Sign-in.** `npx wrangler secret put SESSION_SECRET` (any long random
   string). Sign-in codes go out through Email Service, so nothing else is
   needed. Optional Google sign-in: create an OAuth client in Google Cloud
   Console with the redirect URI `https://<your worker address>/auth/callback`
   and add `GOOGLE_CLIENT_ID` and `GOOGLE_CLIENT_SECRET` as secrets.
4. **Settings.** In `wrangler.jsonc` set `APP_URL` to the public address, and
   `STAFF_EMAILS` to the staff email addresses allowed in (addresses or `@domain`).
5. `pnpm deploy`

Never set `DEMO` in production. Its local-only features also only work on localhost.

## Moving the old Supabase data

`scripts/export-supabase.mjs` only reads from Supabase (GET requests) and
writes a SQL file. Order ids are kept, so old links keep working. It reads
`SUPABASE_URL` and `SUPABASE_SERVICE_ROLE` from the old app's `.env`. If that
key was rotated, get a new one in Supabase: Project Settings → API Keys →
Secret keys (or the service_role key under Legacy API keys).

```bash
node --env-file=.env scripts/export-supabase.mjs > supabase-export.sql
npx wrangler d1 execute smtnold --remote --file supabase-export.sql
```

Afterwards, rotate the Supabase service-role key and the Twilio auth token:
both were committed to the old repository's history.

## Where things live

| What | Where |
| --- | --- |
| Prices (one source for site, calculator and order form) | `app/lib/pricing.ts` |
| Database schema | `migrations/` |
| All database queries | `app/lib/data/d1.server.ts` |
| Staff sign-in (email codes, staff list check) | `app/lib/login-code.server.ts`, `app/lib/auth.server.ts` |
| Emails | `app/lib/mail/` |
| Manifest import | `app/lib/import/` |
| Labels and manifest PDFs | `app/lib/pdf.client.ts` |
