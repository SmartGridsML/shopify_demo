# Flow: Repeat-Customer Segmentation

## Business purpose

When a customer places their second order, tag them with `repeat-buyer` so that marketing can target them with loyalty campaigns, customer success can prioritise outreach, and reports can distinguish new vs. returning revenue without a third-party CRM.

---

## Configuration

### Trigger

| Field | Value |
|-------|-------|
| **Trigger** | Order created |

---

### Condition

Check that this is exactly the customer's second order (not their third, fourth, etc.) to avoid re-tagging on every subsequent order:

| Field | Operator | Value |
|-------|----------|-------|
| `Order — Customer — Number of orders` | is equal to | `2` |

> `Number of orders` is the customer's **total order count** at the time the order is created. A value of `2` means this is their second order.

**Alternative — tag on any order from 2nd onwards** (simpler, no duplicate tag issues):

Use **is greater than or equal to** `2` if you want the tag applied from the 2nd order forward. Shopify's "Add customer tag" action is idempotent — adding an existing tag has no effect.

---

### Action

| Field | Value |
|-------|-------|
| **Action** | Add customer tags |
| **Tags** | `repeat-buyer` |

> Note: this tags the **customer**, not the order. The tag persists on the customer record across all future orders.

---

### Full workflow diagram

```
[Trigger] Order created
    │
    ▼
[Condition] Order / Customer / Number of orders = 2
    │ TRUE                        │ FALSE
    ▼                             ▼
[Action]                       (no action)
Add customer tag: repeat-buyer
```

---

## Test plan

### Setup
You need a customer account that will place a second order. Use your development store.

### Test case 1 — Second order triggers tag
1. Create a new customer account (or use a test email address)
2. Place a **first order** from that account — confirm no `repeat-buyer` tag on the customer record
3. Place a **second order** from the same account
4. Wait ~30 seconds, then go to **Customers** → find the customer → check the **Tags** section
5. **Expected:** `repeat-buyer` tag is present `[screenshot]`

### Test case 2 — First order does not tag
- After step 2 above, confirm the customer has **no** `repeat-buyer` tag

### Test case 3 — Third order does not re-tag (idempotent)
1. Place a third order from the same customer
2. **Expected:** `repeat-buyer` tag is still present (Shopify doesn't duplicate tags), workflow fires but the tag add is a no-op

### Verifying
1. Shopify Admin → **Customers** → select the customer
2. Check the **Tags** field in the right sidebar `[screenshot]`
3. Alternatively filter the customer list by tag `repeat-buyer` — the customer should appear after the second order

`[screenshot: customer detail page showing repeat-buyer tag after second order]`

---

## Rollback / deactivation

1. Shopify Admin → **Apps** → **Flow** → "Repeat-Customer Segmentation" → toggle **Off**
2. The `repeat-buyer` tag remains on all previously tagged customers — this is intentional (the tag reflects a historical fact)
3. To remove the tag from all customers in bulk: use the Admin API or the Shopify bulk customer editor (filter by tag → select all → remove tag)
4. To re-tag all historical repeat buyers after re-enabling: run a one-time bulk tagging script against `GET /customers.json?orders_count_min=2` using the Admin API
