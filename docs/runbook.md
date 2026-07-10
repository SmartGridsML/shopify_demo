# Runbook

Symptom-driven troubleshooting for the three most common failure modes. Each section follows the same structure: **symptoms → likely causes → checks → fixes**.

---

## 1. "Daily report didn't arrive"

### Symptoms
- No email in the `ALERT_EMAIL` inbox by ~7 am
- Google Sheets report tab for today's date is missing or has no new rows
- Apps Script execution log shows a failed run

### Likely causes
A. Apps Script trigger fired but the script errored (you should have received an `[ALERT]` failure email)  
B. Apps Script trigger didn't fire at all (trigger deleted or not set up)  
C. Shopify API credentials are wrong or the token was rotated  
D. Google Sheet ID is wrong or the sheet was deleted  
E. Gmail quota exceeded (Apps Script free tier: 100 emails/day)

### Checks

**1. Check the execution log**
- Apps Script editor → **Executions** (left sidebar)
- Look for today's `main` run — green (success) or red (failed)?
- If red: click the row → expand the error message

**2. Check the trigger**
- Apps Script editor → **Triggers** (clock icon)
- Confirm a **Time-driven / Day timer / 6–7 am** trigger exists for `main`
- If missing → this is cause B

**3. Check Script Properties**
- Apps Script editor → **Project Settings → Script Properties**
- Confirm all four properties exist: `SHOPIFY_STORE_DOMAIN`, `SHOPIFY_ADMIN_TOKEN`, `SPREADSHEET_ID`, `ALERT_EMAIL`
- If `SHOPIFY_ADMIN_TOKEN` was recently rotated in Shopify Partners → update the property

**4. Verify the token manually**
```bash
curl -s -H "X-Shopify-Access-Token: YOUR_TOKEN" \
  "https://YOUR_STORE.myshopify.com/admin/api/2024-10/orders.json?limit=1" \
  | jq '.orders | length'
```
Returns `1` if valid, an `errors` field if not.

**5. Check the spreadsheet**
- Open the sheet at `SPREADSHEET_ID`
- Does it still exist? Is the `YYYY-MM` tab present?
- If the sheet was moved or deleted: create a new one, update the Script Property

**6. Check Gmail quota**
- Apps Script editor → **Executions** — look for `GmailApp quota exceeded` error
- [Gmail quota dashboard](https://script.google.com/home/usersettings)

### Fixes

| Cause | Fix |
|-------|-----|
| Script errored | Fix the underlying error (see execution log), re-run `main()` manually |
| Trigger missing | Re-add: Triggers → Add → `main` / Time-driven / Day timer / 6–7 am |
| Bad token | Rotate token in Shopify Partners → update `SHOPIFY_ADMIN_TOKEN` Script Property |
| Bad sheet ID | Update `SPREADSHEET_ID` Script Property to the correct sheet ID |
| Gmail quota | Wait 24 hours for quota reset; consider consolidating emails |

**Safe to re-run manually:** `main()` is idempotent — running it again will not duplicate rows. It will only write orders not already in the sheet.

---

## 2. "Renewal alert misfired" (wrong tools, wrong dates, duplicate email)

### Symptoms
- Alert email lists tools that don't renew for months
- Alert email is missing tools that should be expiring soon
- Email arrives but the waste section is empty when it shouldn't be, or has too many entries
- Alert fires twice in one week

### Likely causes
A. `renewal_date` values in the SaaS register sheet are in the wrong format (text instead of date)  
B. `seats` or `seats_used` values are stale  
C. The trigger fired twice (duplicate trigger configuration)  
D. `windowDays` logic edge case (off-by-one on today's date)

### Checks

**1. Inspect the sheet**
- Open the `saas-register` tab
- `renewal_date` column: are values parsed as dates (shown as `DD/MM/YYYY` or `MM/DD/YYYY`) or plain text (left-aligned)?
- If plain text: select the column → **Format → Number → Date** to coerce them

**2. Check the trigger**
- Apps Script → **Triggers**
- Should be exactly **one** trigger for `renewalAlerts` — weekly, Monday, 8–9 am
- Delete duplicates

**3. Reproduce locally with the unit test**
```bash
node --test tests/renewal-alerts.test.js
```
All 23 tests should pass. If the `daysUntilRenewal` test fails, there's a timezone issue.

**4. Verify a specific tool manually**
Run this in the Apps Script editor console (⌘+Enter):
```javascript
const rows = readSaasRegister();
const result = findUpcomingRenewalsGas(rows, new Date(), 30);
console.log(JSON.stringify(result, null, 2));
```
Inspect the output to confirm the expected tools appear.

**5. Check seat counts**
Compare `seats_used` column against actual user lists exported from each platform. Update the sheet if counts are stale.

### Fixes

| Cause | Fix |
|-------|-----|
| Dates as text | Re-format `renewal_date` column as dates in Google Sheets |
| Stale seat counts | Update `seats_used` column from platform admin export |
| Duplicate trigger | Delete the extra trigger in the Apps Script Triggers panel |
| Tool in wrong window | Verify `renewal_date` matches the actual contract renewal; update if wrong |

---

## 3. "Webhook stopped firing" (n8n alerts not arriving)

### Symptoms
- No Gmail alert for a high-value order that should have triggered
- n8n execution log shows no runs for the order-alert or inventory-alert workflow
- Execution log shows runs but all fail at "Verify HMAC Signature"

### Likely causes
A. Shopify webhook subscription was deleted or deregistered  
B. `N8N_WEBHOOK_SECRET` in n8n doesn't match the Shopify app's client secret  
C. n8n is not publicly reachable (tunnel expired during development)  
D. The workflow was accidentally deactivated in n8n  
E. Gmail OAuth2 token expired (execution fails at Gmail node, not HMAC node)

### Checks

**1. Confirm the workflow is active**
- n8n → open the workflow → check the toggle in the top-right corner
- Green = active, grey = paused

**2. Check Shopify webhook subscriptions**
```bash
curl -s -H "X-Shopify-Access-Token: YOUR_TOKEN" \
  "https://YOUR_STORE.myshopify.com/admin/api/2024-10/webhooks.json" \
  | jq '[.webhooks[] | {topic, address}]'
```
Confirm `orders/create` and `inventory_levels/update` subscriptions exist and point to your n8n URL.

**3. Verify HMAC secret matches**
```bash
# Re-sign the sample payload with the secret currently in n8n
node scripts/sign-webhook.js YOUR_N8N_SECRET n8n/sample-order.json
# Send to n8n and check execution log
```
If execution fails at HMAC node → secret mismatch. Check `N8N_WEBHOOK_SECRET` in n8n vs. the app's **Client secret** in Shopify Partners → App setup → App credentials.

**4. Test the webhook URL directly**
```bash
# Unsigned request should return 200 (webhook received) but fail at HMAC node
curl -X POST https://YOUR-N8N-DOMAIN/webhook/shopify/order-created \
  -H "Content-Type: application/json" \
  -d '{"test":true}'
# If curl returns connection refused → n8n is not reachable (cause C)
```

**5. Check Gmail credential**
- n8n → **Credentials** → find Gmail OAuth2
- Click **Test** — if it fails, the OAuth token has expired; re-authenticate

**6. Send a signed test payload end-to-end**
```bash
SIG=$(node scripts/sign-webhook.js YOUR_SECRET n8n/sample-order.json)
curl -X POST https://YOUR-N8N-DOMAIN/webhook/shopify/order-created \
  -H "Content-Type: application/json" \
  -H "X-Shopify-Hmac-Sha256: $SIG" \
  --data-binary @n8n/sample-order.json
```
Watch the n8n execution log in real time.

### Fixes

| Cause | Fix |
|-------|-----|
| Webhook deleted | Re-register in Shopify Partners → App → Configuration → Webhooks |
| Secret mismatch | Copy the app Client secret from Shopify Partners → update `N8N_WEBHOOK_SECRET` in n8n |
| n8n unreachable | Re-start the tunnel (`ngrok http 5678`) or redeploy to a public URL; update webhook URLs in Shopify |
| Workflow paused | Toggle workflow to **Active** in n8n |
| Gmail token expired | Re-authenticate Gmail OAuth2 credential in n8n Credentials panel |

---

## Quick-reference: who to check first

| Symptom | First check |
|---------|-------------|
| No email, no execution log entry | Apps Script trigger missing or n8n workflow paused |
| Email says `[ALERT]` with error message | Apps Script execution log → expand the error |
| HMAC failure in n8n | `N8N_WEBHOOK_SECRET` vs Shopify client secret |
| Report rows look wrong | `parseLinkHeader` returning null (pagination stopped early) — run `npm test` |
| Wrong renewal tools in digest | `renewal_date` column formatted as text in sheet |
