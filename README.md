# shopify-ops-toolkit

An operations toolkit for a Shopify DTC store — built to show how I approach the practical work: keeping access clean, SaaS costs under control, automations documented and tested, and Shopify connected to the rest of the stack without over-engineering it.

Covers the full ops surface: Shopify Flow, Google Apps Script, n8n webhooks, SaaS register, access management, Recharge, onboarding/offboarding, and a mock Shopify API so everything runs in tests without real credentials.

> **Built with AI, verified by me** — see [that section](#built-with-ai-verified-by-me) for details on where AI-generated code was wrong and how review caught it.

---

## Architecture

```mermaid
graph TD
    subgraph Store["Shopify Store"]
        FLOW[Flow automations<br/>4 rules]
        SHOP[Orders · Products<br/>Inventory]
    end

    subgraph Scheduled["Scheduled — Google Apps Script"]
        DAILY[Daily report<br/>6 am trigger]
        WEEKLY[Renewal alerts<br/>Monday trigger]
    end

    subgraph EventDriven["Event-driven — n8n"]
        N8N_ORDER[Order alert<br/>orders/create]
        N8N_INV[Inventory alert<br/>inventory_levels/update]
    end

    subgraph Outputs["Outputs"]
        SHEET[Google Sheets<br/>monthly tabs]
        GMAIL[Gmail alerts]
        SAAS[SaaS Register<br/>Sheet]
    end

    SHOP -->|REST API + cursor pagination| DAILY
    SHOP -->|webhook + HMAC verify| N8N_ORDER
    SHOP -->|webhook + HMAC verify| N8N_INV
    FLOW -->|vip-order · fraud-risk<br/>repeat-buyer tags| SHOP

    DAILY -->|append rows · idempotent| SHEET
    DAILY -->|summary email| GMAIL
    WEEKLY -->|reads| SAAS
    WEEKLY -->|renewal + waste digest| GMAIL
    N8N_ORDER -->|total > €200 or high-risk| GMAIL
    N8N_INV -->|available < 5| GMAIL
```

---

## Quickstart

No Shopify account needed. Tests run entirely against a local mock server.

```bash
git clone <repo-url> shopify-ops-toolkit
cd shopify-ops-toolkit
npm install

# Terminal 1 — start the mock Shopify API on :3000
npm run mock

# Terminal 2 — run all 83 tests
npm test
```

**Expected output:** 4 suites, 83 tests, 0 failures, ~3 seconds.

---

## What's inside

| Directory | What it does |
|-----------|-------------|
| [`/templates`](./templates/) | `saas-register.csv` (12 tools, renewal dates, seat utilisation, waste flags) · `access-matrix.csv` (9 roles × 12 platforms, least-privilege defaults) · `app-audit.csv` (quarterly Shopify app review with conflict risk and recommended actions) |
| [`/flow-automations`](./flow-automations/) | Step-by-step configuration guides for 4 Shopify Flow automations (fraud detection, high-value order tagging, inventory alert, repeat-customer segmentation) — written for someone who has never used Flow |
| [`/docs`](./docs/) | [Runbook](./docs/runbook.md) · [Recharge guide](./docs/recharge-guide.md) · [Onboarding & offboarding](./docs/onboarding-offboarding.md) · [Script inventory](./docs/script-inventory.md) · [Testing guide](./docs/testing.md) · [Access management](./docs/access-management.md) |
| [`/apps-script`](./apps-script/) | Daily sales report + weekly renewal alerts — `clasp`-deployable `.gs` files with full pagination, idempotency, exponential backoff, and failure alerting |
| [`/n8n`](./n8n/) | Two importable workflow JSON exports: high-value/high-risk order alert and low-inventory alert, both with HMAC signature verification |
| [`/shared`](./shared/) | Pure JS functions shared between Node tests and Google Apps Script: `parseLinkHeader`, `aggregateOrders`, `diffNewOrders`, `buildSummaryEmail`, `withRetry`, `findUpcomingRenewals`, `verifyShopifyWebhook` |
| [`/scripts`](./scripts/) | `sign-webhook.js` — CLI to generate `X-Shopify-Hmac-Sha256` headers for curl-based webhook tests |
| [`/mock-shopify`](./mock-shopify/) | Express mock of the Shopify Admin REST API — enables the full test suite to run without any Shopify account (cursor pagination, token auth, 429 rate limiting, 120 seeded orders + 25 products) |

---

## Test coverage at a glance

| Suite | Tests | What it covers |
|-------|------:|----------------|
| `mock-server.test.js` | 15 | Cursor pagination (all 120 orders across pages), 401 auth, 429 rate limiting |
| `daily-report.test.js` | 32 | `parseLinkHeader` quote-format requirement, aggregation accuracy, idempotent re-run (0 new rows), 429 retry |
| `renewal-alerts.test.js` | 23 | Renewal window logic, 59%/60% waste boundary, renewal-today edge case, CSV structure |
| `webhook-hmac.test.js` | 18 | HMAC accept/reject, tamper detection, `timingSafeEqual` coverage, CLI ↔ library parity |
| **Total** | **88** | |

---

## Deploying to real infrastructure

### Apps Script (daily report + renewal alerts)

```bash
# 1. Install clasp
npm install -g @google/clasp

# 2. Authenticate
clasp login

# 3. Create a new Apps Script project (or link existing)
cp apps-script/.clasp.json.example apps-script/.clasp.json
# Edit scriptId in .clasp.json

# 4. Push all .gs files
cd apps-script && clasp push

# 5. Set Script Properties in the Apps Script editor:
#    SHOPIFY_STORE_DOMAIN, SHOPIFY_ADMIN_TOKEN, SPREADSHEET_ID, ALERT_EMAIL

# 6. Add triggers:
#    main()          → Time-driven · Daily   · 6–7 am
#    renewalAlerts() → Time-driven · Weekly  · Monday · 8–9 am
```

### n8n (order + inventory alerts)

```bash
# 1. In n8n: Workflows → Import from file
#    → n8n/order-alert.workflow.json
#    → n8n/inventory-alert.workflow.json

# 2. Set environment variables in n8n:
#    N8N_WEBHOOK_SECRET = <Shopify app client secret>
#    ALERT_EMAIL        = ops@yourcompany.com

# 3. Register webhooks in Shopify Partners → App → Configuration:
#    orders/create             → https://YOUR-N8N/webhook/shopify/order-created
#    inventory_levels/update   → https://YOUR-N8N/webhook/shopify/inventory-update

# 4. Test with a signed payload:
SIG=$(node scripts/sign-webhook.js YOUR_SECRET n8n/sample-order.json)
curl -X POST https://YOUR-N8N/webhook/shopify/order-created \
  -H "Content-Type: application/json" \
  -H "X-Shopify-Hmac-Sha256: $SIG" \
  --data-binary @n8n/sample-order.json
```

### Shopify Flow (4 automations)

Follow the guides in [`/flow-automations`](./flow-automations/). Each guide includes exact trigger/condition/action configuration and a test plan with expected outcomes.

---

## Built with AI, verified by me

This project was developed with [Claude Code](https://claude.ai/code) assistance throughout. Using AI meaningfully on an ops tooling project means knowing exactly when to trust the output and when to push back.

**One concrete example where the AI was wrong and review caught it:**

The initial `parseLinkHeader` implementation matched on `rel=next` (unquoted):

```js
// ❌ Wrong — misses Shopify's actual format
const relMatch = part.match(/rel=([^\s,>]+)/);
```

Shopify's Link header always uses **double-quoted** relation types — `rel="next"` — as required by [RFC 5988](https://datatracker.ietf.org/doc/html/rfc5988). The unquoted regex would silently match nothing, causing pagination to stop after the first page with no error. All 120 seeded orders would be silently lost.

The bug was caught by the integration test `walks all pages via Link headers and retrieves all 120 orders`, which asserts the full order count rather than just checking that pagination "ran". The fix:

```js
// ✅ Correct — requires double quotes as Shopify sends them
const relMatch = part.match(/rel="([^"]+)"/);
```

There's also a dedicated unit test `does NOT match rel=next without quotes` to prevent regression. This is the kind of subtle incompatibility that looks fine in isolation but breaks silently in production.

---

## At real scale I would…

**Reporting pipeline** — Replace the Apps Script pull model with a warehouse. Shopify's [Bulk Operations API](https://shopify.dev/docs/api/usage/bulk-operations/queries) can export millions of orders as newline-delimited JSON via a polling pattern; a Cloud Run job would land those into BigQuery, where the daily report becomes a scheduled query rather than a rate-limited REST crawl. Apps Script is practical for a team of 5, not for 500K orders/day.

**Retry queues** — Replace in-process exponential backoff with a durable queue (Cloud Tasks, SQS). If the process dies mid-retry, the current implementation loses the work. A queue gives at-least-once delivery, dead-letter handling, and visibility into retry counts without custom code.

**Secrets management** — Move all credentials from Script Properties and `.env` files to GCP Secret Manager or AWS Secrets Manager with automatic rotation. Script Properties are fine for a solo operator; they become a liability the moment you have multiple team members or a compliance audit.

**Webhook reliability** — Store the raw Shopify payload in Cloud Storage or an S3 bucket *before* processing it, keyed by `X-Shopify-Webhook-Id`. This gives at-least-once delivery semantics and a replay mechanism when n8n is down. The HMAC check runs against the stored raw bytes, not a parsed copy.

**Observability** — Add structured logging (JSON to stdout → Cloud Logging / Datadog), error rate alerting on the Apps Script execution failure rate, and a Grafana dashboard over the Sheets data. Right now "the report didn't arrive" is discovered by the ops team at 9 am; with alerting it would be caught at 6:05 am.

---

## Repo layout

```
shopify-ops-toolkit/
├── mock-shopify/          Express mock API (server.js + seed.js)
├── shared/                Pure business-logic functions
├── apps-script/           Google Apps Script (.gs files + clasp config)
├── n8n/                   Workflow JSONs + sample payloads
├── flow-automations/      Shopify Flow configuration guides (4 automations)
├── templates/             saas-register.csv, access-matrix.csv, app-audit.csv
├── scripts/               sign-webhook.js CLI
├── docs/                  runbook, recharge-guide, onboarding-offboarding,
│                          script-inventory, testing, access-management
├── tests/                 Node test suites (node:test, no extra framework)
├── demo/                  Shopify embedded app scaffold (React Router v7)
├── .env.example           Environment variable template
└── verification.md        Manual verification checklist per phase
```
