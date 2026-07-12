# Manual Verification Checklist

Each phase has automated tests (`npm test`) that verify code correctness, and manual checks that verify **feature correctness** — behaviour visible at runtime that tests can't fully exercise. Complete these before marking a phase done.

> **Convention:** tick each item in your own copy or a GitHub issue. Screenshot placeholders are marked `[screenshot]`.

---

## Phase 0 — Repo scaffold

**Acceptance criteria:** `npm install` clean, repo tree matches spec, README renders Mermaid diagram.

- [ ] Run `npm install` from the repo root — zero errors, zero vulnerabilities reported
- [ ] Run `git ls-files` and confirm all 8 directories exist (`mock-shopify`, `apps-script`, `shared`, `n8n`, `flow-automations`, `templates`, `docs`, `scripts`)
- [ ] Open `README.md` in GitHub (after pushing) or a Mermaid-capable renderer — confirm the architecture diagram renders correctly with all nodes and edges visible
- [ ] Confirm `.env` is **not** tracked: `git ls-files .env` should return nothing
- [ ] Confirm `demo/node_modules` is not tracked: `git ls-files demo/node_modules` should return nothing

---

## Phase 1 — Mock Shopify API

**Acceptance criteria:** server starts, pagination works via Link headers, 401 without token, 429 path triggers.

- [ ] Run `npm run mock` — confirm output: `Mock Shopify API running on http://localhost:3000`, counts show `Orders: 120 | Products: 25`
- [ ] **Auth:** `curl -s http://localhost:3000/admin/api/2024-10/orders.json | jq .errors` → should return the 401 error string
- [ ] **First page + Link header:**
  ```bash
  curl -si -H "X-Shopify-Access-Token: test-token" \
    "http://localhost:3000/admin/api/2024-10/orders.json?limit=10" | grep -i link
  ```
  Confirm `Link:` header contains `rel="next"` **with double quotes** (not `rel=next`)
- [ ] **Walk all pages manually:** use the cursor from the Link header to fetch page 2, confirm `rel="previous"` appears and order IDs differ from page 1
- [ ] **Last page:** walk to the final page (page 3 at `limit=50` or page 5 at `limit=25`) — confirm no `rel="next"` in Link header
- [ ] **429 trigger:** run the rapid-fire curl loop from `mock-shopify/README.md` — confirm `HTTP/1.1 429` and `Retry-After` header appear
- [ ] **Products:** `curl -s -H "X-Shopify-Access-Token: test-token" "http://localhost:3000/admin/api/2024-10/products.json" | jq '.products | length'` → `25`
- [ ] Seed is deterministic: stop and restart `npm run mock`, fetch page 1 twice — order IDs and `created_at` values are identical both times `[screenshot]`

---

## Phase 2 — Daily sales report (Apps Script)

**Acceptance criteria:** `npm test` green, `main()` runs against mock, idempotent re-run is a no-op.

### Local tests
- [ ] `npm test` — all suites pass including `daily-report.test.js`
- [ ] Verify the `parseLinkHeader` test explicitly checks that `rel=next` (no quotes) returns `null` — this was the original bug caught during review

### Apps Script (requires real Google account)
- [ ] `clasp login` completes without error
- [ ] Copy `apps-script/.clasp.json.example` → `apps-script/.clasp.json`, fill in your `scriptId`
- [ ] `cd apps-script && clasp push` — all `.gs` files upload, no syntax errors reported
- [ ] In the Apps Script editor, set Script Properties:
  - `SHOPIFY_STORE_DOMAIN` = `localhost:3000` (pointing at `npm run mock`)
  - `SHOPIFY_ADMIN_TOKEN` = `test-token`
  - `SPREADSHEET_ID` = your test sheet ID
  - `ALERT_EMAIL` = your email
- [ ] Run `main()` manually — confirm:
  - Rows appear in the sheet under a `YYYY-MM` tab
  - Column A contains order IDs
  - A summary email arrives in `ALERT_EMAIL` inbox `[screenshot]`
- [ ] **Idempotency:** run `main()` a second time — confirm **zero new rows** added to the sheet and the row count is unchanged `[screenshot]`
- [ ] **Failure alert:** temporarily set `SHOPIFY_ADMIN_TOKEN` to `wrong-token`, run `main()` — confirm an alert email arrives with the error message and stack trace, then restore the correct token

---

## Phase 3 — SaaS register + renewal alerts

**Acceptance criteria:** tests green, both CSVs import cleanly, weekly alert emails correctly.

### CSV imports
- [ ] Import `templates/saas-register.csv` into Google Sheets — confirm:
  - 12 data rows, 9 columns, headers in row 1
  - No merged cells, no extra blank columns
  - `renewal_date` column parses as dates (not plain text) in Sheets
  - `monthly_cost_eur` column is numeric
- [ ] Import `templates/access-matrix.csv` — confirm:
  - 9 role rows + 1 header row
  - 13 columns (role + 12 platforms)
  - All cells contain one of: `none`, `read`, `write`, `admin`
  - No role has `admin` on every platform (over-provisioning check)

### Renewal alerts (Apps Script)
- [ ] Paste the CSV content into a `saas-register` tab in your test spreadsheet
- [ ] Set `SPREADSHEET_ID` Script Property to point at that sheet
- [ ] Run `renewalAlerts()` manually with today's date — confirm:
  - Email subject shows correct upcoming count and waste count
  - Rows renewing within 30 days appear in the email
  - Tools under 60% utilisation (Hotjar at 33%, Loom at 40%) appear in the waste section `[screenshot]`
- [ ] Temporarily change a `renewal_date` to today's date in the sheet, re-run — confirm `daysUntilRenewal = 0` row appears in the email

---

## Phase 4 — n8n workflows

**Acceptance criteria:** workflows import, HMAC rejection works, signed curl triggers Gmail alert.

### Import
- [ ] In n8n: **Workflows → Import from file** → `n8n/order-alert.workflow.json` — confirm 5 nodes appear with correct connections: Webhook → Code → IF → Gmail / No-op
- [ ] Import `n8n/inventory-alert.workflow.json` — confirm 5 nodes with same pattern
- [ ] In each workflow's Gmail node, update the credential to your own Gmail OAuth2

### Environment
- [ ] Set `N8N_WEBHOOK_SECRET` in n8n environment variables
- [ ] Set `ALERT_EMAIL` in n8n environment variables
- [ ] Activate both workflows

### HMAC rejection test
- [ ] Send a request with a bad signature:
  ```bash
  curl -X POST https://YOUR-N8N-DOMAIN/webhook/shopify/order-created \
    -H "Content-Type: application/json" \
    -H "X-Shopify-Hmac-Sha256: invalidsignature==" \
    --data-binary @n8n/sample-order.json
  ```
  Confirm the execution log shows **failure at "Verify HMAC Signature"** node, no Gmail node executed `[screenshot]`

### Happy-path order alert
- [ ] Generate a valid signature and send:
  ```bash
  SIG=$(node scripts/sign-webhook.js YOUR_SECRET n8n/sample-order.json)
  curl -X POST https://YOUR-N8N-DOMAIN/webhook/shopify/order-created \
    -H "Content-Type: application/json" \
    -H "X-Shopify-Hmac-Sha256: $SIG" \
    --data-binary @n8n/sample-order.json
  ```
  Confirm:
  - n8n execution log shows all nodes green
  - Gmail alert arrives with correct order name, total (€248.50), risk level (high) `[screenshot]`

### Happy-path inventory alert
- [ ] Same flow with `sample-inventory.json` → inventory-alert webhook URL
  Confirm alert shows `available: 3` `[screenshot]`

### Filter validation
- [ ] Craft an order with `total_price: "50.00"` and `risk_level: "low"`, sign it, send it — confirm the IF node routes to **No-op** and no email is sent

---

## Phase 5 — Flow automation guides

**Acceptance criteria:** each guide is complete enough that someone unfamiliar with Flow can configure it in 10 minutes.

- [ ] Open each guide in `flow-automations/` and follow the steps in the Shopify admin (dev store):
  - [ ] `high-value-order-tagging.md` — create a test order ≥ €200, confirm `vip-order` tag appears on the order
  - [ ] `fraud-flag.md` — trigger a high-risk order (use Shopify's test payment gateway with risk flags), confirm tag + internal email
  - [ ] `low-inventory-alert.md` — reduce a variant's inventory below 5 in admin, confirm email alert
  - [ ] `repeat-customer.md` — place a 2nd order from the same customer account, confirm `repeat-buyer` tag
- [ ] Each guide has: business purpose, exact trigger, conditions, actions, test plan, rollback note
- [ ] A non-Flow user can follow a guide start-to-finish without asking for clarification `[peer review]`

---

## Phase 6 — Documentation polish

**Acceptance criteria:** a stranger can clone and get green tests in under 5 minutes with no credentials.

- [ ] Fresh clone test:
  ```bash
  git clone <repo-url> shopify-ops-toolkit-test
  cd shopify-ops-toolkit-test
  npm install
  npm run mock &
  npm test
  ```
  Confirm green in under 5 minutes from a cold clone, no credentials required
- [ ] README quickstart section matches the actual commands that work
- [ ] `docs/script-inventory.md` — every script/workflow has an entry with owner, trigger, schedule, dependencies, secrets, last-tested date
- [ ] `docs/runbook.md` — for each scenario ("daily report didn't arrive", "renewal alert misfired", "webhook stopped firing"), follow the checks and confirm they lead to the correct fix
- [ ] `docs/testing.md` — follow the manual end-to-end section against a real dev store; all steps work as written
- [ ] "Built with AI, verified by me" section names the `parseLinkHeader` quote bug as the concrete example
- [ ] "At real scale I would…" section present and accurate

---

## Post-phase additions — Ops coverage

These files were added after the 6-phase build to fill gaps against the target role. Verify each manually.

### Recharge guide (`docs/recharge-guide.md`)

- [ ] Open the guide and follow **Section 1** (Configure a subscription product) in a Recharge sandbox or dev store — confirm the selling plan appears at checkout
- [ ] Follow **Section 3 — Cancellation survey**: enable the survey in Recharge, select "Too expensive" as a test customer — confirm the 20% discount offer appears and applies
- [ ] Follow **Section 3 — Winback sequence**: check that the Klaviyo flow triggers on the `Subscription Cancelled` metric and the 3-email schedule is correct
- [ ] **Quarterly checklist** (Section 4): run through all items against a real Recharge instance; confirm dunning recovery rate is visible in Recharge → Reports

### Onboarding & offboarding (`docs/onboarding-offboarding.md`)

- [ ] **New hire dry-run**: use the Day 1 checklist to provision a test Google account — confirm 2FA enforcement blocks sign-in until enrolled
- [ ] **Offboarding dry-run**: suspend the test account in Google Workspace — confirm that any OAuth-linked platform (e.g. a Slack login via Google) is also blocked
- [ ] Confirm the access log table is being maintained (add a row for each provisioning/revocation event)
- [ ] Confirm `saas-register.csv` `seats_used` is updated within 24 hours of any change

### Quarterly app audit (`templates/app-audit.csv`)

- [ ] Import `templates/app-audit.csv` into Google Sheets — confirm all 12 rows and 11 columns import cleanly, no merged cells
- [ ] Check the `conflict_risk` column — `high` rows (Loox + Stamped.io + Smile.io overlap) should be visible and actionable
- [ ] Verify `action` column recommendations match your actual installed apps — update rows for your specific store before first use
- [ ] Schedule a recurring quarterly calendar event to re-run this audit and update `last_reviewed` dates

---

## Running all automated tests

```bash
npm run mock &        # start mock on :3000
sleep 1
npm test              # runs all 4 test suites (88 tests total)
kill %1               # stop mock
```

Expected output: all suites pass, exit 0.
