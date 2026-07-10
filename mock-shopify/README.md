# Mock Shopify API

A local Express server that faithfully mimics the Shopify Admin REST API surface used by this toolkit. No real credentials needed — all data is seeded deterministically.

## Start

```bash
npm run mock
# → http://localhost:3000
```

## Auth

All requests require the `X-Shopify-Access-Token` header. Default dev token: `test-token` (override via `SHOPIFY_ADMIN_TOKEN` env var).

## Endpoints

| Method | Path | Description |
|--------|------|-------------|
| `GET` | `/admin/api/2024-10/orders.json` | Paginated list of orders |
| `GET` | `/admin/api/2024-10/products.json` | Paginated list of products |

**Query params:** `limit` (default 50, max 250), `page_info` (cursor from `Link` header)

## Example curl commands

```bash
# 1. Fetch first page of orders (default 50)
curl -s -H "X-Shopify-Access-Token: test-token" \
  "http://localhost:3000/admin/api/2024-10/orders.json" | jq '.orders | length'

# 2. Fetch first page with limit=10 and inspect the Link header
curl -si -H "X-Shopify-Access-Token: test-token" \
  "http://localhost:3000/admin/api/2024-10/orders.json?limit=10" \
  | grep -i link

# 3. Walk all pages (grab next cursor from Link header and follow it)
CURSOR=$(curl -si -H "X-Shopify-Access-Token: test-token" \
  "http://localhost:3000/admin/api/2024-10/orders.json?limit=10" \
  | grep -i '^link:' \
  | grep -o 'page_info=[^&>]*' | head -1 | cut -d= -f2)
curl -s -H "X-Shopify-Access-Token: test-token" \
  "http://localhost:3000/admin/api/2024-10/orders.json?limit=10&page_info=$CURSOR" \
  | jq '.orders | length'

# 4. Trigger a 401 (missing token)
curl -s "http://localhost:3000/admin/api/2024-10/orders.json" | jq .

# 5. Trigger a 429 — send 11 rapid requests
for i in $(seq 1 11); do
  curl -s -H "X-Shopify-Access-Token: test-token" \
    "http://localhost:3000/admin/api/2024-10/orders.json?limit=1" > /dev/null
done
curl -si -H "X-Shopify-Access-Token: test-token" \
  "http://localhost:3000/admin/api/2024-10/orders.json" | head -5
```

## Pagination details

Pagination uses Shopify's `Link` header cursor pattern:

```
Link: <http://localhost:3000/admin/api/2024-10/orders.json?limit=10&page_info=TOKEN>; rel="next"
```

- First page: no `page_info` param
- Next pages: extract `page_info` from `rel="next"` in the `Link` header
- Last page: no `rel="next"` in `Link` header
- Cursor is `base64url(JSON({resource, offset}))` — opaque to callers, exactly as Shopify treats it

## Rate limiting

After `MOCK_RATE_LIMIT_AFTER` requests in a 10-second window, the server returns:

```json
HTTP/1.1 429 Too Many Requests
Retry-After: 2

{"errors": "Exceeded 2 calls per second..."}
```
