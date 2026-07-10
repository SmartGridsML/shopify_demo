# Flow: Low-Inventory Alert

## Business purpose

When a product variant's inventory drops below 5 units at any location, immediately email the ops team so they can reorder before stock runs out and orders start failing.

---

## Configuration

### Trigger

| Field | Value |
|-------|-------|
| **Trigger** | Inventory quantity changed |

> This trigger fires whenever Shopify updates an inventory level — on order placement, fulfilment, manual adjustment, or an import.

---

### Condition

| Field | Operator | Value |
|-------|----------|-------|
| `Inventory level — Available quantity` | is less than | `5` |

**Optional additional condition** (recommended — avoids re-alerting on every incremental drop):

| Field | Operator | Value |
|-------|----------|-------|
| `Inventory level — Available quantity` | is greater than or equal to | `0` |

> This prevents the workflow firing for backordered items where `available` is already negative. Adjust the floor to `-1` or remove it if you want to catch those too.

---

### Action — Send internal email

| Field | Value |
|-------|-------|
| **Action** | Send internal email |
| **To** | `ops@yourcompany.com` |
| **Subject** | `⚠️ Low stock: {{inventoryLevel.variant.product.title}} — {{inventoryLevel.available}} remaining` |
| **Body** | See template below |

**Email body template:**
```
Low inventory alert.

Product:   {{inventoryLevel.variant.product.title}}
Variant:   {{inventoryLevel.variant.title}}
SKU:       {{inventoryLevel.variant.sku}}
Location:  {{inventoryLevel.location.name}}
Available: {{inventoryLevel.available}} units

View product: https://{{shop.domain}}/admin/products/{{inventoryLevel.variant.product.legacyResourceId}}

— Shopify Flow (automated)
```

---

### Full workflow diagram

```
[Trigger] Inventory quantity changed
    │
    ▼
[Condition] Inventory level / Available < 5
    AND Available ≥ 0
    │ TRUE                   │ FALSE
    ▼                        ▼
[Action]                  (no action)
Send internal email
```

---

## Test plan

### Setup
1. Go to your development store → **Products** → pick any product with a tracked variant
2. Note the current inventory level

### Test case 1 — Drop below threshold
1. In the Shopify admin: **Products** → select a variant → **Inventory** tab
2. Manually set **Available** to `4` (saves immediately)
3. **Expected:** alert email arrives at ops address within ~30 seconds

### Test case 2 — Already below threshold, drops further
1. Set inventory to `3`, then update to `2`
2. **Expected:** another alert fires (Flow fires on every qualifying change)
3. **Note:** if alert fatigue is a concern, add a **Wait** action (e.g. 6 hours) before the email so repeated drops within a short window only send one alert

### Test case 3 — Above threshold
1. Set inventory to `10`
2. **Expected:** no email sent

### Test case 4 — Negative inventory (backorder)
1. Set inventory to `-1`
2. **Expected (with the ≥ 0 condition):** no email — item is already on backorder and a different process handles that

`[screenshot: ops inbox showing low-stock email with correct product/variant/SKU]`

---

## Rollback / deactivation

1. Shopify Admin → **Apps** → **Flow** → "Low-Inventory Alert" → toggle **Off**
2. No data is modified by this workflow (email only), so there is nothing to undo
3. Reactivate by toggling back **On** — it will resume firing on the next qualifying inventory change
