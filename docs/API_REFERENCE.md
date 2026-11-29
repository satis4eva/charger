# EVShare API reference

Generated from the API source. Base URL: `https://<api-domain>`. All routes except `/health` start with `/v1`. Send the access token as `Authorization: Bearer <token>`. Interactive docs (OpenAPI / Swagger) are served at `/docs`.


## Admin

| Method | Path | Access | Handler |
| --- | --- | --- | --- |
| GET | `/v1/admin/audit` | Signed in · ADMIN | auditLog |
| GET | `/v1/admin/bookings` | Signed in · SUPPORT | bookings |
| GET | `/v1/admin/bookings/:id` | Signed in · SUPPORT | booking |
| GET | `/v1/admin/chargers` | Signed in · SUPPORT | chargers |
| PATCH | `/v1/admin/chargers/:id/status` | Signed in · SUPPORT | chargerStatus |
| GET | `/v1/admin/ledger/summary` | Signed in · ADMIN | ledger |
| GET | `/v1/admin/payouts` | Signed in · SUPPORT | payouts |
| GET | `/v1/admin/reports/seller-earnings` | Signed in · ADMIN | sellerEarnings |
| GET | `/v1/admin/settings` | Signed in · ADMIN | settings |
| PATCH | `/v1/admin/settings/:key` | Signed in · ADMIN | setSetting |
| GET | `/v1/admin/stats` | Signed in · SUPPORT | stats |
| GET | `/v1/admin/users` | Signed in · SUPPORT | users |
| GET | `/v1/admin/users/:id` | Signed in · SUPPORT | user |
| PATCH | `/v1/admin/users/:id/roles` | Signed in · ADMIN | setRoles |
| POST | `/v1/admin/users/:id/suspend` | Signed in · SUPPORT | suspend |
| POST | `/v1/admin/users/:id/unsuspend` | Signed in · SUPPORT | unsuspend |

## App

| Method | Path | Access | Handler |
| --- | --- | --- | --- |
| GET | `/health` | Public | health |

## Auth

| Method | Path | Access | Handler |
| --- | --- | --- | --- |
| POST | `/v1/auth/login` | Public | login |
| POST | `/v1/auth/logout` | Public | logout |
| POST | `/v1/auth/otp/send` | Public | sendOtp |
| POST | `/v1/auth/otp/verify` | Public | verifyOtp |
| POST | `/v1/auth/phone/send` | Signed in | sendPhoneCode |
| POST | `/v1/auth/phone/verify` | Signed in | verifyPhone |
| POST | `/v1/auth/refresh` | Public | refresh |
| POST | `/v1/auth/register` | Public | register |
| POST | `/v1/auth/social` | Public | social |

## Bookings

| Method | Path | Access | Handler |
| --- | --- | --- | --- |
| GET | `/v1/bookings` | Signed in | mine |
| POST | `/v1/bookings` | Signed in | create |
| GET | `/v1/bookings/:id` | Signed in | detail |
| POST | `/v1/bookings/:id/cancel` | Signed in | cancel |
| POST | `/v1/bookings/quote` | Signed in | quote |
| GET | `/v1/host/bookings` | Signed in · HOST | hostList |
| POST | `/v1/host/bookings/:id/approve` | Signed in · HOST | approve |
| POST | `/v1/host/bookings/:id/decline` | Signed in · HOST | decline |
| POST | `/v1/host/plans/:id/approve` | Signed in · HOST | approvePlan |
| POST | `/v1/plans` | Signed in | createPlan |
| POST | `/v1/plans/:id/cancel` | Signed in | cancelPlan |
| POST | `/v1/webhooks/sms` | Public | sms |

## Chargers

| Method | Path | Access | Handler |
| --- | --- | --- | --- |
| GET | `/v1/chargers/:id` | Public | detail |
| GET | `/v1/chargers/:id/busy` | Public | busy |
| GET | `/v1/chargers/qr/:token` | Signed in | byQr |
| GET | `/v1/chargers/search` | Public | search |
| GET | `/v1/host/chargers` | Signed in · HOST | mine |
| POST | `/v1/host/chargers` | Signed in · HOST | create |
| GET | `/v1/host/chargers/:id` | Signed in · HOST | own |
| PATCH | `/v1/host/chargers/:id` | Signed in · HOST | update |
| PUT | `/v1/host/chargers/:id/availability` | Signed in · HOST | availability |
| POST | `/v1/host/chargers/:id/blackouts` | Signed in · HOST | blackout |
| POST | `/v1/host/chargers/:id/pause` | Signed in · HOST | pause |
| PUT | `/v1/host/chargers/:id/pricing` | Signed in · HOST | pricing |
| POST | `/v1/host/chargers/:id/publish` | Signed in · HOST | publish |
| GET | `/v1/lookup/postcode/:postcode` | Public | postcode |
| GET | `/v1/tools/rate-calculator` | Public | rate |

## Reviews, messages, disputes, uploads

| Method | Path | Access | Handler |
| --- | --- | --- | --- |
| GET | `/v1/admin/disputes` | Signed in · SUPPORT | queue |
| POST | `/v1/admin/disputes/:id/resolve` | Signed in · SUPPORT | resolve |
| GET | `/v1/bookings/:id/dispute` | Signed in | get |
| POST | `/v1/bookings/:id/dispute` | Signed in | raise |
| GET | `/v1/bookings/:id/messages` | Signed in | list |
| POST | `/v1/bookings/:id/messages` | Signed in | send |
| POST | `/v1/bookings/:id/review` | Signed in | review |
| GET | `/v1/reviews/tags` | Public | tags |
| POST | `/v1/uploads/sign` | Signed in | sign |
| GET | `/v1/users/:id/reviews` | Public | forUser |

## Payments

| Method | Path | Access | Handler |
| --- | --- | --- | --- |
| GET | `/v1/me/cards` | Signed in | cards |
| POST | `/v1/me/cards/setup` | Signed in | cardSetup |
| GET | `/v1/me/earnings` | Signed in · HOST | earnings |
| POST | `/v1/me/payouts` | Signed in · HOST | withdraw |
| POST | `/v1/me/payouts/onboarding` | Signed in · HOST | onboarding |
| GET | `/v1/me/payouts/status` | Signed in · HOST | payeeStatus |
| GET | `/v1/me/wallet` | Signed in · HOST | walletSummary |
| POST | `/v1/webhooks/payments` | Public | webhook |

## Sessions

| Method | Path | Access | Handler |
| --- | --- | --- | --- |
| POST | `/v1/bookings/:id/session/check-in` | Signed in | checkIn |
| POST | `/v1/bookings/:id/session/end` | Signed in | end |
| POST | `/v1/bookings/:id/session/start` | Signed in | start |

## Users

| Method | Path | Access | Handler |
| --- | --- | --- | --- |
| DELETE | `/v1/me` | Signed in | deleteAccount |
| GET | `/v1/me` | Signed in | me |
| PATCH | `/v1/me` | Signed in | update |
| POST | `/v1/me/become-host` | Signed in | becomeHost |
| GET | `/v1/me/notifications` | Signed in | notifications |
| POST | `/v1/me/notifications/read` | Signed in | readAll |
| POST | `/v1/me/push-token` | Signed in | pushToken |
| GET | `/v1/me/vehicles` | Signed in | vehicles |
| POST | `/v1/me/vehicles` | Signed in | addVehicle |
| DELETE | `/v1/me/vehicles/:id` | Signed in | removeVehicle |
| PATCH | `/v1/me/vehicles/:id` | Signed in | updateVehicle |
| GET | `/v1/me/vehicles/lookup/:reg` | Signed in | lookup |

## Live updates (WebSocket)

socket.io namespace `/live`, connect with `auth: { token }`. Emit `join` with a booking id to receive `message` and `booking` events for it.
