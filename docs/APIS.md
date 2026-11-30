# APIs EVShare uses

Everything below is optional for local development: each integration logs instead of calling out when its key is empty, and payments run on the built-in mock provider. Check each provider's current pricing before launch.

## Needed for launch (MVP)

| # | API / service | What EVShare uses it for | Key / setting | Where to get it | Cost basis |
|---|---|---|---|---|---|
| 1 | **DPayments** (your gateway) | Card holds, capture, refunds, host ID checks (KYC), payouts, webhooks | `PAYMENT_PROVIDER=dpayments`, `DPAYMENTS_API_URL`, `DPAYMENTS_API_KEY`, `DPAYMENTS_WEBHOOK_SECRET` | Your own platform — see `docs/PAYMENTS.md` for the checklist | Your own pricing |
| 2 | **Google Maps Platform – Maps JavaScript API** | Map on the website | `NEXT_PUBLIC_GOOGLE_MAPS_KEY`, `NEXT_PUBLIC_GOOGLE_MAP_ID` | console.cloud.google.com → APIs & Services | Pay as you go, free monthly usage per SKU |
| 3 | **Google Maps SDK for iOS / Android** | Map in the mobile app | `GOOGLE_MAPS_IOS_KEY`, `GOOGLE_MAPS_ANDROID_KEY` | Same Google Cloud project | Pay as you go, free monthly usage per SKU |
| 4 | **Google Geocoding API** | Turn a host's street address into an exact point | `GOOGLE_MAPS_SERVER_KEY` | Same Google Cloud project (server key, IP-restricted) | Pay as you go, free monthly usage per SKU |
| 5 | **postcodes.io** | Postcode → location and town; place search for town pages | none | api.postcodes.io | Free, open data |
| 6 | **DVLA Vehicle Enquiry Service (VES)** | Number plate → make, colour, fuel type | `DVLA_VES_API_KEY` | developer-portal.driver-vehicle-licensing.api.gov.uk → Apply | Free with registration |
| 7 | **Resend** | Emails: welcome, booking alerts, receipts | `RESEND_API_KEY`, `EMAIL_FROM` | resend.com (verify your sending domain) | Free tier, then monthly plans |
| 8 | **Twilio Programmable Messaging** | SMS sign-in codes, booking alerts, host replies "YES CHG-…" | `TWILIO_ACCOUNT_SID`, `TWILIO_AUTH_TOKEN`, `TWILIO_FROM` | twilio.com (UK number or alphanumeric sender) | Per message |
| 9 | **Expo Push Notifications** (APNs + FCM) | Push alerts with Accept / Decline buttons | `EXPO_ACCESS_TOKEN` (optional) | expo.dev → access tokens; Apple push key + Firebase set up through EAS | Free |
| 10 | **S3-compatible storage** (Cloudflare R2, Hostinger object storage or AWS S3) | Charger photos, dashboard photos, query evidence | `S3_ENDPOINT`, `S3_BUCKET`, `S3_ACCESS_KEY_ID`, `S3_SECRET_ACCESS_KEY`, `S3_PUBLIC_URL` | Your storage provider | Per GB stored / transferred |
| 11 | **Google Sign-In** | "Continue with Google" | `NEXT_PUBLIC_GOOGLE_CLIENT_ID` (+ iOS/Android client IDs) | Google Cloud → Credentials → OAuth client | Free |
| 12 | **Sign in with Apple** | Required on iOS if Google sign-in is offered | Apple Developer account | developer.apple.com | Included in the Apple Developer fee |
| 13 | **Apple App Store / Google Play** | Publishing the app | EAS credentials | developer.apple.com, play.google.com/console | Apple yearly fee; Google one-off fee |
| 14 | **Sentry** | Error tracking for API, web and app | `SENTRY_DSN` | sentry.io | Free tier, then monthly plans |

## Recommended soon after launch

| # | API / service | What for | Key / setting | Notes |
|---|---|---|---|---|
| 15 | **Google Cloud Vision (text detection)** | Read the battery % from dashboard photos automatically | `GOOGLE_VISION_API_KEY` | Without it, drivers type the % (already handled) |
| 16 | **Vehicle data API** (e.g. a UK vehicle-data provider) | Model name and battery size from a number plate — DVLA only gives the make | `VEHICLE_DATA_API_KEY` | Makes estimates and photo billing accurate without asking the driver |
| 17 | **Octopus Energy public API** | Current EV tariff rates for the host price helper | none | Public product endpoints, no key |

## Phase 2–3

| # | API / service | What for | Key / setting |
|---|---|---|---|
| 18 | **Smart-charger aggregator API** (e.g. Enode) | Remote start/stop and exact kWh from Ohme, Zappi, Easee, Wallbox, Hypervolt and others | `ENODE_CLIENT_ID`, `ENODE_CLIENT_SECRET` |
| 19 | **OCPP 1.6J** (open protocol, no vendor) | Smart chargers connect to `wss://api.charger.dbsgroup.io/ocpp/<id>` with Basic auth: exact kWh, remote start/stop, live power. Hosts set it up on the charger page (`/v1/host/chargers/:id/ocpp`) | EVShare runs its own OCPP server; nothing to buy |
| 20 | **Open Charge Map API** | Public charge points on the map, `/public-charging` region and town pages (nightly import, `OCM_API_KEY`; staff can refresh with `POST /v1/public-chargers/import`) | free key from openchargemap.org (sign in → My profile → API keys) |
| 21 | **HMRC digital platform reporting** | Yearly seller-earnings report (export already built: `GET /v1/admin/reports/seller-earnings`) | HMRC online service |

## EVShare's own API

The platform's own REST API (used by the website, admin console and app) is listed in `docs/API_REFERENCE.md`, and the live, clickable version is at `https://<api-domain>/docs` once the API is running.
