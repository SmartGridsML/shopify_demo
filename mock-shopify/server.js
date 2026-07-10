// Mock Shopify Admin REST API server
// Mimics: GET /admin/api/2024-10/orders.json
//         GET /admin/api/2024-10/products.json
// Features: token auth, cursor pagination (Link header), 429 rate limiting

import express from 'express';
import { orders, products } from './seed.js';

const app = express();
const PORT = process.env.MOCK_PORT || 3000;
const VALID_TOKEN = process.env.SHOPIFY_ADMIN_TOKEN || 'test-token';
const RATE_LIMIT_AFTER = parseInt(process.env.MOCK_RATE_LIMIT_AFTER || '10', 10);

// ── Rate-limit state (per IP, reset every 10 seconds) ────────────────────────
const requestCounts = new Map();
setInterval(() => requestCounts.clear(), 10_000);

function rateLimitMiddleware(req, res, next) {
  const ip = req.ip || 'unknown';
  const count = (requestCounts.get(ip) || 0) + 1;
  requestCounts.set(ip, count);

  if (count > RATE_LIMIT_AFTER) {
    res.set('Retry-After', '2');
    return res.status(429).json({
      errors: 'Exceeded 2 calls per second for api client. Reduce request rates to resume uninterrupted service.',
    });
  }
  next();
}

// ── Auth middleware ───────────────────────────────────────────────────────────
function authMiddleware(req, res, next) {
  const token = req.headers['x-shopify-access-token'];
  if (!token || token !== VALID_TOKEN) {
    return res.status(401).json({ errors: '[API] Invalid API key or access token (unrecognized login or wrong password).' });
  }
  next();
}

// ── Cursor pagination helpers ─────────────────────────────────────────────────
// We encode page cursors as base64(JSON({resource, offset})) to avoid exposing internals.
// The Link header format matches Shopify exactly:
//   <https://host/path?limit=N&page_info=TOKEN>; rel="next"

function encodeCursor(resource, offset) {
  return Buffer.from(JSON.stringify({ resource, offset })).toString('base64url');
}

function decodeCursor(token) {
  try {
    return JSON.parse(Buffer.from(token, 'base64url').toString('utf8'));
  } catch {
    return null;
  }
}

function buildLinkHeader(req, resource, offset, pageSize, totalCount) {
  const base = `http://${req.headers.host}/admin/api/2024-10/${resource}.json`;
  const parts = [];

  if (offset > 0) {
    const prevOffset = Math.max(0, offset - pageSize);
    const prevCursor = encodeCursor(resource, prevOffset);
    parts.push(`<${base}?limit=${pageSize}&page_info=${prevCursor}>; rel="previous"`);
  }
  if (offset + pageSize < totalCount) {
    const nextCursor = encodeCursor(resource, offset + pageSize);
    parts.push(`<${base}?limit=${pageSize}&page_info=${nextCursor}>; rel="next"`);
  }

  return parts.join(', ');
}

function paginatedResponse(req, res, resource, dataset) {
  const limit = Math.min(parseInt(req.query.limit || '50', 10), 250);
  let offset = 0;

  if (req.query.page_info) {
    const cursor = decodeCursor(req.query.page_info);
    if (!cursor || cursor.resource !== resource) {
      return res.status(400).json({ errors: 'Invalid page_info cursor.' });
    }
    offset = cursor.offset;
  }

  const page = dataset.slice(offset, offset + limit);
  const linkHeader = buildLinkHeader(req, resource, offset, limit, dataset.length);

  if (linkHeader) {
    res.set('Link', linkHeader);
  }

  res.json({ [resource]: page });
}

// ── Routes ────────────────────────────────────────────────────────────────────
app.use(rateLimitMiddleware);
app.use(authMiddleware);

app.get('/admin/api/2024-10/orders.json', (req, res) => {
  paginatedResponse(req, res, 'orders', orders);
});

app.get('/admin/api/2024-10/products.json', (req, res) => {
  paginatedResponse(req, res, 'products', products);
});

// ── Start ─────────────────────────────────────────────────────────────────────
if (process.env.NODE_ENV !== 'test') {
  app.listen(PORT, () => {
    console.log(`Mock Shopify API running on http://localhost:${PORT}`);
    console.log(`Token: ${VALID_TOKEN}`);
    console.log(`Orders: ${orders.length} | Products: ${products.length}`);
    console.log(`Rate limit: ${RATE_LIMIT_AFTER} req/10s per IP`);
  });
}

export default app;
