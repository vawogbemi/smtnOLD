# SMTN Cargo

Website and staff dashboard for SMTN International: parcels and barrels between
Toronto and Lagos. Runs on Cloudflare Workers with a D1 database.

- **Public site:** home, prices with a calculator, tracking, pickup pass (QR),
  delivery requests, help, contact.
- **Staff dashboard** at `/dashboard` (not linked from the site): overview, new
  orders, shipments, customers, manifest import (Word, PDF, CSV), email outbox,
  printable 4×6 labels with QR codes (per order or a whole shipment, with a
  count of how often each label was printed and a list of the ones never
  printed), PDF manifests, ⌘K search.

Stack: React Router 7 · React 19 · Mantine 8 · Cloudflare Workers, D1 and Email
Service.

Staff sign in with one shared password (the `STAFF_PASSWORD` secret). Wrong
guesses are limited: 5 per network per 15 minutes, and the page locks for an
hour after 30 from anywhere. Changing the password signs everyone out.

## Run it locally

```bash
pnpm install
cp .dev.vars.example .dev.vars      # DEMO=1: sample data, held emails
pnpm db:migrate:local
pnpm dev                            # http://localhost:5173
```

Open `http://localhost:5173/dashboard` and sign in with `STAFF_PASSWORD` from
`.dev.vars`.
Local development uses a database file under `.wrangler/` on your computer. It
never touches production data, and in demo mode no email leaves the machine:
messages are held in **Emails** in the dashboard.

```bash
pnpm test        # pricing and manifest import
pnpm typecheck
```

## Deploy to Cloudflare

The `smtnold` Worker serves smtncargo.com and www.smtncargo.com.
api.smtncargo.com belongs to the separate `smtn` Worker (mobile app): don't
add it here.

1. **Database.** The `smtnold` D1 database already exists (id in
   `wrangler.jsonc`). After adding a migration, run `pnpm db:migrate:remote`.
2. **Email.** In the Cloudflare dashboard, Email Service must be enabled for
   smtncargo.com so the Worker can send as `MAIL_FROM` to any address.
3. **Sign-in.** Secrets: `SESSION_SECRET` (any long random string) and
   `STAFF_PASSWORD`. To change the password:
   `npx wrangler secret put STAFF_PASSWORD` (this signs everyone out).
4. **Settings.** In `wrangler.jsonc`, `APP_URL` is the public address.
5. `pnpm deploy`

Never set `DEMO` in production. Its local-only features also only work on localhost.


## Where things live

| What | Where |
| --- | --- |
| Prices (one source for site, calculator and order form) | `app/lib/pricing.ts` |
| Database schema | `migrations/` |
| All database queries | `app/lib/data/d1.server.ts` |
| Staff sign-in (password, guess limits) | `app/lib/auth.server.ts` |
| Emails | `app/lib/mail/` |
| Manifest import | `app/lib/import/` |
| Labels and manifest PDFs | `app/lib/pdf.client.ts` |
| Which labels an order needs, and print counts | `app/lib/labels.ts`, `label_prints` table |
