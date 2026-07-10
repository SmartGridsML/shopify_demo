# shopify-ops-toolkit

Portfolio project demonstrating e-commerce operations engineering: Shopify automation, Google Apps Script integrations, n8n event-driven workflows, and operational documentation.

> **Built with AI, verified by me** — see [that section](#built-with-ai-verified-by-me) for details.

---

## Architecture

```mermaid
graph TD
    A[Shopify Store] -->|orders/create webhook| B[n8n]
    A -->|inventory_levels/update webhook| B
    A -->|Flow automations| A
    B -->|high-value / high-risk filter| C[Gmail alert]
    B -->|low inventory filter| C
    D[Apps Script — daily trigger] -->|REST API + pagination| A
    D -->|append rows| E[Google Sheets report]
    D -->|summary email| C
    F[Apps Script — weekly trigger] -->|reads| G[SaaS Register Sheet]
    F -->|renewal / waste alerts| C
    H[Docs & Runbooks] -.->|guides| A
    H -.->|guides| B
    H -.->|guides| D
```

---

## Quickstart

```bash
# 1. Install dependencies
npm install

# 2. Start the mock Shopify API (port 3000)
npm run mock

# 3. Run all tests (in a second terminal)
npm test
```

No real credentials needed — tests run entirely against the local mock server.

---

## Components

| Directory | What it does |
|-----------|-------------|
| [`/mock-shopify`](./mock-shopify/) | Express mock of the Shopify Admin REST API — pagination, auth, rate-limiting |
| [`/shared`](./shared/) | Pure JS business-logic functions used by both Node tests and Apps Script |
| [`/apps-script`](./apps-script/) | Daily sales report + renewal alerts (clasp-deployed to Google Apps Script) |
| [`/n8n`](./n8n/) | Importable workflow JSON exports for event-driven order/inventory alerts |
| [`/flow-automations`](./flow-automations/) | Markdown config guides for 4 Shopify Flow automations |
| [`/templates`](./templates/) | CSV templates: SaaS register, access matrix |
| [`/docs`](./docs/) | Runbook, script inventory, testing guide |
| [`/scripts`](./scripts/) | Utility scripts (e.g. HMAC webhook signer) |

---

## Built with AI, verified by me

This project was developed with Claude Code assistance. One concrete example where AI-generated code required correction: the initial `parseLinkHeader` implementation matched on `rel=next` (no quotes) and missed Shopify's actual format `rel="next"` (with quotes), causing pagination to silently stop after the first page. Caught by the integration test that asserts all 120 seeded orders are retrieved across pages.

---

## At real scale I would…

- **Reporting pipeline**: replace the Apps Script pull model with a warehouse (BigQuery / Redshift) fed by Shopify's bulk operations GraphQL API or a CDC connector — polling REST is fine for a dev store, not for millions of orders.
- **Retry queues**: use a proper queue (SQS, Cloud Tasks) instead of in-process exponential backoff, so transient failures survive process restarts.
- **Secrets management**: move all credentials to a secrets manager (GCP Secret Manager, AWS Secrets Manager) — Script Properties are fine for a single-team tool, not for a shared platform.
- **Webhook reliability**: store raw payloads before processing (at-least-once delivery) and deduplicate by `X-Shopify-Webhook-Id`.
