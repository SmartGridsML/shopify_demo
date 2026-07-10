# Flow: High-Value Order Tagging

## Business purpose

Automatically tags any order totalling €200 or more with `vip-order` so that fulfilment, customer success, and reporting dashboards can filter and prioritise these orders without manual review.

---

## Configuration

### Where to find Flow
Shopify Admin → **Apps** → **Flow** → **Create workflow**

---

### Trigger

| Field | Value |
|-------|-------|
| **Trigger** | Order created |

---

### Condition

Add a condition block immediately after the trigger:

| Field | Operator | Value |
|-------|----------|-------|
| `Order — Total price` | is greater than or equal to | `200` |

> **Currency note:** Flow compares against the order's presentment currency. If your store operates in multiple currencies, consider whether you want to compare against the order total in your store's base currency (`Subtotal price in shop currency`) instead.

---

### Action

| Field | Value |
|-------|-------|
| **Action** | Add order tags |
| **Tags** | `vip-order` |

---

### Full workflow diagram

```
[Trigger] Order created
    │
    ▼
[Condition] Order / Total price ≥ 200
    │ TRUE                   │ FALSE
    ▼                        ▼
[Action]                  (no action)
Add tag: vip-order
```

---

## Test plan

### Setup
1. Go to your development store → **Orders** → **Create order**
2. Add any product and set the quantity so the order total is exactly **€200.00**

### Test case 1 — At threshold (€200)
- **Order total:** €200.00
- **Expected:** `vip-order` tag appears on the order detail page within ~30 seconds of creation

### Test case 2 — Below threshold (€199.99)
- **Order total:** €199.99
- **Expected:** no `vip-order` tag added

### Test case 3 — Well above threshold (€500+)
- **Order total:** any amount ≥ €200
- **Expected:** `vip-order` tag present

### Verifying the tag
1. Open the order in Shopify Admin
2. Scroll to the **Tags** section in the right sidebar
3. Confirm `vip-order` is listed

`[screenshot: order detail with vip-order tag visible]`

---

## Rollback / deactivation

1. Shopify Admin → **Apps** → **Flow** → find "High-Value Order Tagging"
2. Click the workflow → toggle **Status** to **Off**
3. The workflow stops running immediately; previously tagged orders retain their tags
4. To remove existing `vip-order` tags in bulk: use the Shopify bulk order editor or the Admin REST API (`PUT /orders/{id}.json` with `{"order":{"tags":""}}` per order)

> Deactivating the workflow does **not** retroactively untag orders.
