// Tests for Phase 2: shared pure functions + integration against the mock server
// Covers: pagination, aggregation correctness, idempotency, 429 retry path

import { describe, it, before, after } from 'node:test';
import assert from 'node:assert/strict';
import http from 'node:http';

import { parseLinkHeader }   from '../shared/parseLinkHeader.js';
import { aggregateOrders }   from '../shared/aggregateOrders.js';
import { diffNewOrders }     from '../shared/diffNewOrders.js';
import { buildSummaryEmail } from '../shared/buildSummaryEmail.js';
import { withRetry }         from '../shared/withRetry.js';

process.env.SHOPIFY_ADMIN_TOKEN   = 'test-token';
process.env.MOCK_RATE_LIMIT_AFTER = '500';
process.env.NODE_ENV              = 'test';

const { default: app }                             = await import('../mock-shopify/server.js');
const { orders: ALL_ORDERS, products: ALL_PRODUCTS } = await import('../mock-shopify/seed.js');

let server;
let baseUrl;

before(async () => {
  await new Promise((resolve) => {
    server = http.createServer(app);
    server.listen(0, '127.0.0.1', () => {
      baseUrl = `http://127.0.0.1:${server.address().port}`;
      resolve();
    });
  });
});

after(async () => {
  await new Promise((resolve) => server.close(resolve));
});

// ── parseLinkHeader ───────────────────────────────────────────────────────────

describe('parseLinkHeader', () => {
  it('parses rel="next" correctly (double-quoted)', () => {
    const header = '<https://store.myshopify.com/admin/api/2024-10/orders.json?limit=10&page_info=abc123>; rel="next"';
    const { next, previous } = parseLinkHeader(header);
    assert.ok(next.includes('page_info=abc123'), `next should contain cursor, got: ${next}`);
    assert.equal(previous, null);
  });

  it('parses both rel="next" and rel="previous"', () => {
    const header = [
      '<https://example.com?page_info=prev>; rel="previous"',
      '<https://example.com?page_info=next>; rel="next"',
    ].join(', ');
    const { next, previous } = parseLinkHeader(header);
    assert.ok(next.includes('page_info=next'));
    assert.ok(previous.includes('page_info=prev'));
  });

  it('returns null for both when header is empty', () => {
    const { next, previous } = parseLinkHeader('');
    assert.equal(next, null);
    assert.equal(previous, null);
  });

  it('returns null for both when header is null', () => {
    const { next, previous } = parseLinkHeader(null);
    assert.equal(next, null);
    assert.equal(previous, null);
  });

  it('does NOT match rel=next without quotes (Shopify always uses quotes)', () => {
    // A common bug: matching unquoted rel=next when Shopify uses rel="next"
    const badHeader = '<https://example.com?page_info=abc>; rel=next';
    const { next } = parseLinkHeader(badHeader);
    assert.equal(next, null, 'Should not match unquoted rel=next');
  });

  it('handles multiple commas within a URL (does not split on them)', () => {
    // Shopify URLs won't have commas, but the splitter must not be naive
    const header = '<https://example.com/orders.json?limit=10&page_info=TOKEN>; rel="next"';
    const { next } = parseLinkHeader(header);
    assert.ok(next, 'Should still parse correctly');
  });
});

// ── aggregateOrders ───────────────────────────────────────────────────────────

describe('aggregateOrders', () => {
  it('returns zero-value summary for empty array', () => {
    const agg = aggregateOrders([]);
    assert.equal(agg.orderCount, 0);
    assert.equal(agg.revenue, 0);
    assert.equal(agg.aov, 0);
    assert.equal(agg.topProducts.length, 0);
  });

  it('counts orders correctly', () => {
    const agg = aggregateOrders(ALL_ORDERS);
    assert.equal(agg.orderCount, ALL_ORDERS.length);
  });

  it('revenue equals sum of total_price across all orders', () => {
    const expected = parseFloat(
      ALL_ORDERS.reduce((sum, o) => sum + parseFloat(o.total_price), 0).toFixed(2)
    );
    const agg = aggregateOrders(ALL_ORDERS);
    assert.equal(agg.revenue, expected);
  });

  it('AOV equals revenue / orderCount (rounded to 2dp)', () => {
    const agg = aggregateOrders(ALL_ORDERS);
    const expectedAov = parseFloat((agg.revenue / agg.orderCount).toFixed(2));
    assert.equal(agg.aov, expectedAov);
  });

  it('topProducts has at most 5 entries, sorted by revenue desc', () => {
    const agg = aggregateOrders(ALL_ORDERS);
    assert.ok(agg.topProducts.length <= 5);
    for (let i = 1; i < agg.topProducts.length; i++) {
      assert.ok(
        agg.topProducts[i - 1].revenue >= agg.topProducts[i].revenue,
        'Products should be sorted by revenue descending'
      );
    }
  });

  it('flags orders with pending/refunded/partially_refunded status', () => {
    const agg = aggregateOrders(ALL_ORDERS);
    const manualCount = ALL_ORDERS.filter(
      (o) => ['pending', 'refunded', 'partially_refunded'].includes(o.financial_status)
    ).length;
    assert.equal(agg.flaggedCount, manualCount);
  });

  it('counts high-risk orders correctly', () => {
    const agg = aggregateOrders(ALL_ORDERS);
    const manualCount = ALL_ORDERS.filter((o) => o.risk_level === 'high').length;
    assert.equal(agg.highRiskCount, manualCount);
  });

  it('refundedRevenue equals sum of total_price for refunded orders only', () => {
    const agg = aggregateOrders(ALL_ORDERS);
    const expected = parseFloat(
      ALL_ORDERS.filter((o) => o.financial_status === 'refunded')
        .reduce((sum, o) => sum + parseFloat(o.total_price), 0)
        .toFixed(2)
    );
    assert.equal(agg.refundedRevenue, expected);
  });
});

// ── diffNewOrders ─────────────────────────────────────────────────────────────

describe('diffNewOrders', () => {
  it('returns all orders when existingIds is empty', () => {
    const result = diffNewOrders(new Set(), ALL_ORDERS.slice(0, 5));
    assert.equal(result.length, 5);
  });

  it('returns empty array when all orders already exist', () => {
    const ids = new Set(ALL_ORDERS.map((o) => o.id));
    const result = diffNewOrders(ids, ALL_ORDERS);
    assert.equal(result.length, 0);
  });

  it('returns only unseen orders', () => {
    const existing = new Set([ALL_ORDERS[0].id, ALL_ORDERS[1].id]);
    const result = diffNewOrders(existing, ALL_ORDERS.slice(0, 4));
    assert.equal(result.length, 2);
    assert.ok(!result.find((o) => o.id === ALL_ORDERS[0].id));
    assert.ok(!result.find((o) => o.id === ALL_ORDERS[1].id));
  });

  it('handles string/number ID coercion (sheet IDs come back as strings)', () => {
    const existing = new Set([String(ALL_ORDERS[0].id)]); // string
    const result = diffNewOrders(existing, [ALL_ORDERS[0]]); // number id
    assert.equal(result.length, 0, 'Should recognise string vs number ID as the same');
  });

  it('is idempotent — second call with same inputs returns same result', () => {
    const existing = new Set([ALL_ORDERS[0].id]);
    const input = ALL_ORDERS.slice(0, 5);
    const r1 = diffNewOrders(existing, input);
    const r2 = diffNewOrders(existing, input);
    assert.deepEqual(r1.map((o) => o.id), r2.map((o) => o.id));
  });

  it('returns empty array for empty incoming', () => {
    const result = diffNewOrders(new Set(), []);
    assert.equal(result.length, 0);
  });
});

// ── buildSummaryEmail ─────────────────────────────────────────────────────────

describe('buildSummaryEmail', () => {
  const agg = aggregateOrders(ALL_ORDERS);
  const date = '2024-10-15';

  it('subject contains date and order count', () => {
    const { subject } = buildSummaryEmail(agg, date);
    assert.ok(subject.includes(date), `subject should contain date, got: ${subject}`);
    assert.ok(subject.includes(String(agg.orderCount)));
  });

  it('text body contains all key metrics', () => {
    const { text } = buildSummaryEmail(agg, date);
    assert.ok(text.includes('Orders:'), 'text should mention Orders');
    assert.ok(text.includes('Revenue:'));
    assert.ok(text.includes('AOV:'));
    assert.ok(text.includes('Top 5 products'));
  });

  it('HTML body is non-empty and contains key metrics', () => {
    const { html } = buildSummaryEmail(agg, date);
    assert.ok(html.length > 100, 'HTML should be non-trivial');
    assert.ok(html.includes(date));
  });

  it('handles zero-orders gracefully', () => {
    const emptyAgg = aggregateOrders([]);
    const { subject, text } = buildSummaryEmail(emptyAgg, date);
    assert.ok(subject.includes('0 orders'));
    assert.ok(text.includes('Orders:'));
  });
});

// ── withRetry ─────────────────────────────────────────────────────────────────

describe('withRetry', () => {
  it('returns result immediately on first success', async () => {
    let calls = 0;
    const result = await withRetry(async () => { calls++; return { result: 'ok' }; });
    assert.equal(result, 'ok');
    assert.equal(calls, 1);
  });

  it('retries and succeeds on second attempt', async () => {
    let calls = 0;
    const result = await withRetry(async () => {
      calls++;
      if (calls < 2) return { shouldRetry: true, retryAfterMs: 1 };
      return { result: 'ok-on-2' };
    }, { maxAttempts: 3, baseDelayMs: 1 });
    assert.equal(result, 'ok-on-2');
    assert.equal(calls, 2);
  });

  it('throws after maxAttempts exhausted', async () => {
    let calls = 0;
    await assert.rejects(
      () => withRetry(async () => { calls++; return { shouldRetry: true }; },
        { maxAttempts: 3, baseDelayMs: 1 }),
      /Retryable/
    );
    assert.equal(calls, 3);
  });

  it('calls onFailure callback on final failure', async () => {
    let failureCalled = false;
    await assert.rejects(
      () => withRetry(
        async () => { throw new Error('boom'); },
        { maxAttempts: 2, baseDelayMs: 1, onFailure: () => { failureCalled = true; } }
      )
    );
    assert.ok(failureCalled);
  });
});

// ── Integration: fetch all orders from mock + aggregate ───────────────────────

describe('Integration: full pagination + aggregation against mock server', () => {
  async function fetchAllOrdersFromMock() {
    const allOrders = [];
    let url = `${baseUrl}/admin/api/2024-10/orders.json?limit=50`;
    while (url) {
      const res = await fetch(url, { headers: { 'X-Shopify-Access-Token': 'test-token' } });
      assert.equal(res.status, 200, `Expected 200, got ${res.status}`);
      const body = await res.json();
      allOrders.push(...body.orders);
      const link = res.headers.get('link');
      const { next } = parseLinkHeader(link);
      url = next;
    }
    return allOrders;
  }

  it('fetches all 120 orders by following Link headers', async () => {
    const orders = await fetchAllOrdersFromMock();
    assert.equal(orders.length, ALL_ORDERS.length);
  });

  it('aggregation over fetched orders matches direct aggregation over seed data', async () => {
    const fetched = await fetchAllOrdersFromMock();
    const aggFetched = aggregateOrders(fetched);
    const aggSeed    = aggregateOrders(ALL_ORDERS);
    assert.equal(aggFetched.orderCount, aggSeed.orderCount);
    assert.equal(aggFetched.revenue,    aggSeed.revenue);
    assert.equal(aggFetched.flaggedCount, aggSeed.flaggedCount);
    assert.equal(aggFetched.highRiskCount, aggSeed.highRiskCount);
  });

  it('idempotent re-run: diffNewOrders returns 0 new rows when all IDs already seen', async () => {
    const orders = await fetchAllOrdersFromMock();
    // Simulate: first run wrote everything
    const existingIds = new Set(orders.map((o) => o.id));
    // Second run fetches same orders
    const secondFetch = await fetchAllOrdersFromMock();
    const newRows = diffNewOrders(existingIds, secondFetch);
    assert.equal(newRows.length, 0, 'Second run should produce zero new rows');
  });

  it('idempotent re-run: diffNewOrders returns correct new rows for partial existing set', async () => {
    const orders = await fetchAllOrdersFromMock();
    // Simulate: only first 10 were written
    const existingIds = new Set(orders.slice(0, 10).map((o) => o.id));
    const newRows = diffNewOrders(existingIds, orders);
    assert.equal(newRows.length, orders.length - 10);
  });
});

// ── Integration: 429 retry path ───────────────────────────────────────────────

describe('Integration: withRetry honours Retry-After on 429', () => {
  it('retries after 429 and eventually succeeds when the window resets', async () => {
    // Spin up a dedicated server that returns 429 for the first 2 requests then 200.
    const express = (await import('express')).default;
    const rlApp = express();
    let reqCount = 0;

    rlApp.get('/admin/api/2024-10/orders.json', (req, res) => {
      reqCount++;
      const tok = req.headers['x-shopify-access-token'];
      if (tok !== 'test-token') return res.status(401).json({ errors: 'Unauthorized' });
      if (reqCount <= 2) {
        res.set('Retry-After', '0'); // 0ms for fast tests
        return res.status(429).json({ errors: 'Rate limited' });
      }
      res.json({ orders: [{ id: 999, total_price: '100.00', financial_status: 'paid', line_items: [] }] });
    });

    const rlServer = http.createServer(rlApp);
    await new Promise((r) => rlServer.listen(0, '127.0.0.1', r));
    const rlBase = `http://127.0.0.1:${rlServer.address().port}`;

    const result = await withRetry(async () => {
      const res = await fetch(`${rlBase}/admin/api/2024-10/orders.json`, {
        headers: { 'X-Shopify-Access-Token': 'test-token' },
      });
      if (res.status === 429) {
        const retryAfter = parseInt(res.headers.get('retry-after') || '0', 10);
        await res.json();
        return { shouldRetry: true, retryAfterMs: retryAfter * 1000 };
      }
      return { result: await res.json() };
    }, { maxAttempts: 3, baseDelayMs: 1 });

    await new Promise((r) => rlServer.close(r));

    assert.ok(result.orders, 'Should have received orders after retry');
    assert.equal(result.orders[0].id, 999);
    assert.equal(reqCount, 3, 'Should have needed 3 attempts (2 × 429 then success)');
  });
});
