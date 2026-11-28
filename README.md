# Charger

UK peer-to-peer EV charger sharing — website, admin console and iOS/Android app on one API. Built for DBS Group.

Drivers find and book home chargers nearby (regular neighbour slots, one-off destination bookings, or Instant Book). Hosts list their charger, set a price per kWh, per hour or per session, approve requests from a notification, and get paid into a wallet 24 hours after each session.

## What's in the repo

| Folder | What | Stack |
|---|---|---|
| `packages/core` | Business rules: pricing, fees, booking lifecycle, cancellation, ledger, availability, geo. No dependencies, fully tested. | TypeScript |
| `packages/api-client` | Typed client for the API, shared by web and mobile | TypeScript |
| `apps/api` | REST + WebSocket API, scheduled jobs, payments adapter | NestJS, Prisma, PostgreSQL + PostGIS |
| `apps/web` | Public site, booking, host dashboard, admin console (`/admin`), SEO town pages | Next.js 15, Tailwind |
| `apps/mobile` | Driver and host app: map, booking, check-in (GPS or QR), dashboard photos, push Accept/Decline | Expo (React Native) |
| `infra` | Docker Compose for one VPS, nginx, backups | |
| `docs` | `APIS.md` (outside services and keys), `API_REFERENCE.md` (all 86 endpoints), `PAYMENTS.md` (DPayments checklist) | |

## Run it locally

Needs Node 22.12+, pnpm 10 and Docker.

```bash
pnpm install
docker compose -f infra/docker-compose.dev.yml up -d        # Postgres + PostGIS
cp apps/api/.env.example apps/api/.env                      # set the two JWT secrets
cp apps/web/.env.example apps/web/.env.local
pnpm --filter @charger/core build
pnpm --filter @charger/api exec prisma migrate deploy
pnpm db:seed                                                # demo host, driver, admin, 3 chargers in south London
pnpm dev                                                    # API :4000 (docs at /docs), web :3000
pnpm --filter @charger/mobile dev                           # Expo — scan with Expo Go or a dev build
```

Demo logins (password `Charger123!`): `driver@charger.local`, `host@charger.local`, `admin@charger.local`.

Payments use the built-in **mock provider** until DPayments is connected (`docs/PAYMENTS.md`). Email, SMS and push log to the console when their keys are empty, so nothing needs signing up for to try it.

## Tests

```bash
pnpm test:core      # 19 tests: fee split, pricing, overstay, peak rates, lifecycle, cancellation, ledger, slots, BST, geo
```

## Live deployment

- Website: https://charger.dbsgroup.io · API: https://api.charger.dbsgroup.io (`/health`, docs at `/docs`)
- Runs on the shared Hostinger VPS as the Docker project **charger** (`infra/docker-compose.vps.yml`), next to InvoiceFlow and Lifetone.
- Images are built by GitHub Actions (`.github/workflows/images.yml`) on every push to `main` or `charger-mvp` and published to GHCR.
  To ship an update: push, wait for "Build images" to pass, then redeploy the **charger** project in hPanel → VPS → Docker Manager (it pulls the latest images).
- Traffic: InvoiceFlow's Caddy routes the two hostnames using `/root/invoiceflow/deploy/sites/charger.caddy` (copy in `infra/charger.caddy`).
- Secrets (database password, JWT secrets, API keys) live only in the **charger** project's environment variables in Hostinger. Add API keys there and redeploy.
- Photos are stored in the `charger-uploads` volume until S3/R2 is configured.

## Deploy on your own server

1. Point `charger.example` and `api.charger.example` at the VPS.
2. On the server: clone the repo to `~/charger`, `cp infra/.env.example infra/.env` and fill it in.
3. `docker compose -f infra/docker-compose.yml up -d --build` — runs on ports 3100/4100 so it doesn't clash with the other apps on the box. Migrations run automatically on start; the database is backed up daily (14 days kept) to `infra/backups`.
4. Copy `infra/nginx.conf` into nginx, then `certbot --nginx` for HTTPS.
5. Optional: add `VPS_HOST`, `VPS_USER`, `VPS_SSH_KEY` secrets in GitHub so every push to `main` tests and deploys.

Mobile: `cd apps/mobile && eas build --profile production --platform all`, then `eas submit`.

## Before launch

- [ ] Connect DPayments and confirm who holds host funds (FCA) — `docs/PAYMENTS.md`
- [ ] Replace placeholder Terms and Privacy pages with your solicitor's text
- [ ] Legal check on electricity resale and host insurance (see the spec's compliance section)
- [ ] Sign up for the launch APIs in `docs/APIS.md` and fill in the keys
- [ ] ICO registration (UK GDPR)
- [ ] Final brand name, domain, app icons
- [ ] Notification Accept/Decline buttons when the app is fully closed need a background task (`expo-task-manager`) on iOS; until then hosts can also reply YES/NO to the SMS

## How the key flows work

- **Booking**: quote → card hold (estimate + 20%) → host approves (or Instant Book) → address and access notes revealed.
- **Session**: check in within 100 m (or scan the QR sticker) → dashboard photo, battery % read from the photo or typed → photo at the end → kWh × price → capture → host's share pending for 24 h → available.
- **No reply / no-show / overstay**: requests expire automatically (window shrinks for bookings starting soon); no-show after 30 min charges the late-cancellation fee; overstay fee after a 15-minute grace.
- **Queries**: within 24 h of the end, pauses payment; support decides in the admin console with both photos and can refund part or all.
- **Regular neighbour bookings**: host approves the plan once; each session is booked and held 2 days ahead.

Powered by dbsgroup.io
