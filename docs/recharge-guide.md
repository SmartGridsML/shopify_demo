# Recharge Operations Guide

Day-to-day administration of Recharge for a Shopify DTC store: configuring subscription products, managing billing cadences, and building retention flows that reduce voluntary churn.

---

## 1. Configuring a subscription product

### Prerequisites
- Recharge installed and connected to your Shopify store
- Product exists in Shopify admin with at least one variant
- Shopify admin token has `write_products` scope

### Steps

**In Recharge → Products:**

1. Go to **Products → Add product** → search for the Shopify product by name
2. Set **Subscription type:**
   - `Subscribe and save` — customer can also buy one-time (recommended for supplements, consumables)
   - `Subscription only` — forces subscription at checkout (use for curated boxes)
3. Under **Selling plans**, click **Add selling plan:**
   - **Frequency:** e.g. every 1 month, every 2 months — create one entry per cadence you offer
   - **Discount:** e.g. 15% off compared to one-time price
   - **Order cutoff:** how many days before renewal to generate the order (default: 0)
4. Set **Minimum cycles** if you want a commitment period (e.g. 3 months minimum for a bundle)
5. Click **Save and sync to Shopify** — Recharge pushes the selling plan group back to Shopify so it appears at checkout

**Verify in Shopify admin:**
- Product → **Selling plans** tab should show the new plan group
- Preview the product page in your dev store — the "Subscribe & save" toggle must appear and the discounted price must display correctly

---

## 2. Billing cadences

### Standard monthly cadence (most common)

| Setting | Value |
|---------|-------|
| Frequency | Every 1 month |
| Order cutoff | 3 days before renewal |
| Payment retry | Day 1, Day 3, Day 7 after failure |
| Dunning action | Email + card update link on Day 1; pause subscription on Day 8 |

### Quarterly cadence (for high-AOV products)

| Setting | Value |
|---------|-------|
| Frequency | Every 3 months |
| Prepaid option | 3-month prepay at checkout (Recharge: Prepaid subscriptions) |
| Anchor day | Fix renewal to the 1st of the billing month to reduce support load |

### Anchor dates
Use **anchor dates** when you want all customers to renew on the same day (e.g. 1st of month). Go to **Products → Selling plan → Anchor date → Enable**. Useful for box subscriptions where you batch fulfilment.

---

## 3. Retention flows

### Cancellation survey

**Where:** Recharge → **Retention → Cancellation reasons**

1. Enable the cancellation survey — it intercepts customers who click "Cancel subscription" in their portal
2. Add 4–6 reason options (keep it short — every extra option drops completion rate):
   - "Too expensive"
   - "I have too much product"
   - "I want to pause, not cancel"
   - "Product didn't work for me"
   - "Switching to a different brand"
3. Map each reason to a **retention offer:**

| Reason | Offer |
|--------|-------|
| Too expensive | 20% off next 2 renewals |
| Too much product | Skip next order (no cancel) |
| Want to pause | Pause 1–3 months |
| Product didn't work | Free replacement + 1-month pause |
| Switching brands | 25% off (last-resort discount) |

4. Set each offer as a Recharge **discount code** or a **subscription pause** action — do not apply discounts manually

**Test plan:**
- Log in as a test subscriber → Portal → Cancel → verify survey appears
- Select "Too expensive" → verify 20% discount offer displays and applies correctly on accept
- Select "Too much product" → verify skip-next-order flow completes without cancelling

### Winback sequence (post-cancellation)

Recharge does not send winback emails natively — route this through Klaviyo.

**Recharge → Klaviyo integration:**
1. In Recharge → **Integrations → Klaviyo** → enable the integration
2. In Klaviyo → **Flows → Create from scratch → Metric trigger:** `Subscription Cancelled`
3. Build a 3-email sequence:

| Step | Delay | Subject line | Offer |
|------|-------|-------------|-------|
| Email 1 | 3 days | "We noticed you left — what happened?" | Survey link, no offer |
| Email 2 | 10 days | "Come back: 15% off your first order" | One-time discount code (set expiry to 7 days) |
| Email 3 | 21 days | "Last chance — offer expires tomorrow" | Same code, urgency copy |

4. Exit condition: subscriber reactivates (metric: `Subscription Activated`)

**Test plan:**
- Cancel a test subscription in staging → confirm email 1 arrives within 3 days
- Click the reactivation link in email 2 → confirm subscription reactivates and discount applies
- Reactivate before email 3 → confirm email 3 does not send (exit condition)

### Save-the-sale at checkout (failed payment recovery)

**Where:** Recharge → **Retention → Dunning**

1. Configure the dunning schedule (retry attempts before pausing):
   - Day 0: initial charge fails → Recharge sends automatic "payment failed" email with card update link
   - Day 3: retry charge
   - Day 7: retry charge + second email
   - Day 14: mark subscription as paused; send "Your subscription is on hold" email
2. Ensure the customer portal card-update URL is included in all dunning emails — this is the highest-leverage intervention
3. Do **not** cancel immediately on failure — pausing preserves the subscription for reactivation

---

## 4. Quarterly checklist

- [ ] Review active subscription plans — remove any selling plan no longer offered at checkout
- [ ] Check cancellation survey completion rate in Recharge Analytics — if below 40%, reduce number of options
- [ ] Review dunning recovery rate — Recharge → Reports → Dunning. Target > 60% recovery by Day 14
- [ ] Check Klaviyo winback flow performance — open rate, reactivation rate per email step
- [ ] Reconcile Recharge seat count against actual users (compare to `saas-register.csv`)
- [ ] Review billing cadence distribution — are most customers on monthly vs. quarterly?

---

## 5. Common issues

| Issue | Likely cause | Fix |
|-------|-------------|-----|
| Selling plan doesn't appear at checkout | Sync not completed after saving | Products → sync to Shopify; clear Shopify theme cache |
| Discount not applying on retention offer | Code expired or usage limit reached | Recharge → Discounts → check expiry and max uses |
| Cancellation survey not showing | Survey disabled or browser blocking Recharge portal JS | Recharge → Retention → confirm survey is enabled; test in incognito |
| Winback email not firing | Klaviyo metric trigger not receiving Recharge events | Recharge → Klaviyo integration → test event; check Klaviyo event log |
| Dunning emails going to spam | From address not authenticated | Authenticate sending domain with DKIM/SPF in Klaviyo |
| Subscription created but no order generated | Order cutoff set to 0 with anchor date conflict | Move order cutoff to 3 days before renewal; re-test with a future anchor date |
