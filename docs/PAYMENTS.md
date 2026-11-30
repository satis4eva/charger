# Connecting DPayments

EVShare runs on a **mock payment provider** until DPayments is ready: every card hold, capture, refund, ID check and payout succeeds instantly with fake references, so the whole booking flow can be built and tested. Holds above £500 are declined, to test failures.

To go live, fill in `apps/api/src/payments/dpayments.provider.ts` and set:

```
PAYMENT_PROVIDER=dpayments
DPAYMENTS_API_URL=https://…
DPAYMENTS_API_KEY=…
DPAYMENTS_WEBHOOK_SECRET=…
```

Nothing else in the app changes — everything goes through the `PaymentProvider` interface in `apps/api/src/payments/provider.ts`.

## What DPayments must support

| # | Capability | Interface method | Used when |
|---|---|---|---|
| 1 | Customer records | `createCustomer` | First time a driver adds a card |
| 2 | Save a card with 3-D Secure (SCA), via hosted page or SDK | `createCardSetup`, `listCards` | Driver adds a card |
| 3 | **Pre-authorise (hold) without capturing** | `authorize` | Every booking (estimate + 20%) |
| 4 | **Capture part or all of a hold**; release the rest | `capture` | Session ends |
| 5 | Release a hold | `void` | Declined, expired or cancelled bookings |
| 6 | Charge a saved card off-session (merchant-initiated) | `chargeOffSession` | Final amount is above the hold |
| 7 | Full and partial refunds | `refund` | Query resolved in the driver's favour |
| 8 | **Payees (sub-merchants / connected accounts) with KYC** | `createPayee`, `getPayeeStatus` | Host sets up payouts |
| 9 | **Payouts to UK bank accounts** (Faster Payments) | `payout` | Host withdraws, or weekly auto-payout |
| 10 | Signed webhooks | `parseWebhook` | Payee verified, payout paid/failed, payment failed |
| 11 | Idempotency keys | sent on every write | Prevents double charges on retries |

Holds on UK cards typically expire after about 7 days, so regular (weekly) bookings are held 2 days ahead, not when the plan is created.

## Who holds the money (important)

EVShare takes money from drivers and pays most of it to hosts. Holding and passing on other people's money is a regulated payment service in the UK. Before launch, confirm one of these with a payments lawyer:

- **DPayments is an FCA-authorised payment or e-money institution** and holds host funds itself (marketplace / split-payment model) — EVShare only instructs it, or
- EVShare operates as an **agent** of DPayments or another authorised institution, or
- A licensed partner holds the funds.

EVShare must not hold host money in its own bank account.

## How the money is recorded

Every movement is written to a double-entry ledger (`LedgerEntry` / `LedgerLine`) that always balances to zero. The admin console shows the balances and flags if they ever don't match (`GET /v1/admin/ledger/summary`).

| When | Ledger lines |
|---|---|
| Session ends | Driver card −total → host pending + platform revenue + VAT |
| 24 h later, no query | Host pending → host available |
| Host withdraws | Host available → host payout |
| Payout fails | Reversed back to host available |
| Refund | Refunds +amount ← host pending, platform revenue and VAT, in proportion |

Worked example with the default fees (3% host commission, flat 50p driver fee, both plus VAT; 35 kWh at 36p): driver pays £13.20, host gets £12.14, EVShare keeps £0.88 plus £0.18 VAT. DPayments also earns its processing margin on the £13.20. This exact case is a test in `packages/core/test/core.test.ts`.
