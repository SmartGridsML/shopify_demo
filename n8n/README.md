# n8n Workflows

Two event-driven workflows that receive Shopify webhooks and send Gmail alerts.

| Workflow | File | Trigger | Alert condition |
|----------|------|---------|----------------|
| Order alert | `order-alert.workflow.json` | `orders/create` | total > €200 **or** risk_level = high |
| Inventory alert | `inventory-alert.workflow.json` | `inventory_levels/update` | available < 5 |

---

## Prerequisites

- n8n instance (Cloud or self-hosted, v1.0+)
- A Gmail OAuth2 credential configured in n8n
- A Shopify custom app with webhook subscriptions (see below)

---

## Importing the workflows

1. Open your n8n instance → **Workflows** → **Import from file**
2. Select `order-alert.workflow.json` → Import
3. Repeat for `inventory-alert.workflow.json`
4. In each workflow, open the **Gmail** node and update the credential ID to your own Gmail OAuth2 credential

---

## Environment variables / credentials

Set these in n8n (**Settings → Environment Variables** for n8n Cloud, or `N8N_ENV_*` in your `.env` for self-hosted):

| Variable | Description |
|----------|-------------|
| `N8N_WEBHOOK_SECRET` | Shopify app client secret — used for HMAC verification |
| `ALERT_EMAIL` | Recipient address for all alert emails |

---

## Registering webhooks on your Shopify custom app

1. Go to Shopify Partners → Your App → **Configuration** → **Webhooks**
2. Add a subscription for `orders/create`:
   - URL: `https://YOUR-N8N-DOMAIN/webhook/shopify/order-created`
   - Format: JSON
3. Add a subscription for `inventory_levels/update`:
   - URL: `https://YOUR-N8N-DOMAIN/webhook/shopify/inventory-update`
   - Format: JSON
4. The **HMAC secret** Shopify uses is your app's **Client secret** (visible in the App credentials tab). Set this as `N8N_WEBHOOK_SECRET` in n8n.

> For local development, use [ngrok](https://ngrok.com/) or the Shopify CLI tunnel to expose your n8n instance.

---

## Testing with curl

### Step 1 — Generate a signed payload

```bash
# Sign the sample order payload
SIG=$(node scripts/sign-webhook.js YOUR_WEBHOOK_SECRET n8n/sample-order.json)
echo "Signature: $SIG"
```

### Step 2 — Send the signed request

```bash
# Order created — should trigger alert (total: 248.50, risk: high)
curl -X POST https://YOUR-N8N-DOMAIN/webhook/shopify/order-created \
  -H "Content-Type: application/json" \
  -H "X-Shopify-Topic: orders/create" \
  -H "X-Shopify-Hmac-Sha256: $SIG" \
  -H "X-Shopify-Shop-Domain: example.myshopify.com" \
  --data-binary @n8n/sample-order.json
```

```bash
# Inventory update — available: 3, should trigger alert (< 5)
SIG=$(node scripts/sign-webhook.js YOUR_WEBHOOK_SECRET n8n/sample-inventory.json)
curl -X POST https://YOUR-N8N-DOMAIN/webhook/shopify/inventory-update \
  -H "Content-Type: application/json" \
  -H "X-Shopify-Topic: inventory_levels/update" \
  -H "X-Shopify-Hmac-Sha256: $SIG" \
  -H "X-Shopify-Shop-Domain: example.myshopify.com" \
  --data-binary @n8n/sample-inventory.json
```

```bash
# Test HMAC rejection — wrong secret should cause the Code node to throw
curl -X POST https://YOUR-N8N-DOMAIN/webhook/shopify/order-created \
  -H "Content-Type: application/json" \
  -H "X-Shopify-Topic: orders/create" \
  -H "X-Shopify-Hmac-Sha256: invalidsignature==" \
  --data-binary @n8n/sample-order.json
# Expect: workflow execution fails at "Verify HMAC Signature" node
```

### Step 3 — Verify the signature locally (unit check)

```bash
# Confirm sign-webhook.js output verifies against the same secret
node --input-type=module --eval "
import { verifyShopifyWebhook, signWebhookPayload } from './shared/verifyShopifyWebhook.js';
import { readFileSync } from 'node:fs';
const body = readFileSync('n8n/sample-order.json', 'utf8');
const secret = 'YOUR_WEBHOOK_SECRET';
const sig = signWebhookPayload(body, secret);
console.log('Signature:', sig);
console.log('Valid:', verifyShopifyWebhook(body, sig, secret)); // → true
console.log('Tampered:', verifyShopifyWebhook(body + ' ', sig, secret)); // → false
"
```

---

## HMAC verification — how it works

Each workflow's **Verify HMAC Signature** Code node:

1. Reads the raw request body (before JSON parsing — body must not be mutated)
2. Computes `HMAC-SHA256(rawBody, N8N_WEBHOOK_SECRET)` and base64-encodes it
3. Compares against `X-Shopify-Hmac-Sha256` header using `crypto.timingSafeEqual`
4. Throws on mismatch — n8n marks the execution failed and does not proceed to Gmail

The same logic lives in `shared/verifyShopifyWebhook.js` for unit testing.
