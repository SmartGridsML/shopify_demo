# Testing Guide

Three levels of testing: automated unit/integration tests (no credentials needed), manual verification against the mock server, and end-to-end against a real Shopify dev store.

---

## Level 1 — Automated tests (zero credentials)

The full test suite runs entirely against the local mock server. No Shopify account, Google account, or n8n instance required.

### Run everything

```bash
# Terminal 1 — start the mock server
npm run mock

# Terminal 2 — run all test suites
npm test
```

Expected output: **83 tests, 0 failures**.

### Run individual suites

```bash
# Mock server: auth, pagination, rate limiting, seed data (15 tests)
node --test tests/mock-server.test.js

# Daily report: parseLinkHeader, aggregateOrders, diffNewOrders,
#               buildSummaryEmail, withRetry, integration (32 tests)
node --test tests/daily-report.test.js

# Renewal alerts: findUpcomingRenewals, CSV sanity (23 tests)
node --test tests/renewal-alerts.test.js

# Webhook HMAC: verifyShopifyWebhook, signWebhookPayload, CLI, payloads (18 tests)
node --test tests/webhook-hmac.test.js
```

### What the tests verify

| Suite | Key assertions |
|-------|---------------|
| `mock-server` | Pagination walks all 120 orders via Link headers; `rel="next"` uses double-quotes; 401/429 paths |
| `daily-report` | Revenue/AOV match seed totals; idempotent re-run returns 0 new rows; 429 retry with Retry-After |
| `renewal-alerts` | daysUntilRenewal accurate; 59%/60% waste boundary; renewal-today edge case; CSV structure |
| `webhook-hmac` | HMAC accepts correct sig; rejects tampered body, wrong secret, null args; CLI matches library |

---

## Level 2 — Manual verification against the mock

These checks exercise runtime paths that unit tests can't fully cover.

### Start the mock

```bash
npm run mock
# Output: Mock Shopify API running on http://localhost:3000
#         Orders: 120 | Products: 25
```

### Auth

```bash
# Should return 401
curl -s http://localhost:3000/admin/api/2024-10/orders.json | jq .

# Should return orders
curl -s -H "X-Shopify-Access-Token: test-token" \
  "http://localhost:3000/admin/api/2024-10/orders.json?limit=5" | jq '.orders | length'
```

### Pagination — check Link header format

```bash
curl -si -H "X-Shopify-Access-Token: test-token" \
  "http://localhost:3000/admin/api/2024-10/orders.json?limit=10" | grep -i ^link
```

Expected output contains `rel="next"` **with double quotes**. This is the format Shopify uses and the detail that `parseLinkHeader` is specifically tested against.

### Walk all pages manually

```bash
# Page 1
RESPONSE=$(curl -si -H "X-Shopify-Access-Token: test-token" \
  "http://localhost:3000/admin/api/2024-10/orders.json?limit=25")
echo "$RESPONSE" | grep -i ^link

# Extract next cursor and fetch page 2
CURSOR=$(echo "$RESPONSE" | grep -i '^link:' | grep -o 'page_info=[^&>]*' | head -1 | cut -d= -f2)
curl -s -H "X-Shopify-Access-Token: test-token" \
  "http://localhost:3000/admin/api/2024-10/orders.json?limit=25&page_info=$CURSOR" \
  | jq '.orders | length'
```

### Rate-limit path

```bash
# Send 11 rapid requests — the 11th should return 429
for i in $(seq 1 11); do
  STATUS=$(curl -s -o /dev/null -w "%{http_code}" \
    -H "X-Shopify-Access-Token: test-token" \
    "http://localhost:3000/admin/api/2024-10/orders.json?limit=1")
  echo "Request $i: $STATUS"
done
```

### sign-webhook.js end-to-end

```bash
# Sign and verify locally
SIG=$(node scripts/sign-webhook.js my-test-secret n8n/sample-order.json)
echo "Signature: $SIG"

# Verify using the shared function
node --input-type=module <<'EOF'
import { verifyShopifyWebhook } from './shared/verifyShopifyWebhook.js';
import { readFileSync } from 'node:fs';
const body = readFileSync('n8n/sample-order.json', 'utf8');
const sig = process.env.SIG;
console.log('Valid:', verifyShopifyWebhook(body, sig, 'my-test-secret'));
EOF
```

---

## Level 3 — End-to-end against a real Shopify dev store

Requires: a Shopify Partners development store, a custom app with Admin API access, Google account with Apps Script enabled.

### Setup

```bash
# Copy .env.example and fill in real values
cp .env.example .env
# Edit .env:
#   SHOPIFY_STORE_DOMAIN=your-store.myshopify.com
#   SHOPIFY_ADMIN_TOKEN=shpat_xxxx
#   SHOPIFY_SECRET=shpss_xxxx
```

### Test the daily report against your real store

1. `npm run mock` is **not** used here — the script hits `SHOPIFY_STORE_DOMAIN` directly
2. In the Apps Script editor, set Script Properties to point at your real store
3. Set `SHOPIFY_ADMIN_TOKEN` to a valid Admin API token
4. Run `main()` manually
5. Verify rows appear in the sheet and the email arrives

**Expected for a dev store with few orders:** the sheet may have 0 rows if no orders were placed yesterday. Create a test order first.

### Test n8n workflows against your real store

1. Register the webhooks in Shopify Partners → App → Configuration → Webhooks
2. Use your real `SHOPIFY_SECRET` as `N8N_WEBHOOK_SECRET` in n8n
3. Place a test order over €200 in your dev store
4. Watch the n8n execution log — all three nodes (Webhook → Code → IF → Gmail) should turn green
5. Confirm the Gmail alert arrives

### Test Shopify Flow automations

Follow `verification.md` → Phase 5 checklist. Each automation requires placing test orders from the Shopify admin with specific properties (high total, high risk, repeat customer, low inventory).

### Common issues on first run

| Issue | Fix |
|-------|-----|
| `401 Unauthorized` from Shopify API | Token scope missing `read_orders` — re-generate with correct scopes |
| Apps Script `Exception: Address unavailable` | Store domain has a typo, or the app is not installed on the store |
| n8n HMAC fails on real webhook | Shopify signs with the **client secret**, not the access token — check `N8N_WEBHOOK_SECRET` |
| No rows in sheet | No orders were created on the target date — adjust `createdAtMin`/`createdAtMax` in `fetchAllOrders.gs` or create test orders |

---

## Test coverage summary

| Component | Automated | Manual (mock) | Manual (real store) |
|-----------|-----------|---------------|---------------------|
| Mock server pagination | ✅ | ✅ | — |
| parseLinkHeader | ✅ | — | — |
| aggregateOrders | ✅ | — | — |
| diffNewOrders idempotency | ✅ | — | ✅ |
| buildSummaryEmail | ✅ | — | ✅ (email receipt) |
| withRetry / 429 path | ✅ | ✅ | — |
| findUpcomingRenewals | ✅ | — | ✅ (GAS run) |
| HMAC verify / sign | ✅ | ✅ | ✅ (n8n) |
| Shopify Flow automations | — | — | ✅ |
| Apps Script GAS wrappers | — | ✅ (mock) | ✅ (real store) |
| n8n workflow import | — | — | ✅ |
