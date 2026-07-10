# Script & Workflow Inventory

Every automated component in this repository — what it does, who owns it, when it runs, and what it needs.

> **Last full review:** 2026-07-11  
> Update the "Last tested" column whenever you run a component against a real store or re-verify it against the mock.

---

## Apps Script — Scheduled

| Script | Function | Owner | Trigger | Schedule | Sheet tab | Secrets required | Last tested |
|--------|----------|-------|---------|----------|-----------|-----------------|-------------|
| Daily sales report | `main()` in `apps-script/main.gs` | Ops Engineer | Time-driven | Daily, 6–7 am | `YYYY-MM` (one per month) | `SHOPIFY_STORE_DOMAIN`, `SHOPIFY_ADMIN_TOKEN`, `SPREADSHEET_ID`, `ALERT_EMAIL` | — |
| Renewal alerts | `renewalAlerts()` in `apps-script/renewalAlerts.gs` | Ops Engineer | Time-driven | Weekly, Monday 8–9 am | `saas-register` (read-only) | `SPREADSHEET_ID`, `ALERT_EMAIL` | — |

**Shared dependencies (Apps Script):**

| File | Purpose |
|------|---------|
| `apps-script/fetchAllOrders.gs` | Pagination + retry wrapper for Shopify REST API |
| `apps-script/writeReport.gs` | Append-only sheet writer with idempotency |
| `apps-script/sendSummary.gs` | Gmail sender for daily report |
| `apps-script/onFailure.gs` | Alert email on script failure |
| `apps-script/aggregateOrdersGas.gs` | GAS-compatible port of `shared/aggregateOrders.js` |
| `apps-script/renewalAlerts.gs` | Renewal digest email + waste detection |

---

## n8n — Event-driven

| Workflow | File | Trigger | Filter condition | Alert target | Secrets required | Last tested |
|----------|------|---------|-----------------|-------------|-----------------|-------------|
| High-value / high-risk order alert | `n8n/order-alert.workflow.json` | Shopify webhook `orders/create` | `total_price > 200` **or** `risk_level = high` | `ALERT_EMAIL` (Gmail) | `N8N_WEBHOOK_SECRET`, `ALERT_EMAIL`, Gmail OAuth2 credential | — |
| Low-inventory alert | `n8n/inventory-alert.workflow.json` | Shopify webhook `inventory_levels/update` | `available < 5` | `ALERT_EMAIL` (Gmail) | `N8N_WEBHOOK_SECRET`, `ALERT_EMAIL`, Gmail OAuth2 credential | — |

---

## Shopify Flow — Event-driven (configured in Shopify Admin)

| Automation | Guide | Trigger | Condition | Action(s) | Last tested |
|------------|-------|---------|-----------|-----------|-------------|
| High-value order tagging | `flow-automations/high-value-order-tagging.md` | Order created | Total price ≥ 200 | Add tag `vip-order` | — |
| Fraud flag + hold | `flow-automations/fraud-flag.md` | Order created | Risk level = HIGH | Add tag `fraud-risk`, send internal email, add hold note | — |
| Low-inventory email | `flow-automations/low-inventory-alert.md` | Inventory changed | Available < 5 AND ≥ 0 | Send internal email | — |
| Repeat-customer tag | `flow-automations/repeat-customer.md` | Order created | Customer order count = 2 | Add customer tag `repeat-buyer` | — |

---

## Shared pure functions (Node + Apps Script compatible)

| Module | Exported functions | Used by | Tested in |
|--------|--------------------|---------|-----------|
| `shared/parseLinkHeader.js` | `parseLinkHeader` | `daily-report.test.js`, `apps-script/fetchAllOrders.gs` | `tests/daily-report.test.js` |
| `shared/aggregateOrders.js` | `aggregateOrders` | `daily-report.test.js` | `tests/daily-report.test.js` |
| `shared/diffNewOrders.js` | `diffNewOrders` | `daily-report.test.js` | `tests/daily-report.test.js` |
| `shared/buildSummaryEmail.js` | `buildSummaryEmail` | `daily-report.test.js` | `tests/daily-report.test.js` |
| `shared/withRetry.js` | `withRetry` | `daily-report.test.js` | `tests/daily-report.test.js` |
| `shared/findUpcomingRenewals.js` | `findUpcomingRenewals` | `tests/renewal-alerts.test.js` | `tests/renewal-alerts.test.js` |
| `shared/verifyShopifyWebhook.js` | `verifyShopifyWebhook`, `signWebhookPayload` | `tests/webhook-hmac.test.js`, `scripts/sign-webhook.js` | `tests/webhook-hmac.test.js` |

---

## Utility scripts

| Script | Usage | Description |
|--------|-------|-------------|
| `scripts/sign-webhook.js` | `node scripts/sign-webhook.js <secret> [file]` | Generates `X-Shopify-Hmac-Sha256` header value for curl tests |
| `mock-shopify/server.js` | `npm run mock` | Local Express mock of the Shopify Admin REST API |
| `mock-shopify/seed.js` | Imported by server | Deterministic seed: 120 orders, 25 products |

---

## Secret inventory

| Secret | Where it lives | Used by | Notes |
|--------|---------------|---------|-------|
| `SHOPIFY_STORE_DOMAIN` | `.env` (local), Script Properties (GAS) | `fetchAllOrders.gs`, `main.gs` | e.g. `your-store.myshopify.com` |
| `SHOPIFY_ADMIN_TOKEN` | `.env` (local), Script Properties (GAS) | `fetchAllOrders.gs` | `shpat_` prefix; never commit |
| `SHOPIFY_SECRET` | `.env` (local) | `verifyShopifyWebhook.js`, n8n Code node | App client secret; used for HMAC |
| `SPREADSHEET_ID` | Script Properties (GAS) | `writeReport.gs`, `renewalAlerts.gs` | Google Sheet URL → `/d/{ID}/` |
| `ALERT_EMAIL` | Script Properties (GAS), n8n env var | `sendSummary.gs`, `onFailure.gs`, n8n workflows | Ops recipient address |
| `N8N_WEBHOOK_SECRET` | n8n environment variables | n8n Code nodes | Same value as `SHOPIFY_SECRET` |
| Gmail OAuth2 credential | n8n credentials store | n8n Gmail nodes | Set up once in n8n UI |
