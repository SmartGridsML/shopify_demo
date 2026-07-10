# Flow: Fraud Flag — High-Risk Order Hold

## Business purpose

When Shopify's fraud analysis marks an order as high risk, automatically tag it with `fraud-risk`, send an internal email alert to the ops team, and add a fulfilment hold note so the order is not dispatched before a human review.

---

## Configuration

### Trigger

| Field | Value |
|-------|-------|
| **Trigger** | Order created |

---

### Condition

| Field | Operator | Value |
|-------|----------|-------|
| `Order — Risk level` | is equal to | `HIGH` |

> Shopify sets risk level to `HIGH`, `MEDIUM`, or `LOW`. This workflow fires only on `HIGH`. If you also want to catch `MEDIUM`, add a second condition branch with `OR`.

---

### Actions (run in sequence)

#### Action 1 — Tag the order

| Field | Value |
|-------|-------|
| **Action** | Add order tags |
| **Tags** | `fraud-risk` |

#### Action 2 — Send internal email alert

| Field | Value |
|-------|-------|
| **Action** | Send internal email |
| **To** | `ops@yourcompany.com` *(replace with your ops email)* |
| **Subject** | `[FRAUD RISK] Order {{order.name}} — {{order.customer.displayName}}` |
| **Body** | See template below |

**Email body template:**
```
A high-risk order has been flagged for review.

Order:       {{order.name}}
Customer:    {{order.customer.displayName}} ({{order.email}})
Total:       {{order.totalPriceSet.shopMoney.amount}} {{order.totalPriceSet.shopMoney.currencyCode}}
Risk level:  {{order.riskLevel}}
Created:     {{order.createdAt}}

View order: https://{{shop.domain}}/admin/orders/{{order.legacyResourceId}}

Please review before fulfilling.
— Shopify Flow (automated)
```

#### Action 3 — Add a fulfilment hold note

| Field | Value |
|-------|-------|
| **Action** | Add order note |
| **Note** | `⚠️ HOLD — Flagged as high risk by Shopify fraud analysis. Do not fulfil until reviewed by ops team. Flagged: {{order.createdAt}}` |

---

### Full workflow diagram

```
[Trigger] Order created
    │
    ▼
[Condition] Order / Risk level = HIGH
    │ TRUE                        │ FALSE
    ▼                             ▼
[Action 1] Add tag: fraud-risk  (no action)
    │
    ▼
[Action 2] Send internal email
    │
    ▼
[Action 3] Add fulfilment hold note
```

---

## Test plan

### Setup
Shopify's test payment gateway can simulate fraud risk levels. In your development store:

1. Go to **Settings → Payments** → ensure **Bogus Gateway** or **Shopify Payments test mode** is active
2. Create a test order and complete checkout using card number `1` (triggers payment failure patterns)
3. Alternatively, use the Shopify CLI to trigger an order with a specific risk payload:
   ```bash
   shopify app webhook trigger --topic=orders/create
   ```
   Then manually set the risk level via Admin API if needed for testing.

### Test case 1 — High-risk order
- **Risk level:** `HIGH`
- **Expected results (within ~30 seconds):**
  - `fraud-risk` tag on the order
  - Internal email received at ops address
  - Order note contains "HOLD" text

### Test case 2 — Low/medium-risk order
- **Risk level:** `LOW` or `MEDIUM`
- **Expected:** none of the three actions fire

### Verifying
1. Open the flagged order → **Tags** sidebar → confirm `fraud-risk`
2. Open the **Timeline** section → confirm the note appears
3. Check ops inbox for the alert email `[screenshot]`

`[screenshot: order detail with fraud-risk tag and hold note in timeline]`

---

## Rollback / deactivation

1. Shopify Admin → **Apps** → **Flow** → "Fraud Flag" → toggle **Off**
2. Orders already tagged retain their `fraud-risk` tag and note — these serve as an audit trail and should be reviewed before removal
3. To clear hold notes in bulk: use the Admin API `PUT /orders/{id}.json` with `{"order":{"note":""}}` — do this only after confirming each order is legitimate
