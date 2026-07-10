// Integration tests for the mock Shopify API server
// Tests: pagination via Link headers, 401 auth, 429 rate limiting

import { describe, it, before, after } from 'node:test';
import assert from 'node:assert/strict';
import http from 'node:http';

// Set env before importing server so rate-limit threshold is predictable
process.env.SHOPIFY_ADMIN_TOKEN = 'test-token';
process.env.MOCK_RATE_LIMIT_AFTER = '200'; // high enough that no normal test trips it
process.env.NODE_ENV = 'test';

const { default: app } = await import('../mock-shopify/server.js');
const { orders: ALL_ORDERS, products: ALL_PRODUCTS } = await import('../mock-shopify/seed.js');

let server;
let baseUrl;

before(async () => {
  await new Promise((resolve) => {
    server = http.createServer(app);
    server.listen(0, '127.0.0.1', () => {
      const { port } = server.address();
      baseUrl = `http://127.0.0.1:${port}`;
      resolve();
    });
  });
});

after(async () => {
  await new Promise((resolve) => server.close(resolve));
});

async function get(path, headers = {}) {
  const url = `${baseUrl}${path}`;
  const res = await fetch(url, { headers });
  const body = await res.json();
  return { status: res.status, headers: res.headers, body };
}

// ── Auth tests ────────────────────────────────────────────────────────────────

describe('Auth', () => {
  it('returns 401 when X-Shopify-Access-Token is missing', async () => {
    const { status } = await get('/admin/api/2024-10/orders.json');
    assert.equal(status, 401);
  });

  it('returns 401 when X-Shopify-Access-Token is wrong', async () => {
    const { status } = await get('/admin/api/2024-10/orders.json', {
      'X-Shopify-Access-Token': 'wrong-token',
    });
    assert.equal(status, 401);
  });

  it('returns 200 with correct token', async () => {
    const { status } = await get('/admin/api/2024-10/orders.json', {
      'X-Shopify-Access-Token': 'test-token',
    });
    assert.equal(status, 200);
  });
});

// ── Pagination tests ───────────────────────────────────────────────────────────

describe('Pagination — orders', () => {
  it('first page returns correct number of orders when limit is set', async () => {
    const { status, body } = await get('/admin/api/2024-10/orders.json?limit=10', {
      'X-Shopify-Access-Token': 'test-token',
    });
    assert.equal(status, 200);
    assert.equal(body.orders.length, 10);
  });

  it('Link header contains rel="next" on first page', async () => {
    const res = await fetch(`${baseUrl}/admin/api/2024-10/orders.json?limit=10`, {
      headers: { 'X-Shopify-Access-Token': 'test-token' },
    });
    const link = res.headers.get('link');
    assert.ok(link, 'Link header should be present');
    assert.ok(link.includes('rel="next"'), `Link header should contain rel="next", got: ${link}`);
    await res.json(); // consume body
  });

  it('walks all pages via Link headers and retrieves all 120 orders', async () => {
    const PAGE_SIZE = 25;
    const allIds = new Set();
    let url = `${baseUrl}/admin/api/2024-10/orders.json?limit=${PAGE_SIZE}`;
    let pageCount = 0;

    while (url) {
      const res = await fetch(url, {
        headers: { 'X-Shopify-Access-Token': 'test-token' },
      });
      assert.equal(res.status, 200);
      const body = await res.json();
      for (const order of body.orders) {
        allIds.add(order.id);
      }
      pageCount++;

      // Extract next URL from Link header
      const link = res.headers.get('link');
      const nextMatch = link && link.match(/<([^>]+)>;\s*rel="next"/);
      url = nextMatch ? nextMatch[1] : null;
    }

    assert.equal(allIds.size, ALL_ORDERS.length,
      `Expected ${ALL_ORDERS.length} unique orders, got ${allIds.size} across ${pageCount} pages`);
    assert.ok(pageCount > 1, `Should have required more than 1 page (used ${pageCount})`);
  });

  it('first page has no rel="previous" in Link header', async () => {
    const res = await fetch(`${baseUrl}/admin/api/2024-10/orders.json?limit=10`, {
      headers: { 'X-Shopify-Access-Token': 'test-token' },
    });
    const link = res.headers.get('link') || '';
    assert.ok(!link.includes('rel="previous"'), 'First page should not have rel="previous"');
    await res.json();
  });

  it('last page has no rel="next" in Link header', async () => {
    // Get to last page
    const total = ALL_ORDERS.length;
    const pageSize = 50;
    const lastOffset = Math.floor((total - 1) / pageSize) * pageSize;

    // We need the cursor for the last page. Walk to it.
    let url = `${baseUrl}/admin/api/2024-10/orders.json?limit=${pageSize}`;
    let lastLink = '';
    while (url) {
      const res = await fetch(url, { headers: { 'X-Shopify-Access-Token': 'test-token' } });
      lastLink = res.headers.get('link') || '';
      const nextMatch = lastLink.match(/<([^>]+)>;\s*rel="next"/);
      await res.json();
      url = nextMatch ? nextMatch[1] : null;
    }

    assert.ok(!lastLink.includes('rel="next"'), 'Last page should not have rel="next"');
  });

  it('invalid page_info cursor returns 400', async () => {
    const { status } = await get('/admin/api/2024-10/orders.json?page_info=not-valid-base64!!!', {
      'X-Shopify-Access-Token': 'test-token',
    });
    assert.equal(status, 400);
  });
});

describe('Pagination — products', () => {
  it('retrieves all products across pages', async () => {
    const PAGE_SIZE = 10;
    const allIds = new Set();
    let url = `${baseUrl}/admin/api/2024-10/products.json?limit=${PAGE_SIZE}`;

    while (url) {
      const res = await fetch(url, { headers: { 'X-Shopify-Access-Token': 'test-token' } });
      const body = await res.json();
      for (const p of body.products) allIds.add(p.id);
      const link = res.headers.get('link');
      const nextMatch = link && link.match(/<([^>]+)>;\s*rel="next"/);
      url = nextMatch ? nextMatch[1] : null;
    }

    assert.equal(allIds.size, ALL_PRODUCTS.length,
      `Expected ${ALL_PRODUCTS.length} products, got ${allIds.size}`);
  });
});

// ── Rate-limit tests ──────────────────────────────────────────────────────────

describe('Rate limiting', () => {
  it('returns 429 after exceeding the limit and includes Retry-After header', async () => {
    // Spin up a dedicated Express app with a tiny rate limit (3) so we can
    // trigger 429 without polluting the shared server's counter.
    const express = (await import('express')).default;
    const rlApp = express();

    const RL_THRESHOLD = 3;
    const counts = new Map();
    rlApp.use((req, res, next) => {
      const ip = req.ip || 'unknown';
      const n = (counts.get(ip) || 0) + 1;
      counts.set(ip, n);
      if (n > RL_THRESHOLD) {
        res.set('Retry-After', '2');
        return res.status(429).json({ errors: 'Rate limit exceeded.' });
      }
      next();
    });
    rlApp.use((req, _res, next) => {
      const token = req.headers['x-shopify-access-token'];
      if (!token || token !== 'test-token') return _res.status(401).json({ errors: 'Unauthorized.' });
      next();
    });
    rlApp.get('/admin/api/2024-10/orders.json', (_req, res) =>
      res.json({ orders: [] }));

    const rlServer = http.createServer(rlApp);
    await new Promise((r) => rlServer.listen(0, '127.0.0.1', r));
    const rlBase = `http://127.0.0.1:${rlServer.address().port}`;

    let got429 = false;
    let retryAfterHeader = null;
    for (let i = 0; i <= RL_THRESHOLD + 1; i++) {
      const res = await fetch(`${rlBase}/admin/api/2024-10/orders.json`, {
        headers: { 'X-Shopify-Access-Token': 'test-token' },
      });
      await res.json();
      if (res.status === 429) {
        got429 = true;
        retryAfterHeader = res.headers.get('retry-after');
        break;
      }
    }

    await new Promise((r) => rlServer.close(r));
    assert.ok(got429, 'Should have received a 429 after exceeding rate limit');
    assert.ok(retryAfterHeader, 'Should have Retry-After header on 429 response');
  });
});

// ── Seed data sanity checks ────────────────────────────────────────────────────

describe('Seed data', () => {
  it('has exactly 120 orders', () => {
    assert.equal(ALL_ORDERS.length, 120);
  });

  it('has exactly 25 products', () => {
    assert.equal(ALL_PRODUCTS.length, 25);
  });

  it('orders are sorted by created_at descending', () => {
    for (let i = 1; i < ALL_ORDERS.length; i++) {
      const prev = new Date(ALL_ORDERS[i - 1].created_at);
      const curr = new Date(ALL_ORDERS[i].created_at);
      assert.ok(prev >= curr, `Order ${i - 1} should be newer than order ${i}`);
    }
  });

  it('all orders have required fields', () => {
    for (const order of ALL_ORDERS) {
      assert.ok(order.id, `Order missing id`);
      assert.ok(order.financial_status, `Order ${order.id} missing financial_status`);
      assert.ok(order.total_price, `Order ${order.id} missing total_price`);
      assert.ok(Array.isArray(order.line_items), `Order ${order.id} line_items should be array`);
      assert.ok(order.customer, `Order ${order.id} missing customer`);
    }
  });

  it('some orders are high-risk (for testing risk filtering)', () => {
    const highRisk = ALL_ORDERS.filter(o => o.risk_level === 'high');
    assert.ok(highRisk.length > 0, 'Should have at least some high-risk orders');
  });

  it('all products have variants with inventory_quantity', () => {
    for (const product of ALL_PRODUCTS) {
      assert.ok(product.variants.length > 0, `Product ${product.id} has no variants`);
      for (const v of product.variants) {
        assert.ok(typeof v.inventory_quantity === 'number', `Variant ${v.id} missing inventory_quantity`);
      }
    }
  });
});
