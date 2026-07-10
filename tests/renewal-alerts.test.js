// Unit tests for shared/findUpcomingRenewals.js
// No mock server needed — pure function only.

import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';

import { findUpcomingRenewals } from '../shared/findUpcomingRenewals.js';

const __dir = dirname(fileURLToPath(import.meta.url));

// ── CSV parsing helper (mirrors what the GAS readSaasRegister does) ───────────
function parseCsv(filePath) {
  const lines = readFileSync(filePath, 'utf8').trim().split('\n');
  const headers = lines[0].split(',').map((h) => h.trim());
  return lines.slice(1).map((line) => {
    const values = line.split(',');
    const obj = {};
    headers.forEach((h, i) => { obj[h] = (values[i] || '').trim(); });
    return obj;
  });
}

const REGISTER_PATH = join(__dir, '../templates/saas-register.csv');
const ROWS = parseCsv(REGISTER_PATH);

// Reference date: 2026-07-25 (within 30 days of several Aug renewals in the CSV)
const TODAY = '2026-07-25';

// ── findUpcomingRenewals — core behaviour ─────────────────────────────────────

describe('findUpcomingRenewals — core', () => {
  it('returns upcoming and waste keys', () => {
    const result = findUpcomingRenewals(ROWS, TODAY);
    assert.ok('upcoming' in result, 'should have upcoming key');
    assert.ok('waste' in result, 'should have waste key');
  });

  it('upcoming contains tools renewing within 30 days of 2026-07-25', () => {
    const { upcoming } = findUpcomingRenewals(ROWS, TODAY, 30);
    // Aug-01 renewals (Shopify, Recharge, Google Workspace, Slack) are 7 days away
    const tools = upcoming.map((r) => r.tool);
    assert.ok(tools.includes('Shopify'), `Expected Shopify in upcoming, got: ${tools}`);
    assert.ok(tools.includes('Recharge'), `Expected Recharge in upcoming, got: ${tools}`);
    assert.ok(tools.includes('Google Workspace'));
    assert.ok(tools.includes('Slack'));
  });

  it('upcoming is sorted by renewal_date ascending', () => {
    const { upcoming } = findUpcomingRenewals(ROWS, TODAY, 90);
    for (let i = 1; i < upcoming.length; i++) {
      const prev = new Date(upcoming[i - 1].renewal_date);
      const curr = new Date(upcoming[i].renewal_date);
      assert.ok(prev <= curr, `Row ${i - 1} should come before row ${i} by date`);
    }
  });

  it('daysUntilRenewal is correct for a known date', () => {
    const { upcoming } = findUpcomingRenewals(ROWS, TODAY, 30);
    const shopify = upcoming.find((r) => r.tool === 'Shopify');
    assert.ok(shopify, 'Shopify should be in upcoming');
    // 2026-08-01 minus 2026-07-25 = 7 days
    assert.equal(shopify.daysUntilRenewal, 7);
  });

  it('excludes tools renewing after the window', () => {
    const { upcoming } = findUpcomingRenewals(ROWS, TODAY, 30);
    const tools = upcoming.map((r) => r.tool);
    // Loom renews 2026-11-01 — 99 days away
    assert.ok(!tools.includes('Loom'), 'Loom should not appear in a 30-day window');
    // Retool renews 2026-12-01
    assert.ok(!tools.includes('Retool'), 'Retool should not appear in a 30-day window');
  });

  it('includes tools renewing exactly today (daysUntilRenewal === 0)', () => {
    const rows = [{ tool: 'TestTool', renewal_date: TODAY, seats: 2, seats_used: 2,
                    monthly_cost_eur: 10, owner: 'test', billing_cadence: 'monthly' }];
    const { upcoming } = findUpcomingRenewals(rows, TODAY, 30);
    assert.equal(upcoming.length, 1);
    assert.equal(upcoming[0].daysUntilRenewal, 0);
  });

  it('excludes tools whose renewal date has already passed', () => {
    const rows = [{ tool: 'Expired', renewal_date: '2026-07-01', seats: 2, seats_used: 2,
                    monthly_cost_eur: 10, owner: 'test', billing_cadence: 'monthly' }];
    const { upcoming } = findUpcomingRenewals(rows, TODAY, 30);
    assert.equal(upcoming.length, 0, 'Past renewal dates should not appear');
  });
});

// ── findUpcomingRenewals — waste detection ────────────────────────────────────

describe('findUpcomingRenewals — waste detection', () => {
  it('flags tools where seats_used < 60% of seats', () => {
    const { waste } = findUpcomingRenewals(ROWS, TODAY);
    const tools = waste.map((r) => r.tool);
    // Hotjar: 1/3 = 33% — waste
    assert.ok(tools.includes('Hotjar'), `Expected Hotjar in waste, got: ${tools}`);
    // Loom: 8/20 = 40% — waste
    assert.ok(tools.includes('Loom'), `Expected Loom in waste, got: ${tools}`);
  });

  it('does NOT flag tools at or above 60% utilisation', () => {
    const { waste } = findUpcomingRenewals(ROWS, TODAY);
    const tools = waste.map((r) => r.tool);
    // Shopify: 4/5 = 80% — not waste
    assert.ok(!tools.includes('Shopify'), 'Shopify at 80% should not be flagged');
    // n8n: 2/2 = 100% — not waste
    assert.ok(!tools.includes('n8n'), 'n8n at 100% should not be flagged');
  });

  it('does NOT flag single-seat tools (no meaningful waste signal)', () => {
    const rows = [{ tool: 'Solo', renewal_date: '2026-12-01', seats: 1, seats_used: 0,
                    monthly_cost_eur: 10, owner: 'test', billing_cadence: 'monthly' }];
    const { waste } = findUpcomingRenewals(rows, TODAY);
    assert.equal(waste.length, 0, 'Single-seat tool should not be flagged as waste');
  });

  it('waste entries include utilisationPct rounded to 1dp', () => {
    const { waste } = findUpcomingRenewals(ROWS, TODAY);
    for (const r of waste) {
      assert.ok(typeof r.utilisationPct === 'number', `utilisationPct should be a number for ${r.tool}`);
      const str = String(r.utilisationPct);
      assert.ok(!str.includes('.') || str.split('.')[1].length <= 1,
        `utilisationPct should be max 1dp for ${r.tool}, got ${r.utilisationPct}`);
    }
  });

  it('exactly 59% utilisation triggers waste flag', () => {
    const rows = [{ tool: 'EdgeCase', renewal_date: '2026-12-01', seats: 100, seats_used: 59,
                    monthly_cost_eur: 10, owner: 'test', billing_cadence: 'monthly' }];
    const { waste } = findUpcomingRenewals(rows, TODAY);
    assert.equal(waste.length, 1, '59% utilisation should be flagged');
  });

  it('exactly 60% utilisation does NOT trigger waste flag', () => {
    const rows = [{ tool: 'EdgeCase', renewal_date: '2026-12-01', seats: 100, seats_used: 60,
                    monthly_cost_eur: 10, owner: 'test', billing_cadence: 'monthly' }];
    const { waste } = findUpcomingRenewals(rows, TODAY);
    assert.equal(waste.length, 0, '60% utilisation should not be flagged');
  });
});

// ── findUpcomingRenewals — edge cases ────────────────────────────────────────

describe('findUpcomingRenewals — edge cases', () => {
  it('returns empty lists for empty input', () => {
    const { upcoming, waste } = findUpcomingRenewals([], TODAY);
    assert.equal(upcoming.length, 0);
    assert.equal(waste.length, 0);
  });

  it('skips rows missing tool or renewal_date', () => {
    const rows = [
      { tool: '', renewal_date: '2026-08-01', seats: 2, seats_used: 0 },
      { tool: 'NoDate', renewal_date: '', seats: 2, seats_used: 0 },
    ];
    const { upcoming } = findUpcomingRenewals(rows, TODAY, 30);
    assert.equal(upcoming.length, 0);
  });

  it('windowDays defaults to 30', () => {
    const result30 = findUpcomingRenewals(ROWS, TODAY, 30);
    const resultDefault = findUpcomingRenewals(ROWS, TODAY);
    assert.equal(resultDefault.upcoming.length, result30.upcoming.length);
  });

  it('accepts a Date object as today parameter', () => {
    const { upcoming } = findUpcomingRenewals(ROWS, new Date(TODAY), 30);
    assert.ok(upcoming.length > 0, 'Should work with Date object too');
  });

  it('annual-cadence tool renewing in window appears in upcoming', () => {
    const rows = [{ tool: 'AnnualTool', renewal_date: '2026-08-05', seats: 2, seats_used: 2,
                    monthly_cost_eur: 100, billing_cadence: 'annual', owner: 'test' }];
    const { upcoming } = findUpcomingRenewals(rows, TODAY, 30);
    assert.equal(upcoming.length, 1);
    assert.equal(upcoming[0].tool, 'AnnualTool');
  });
});

// ── CSV file sanity checks ────────────────────────────────────────────────────

describe('saas-register.csv sanity', () => {
  it('has 12 data rows', () => {
    assert.equal(ROWS.length, 12);
  });

  it('all rows have required fields', () => {
    const required = ['tool', 'monthly_cost_eur', 'billing_cadence', 'renewal_date', 'seats', 'seats_used', 'owner'];
    for (const row of ROWS) {
      for (const field of required) {
        assert.ok(row[field], `Row "${row.tool}" missing field: ${field}`);
      }
    }
  });

  it('all renewal_date values are valid ISO dates', () => {
    for (const row of ROWS) {
      const d = new Date(row.renewal_date);
      assert.ok(!isNaN(d), `"${row.tool}" has invalid renewal_date: "${row.renewal_date}"`);
    }
  });

  it('seats_used never exceeds seats for any row', () => {
    for (const row of ROWS) {
      assert.ok(
        Number(row.seats_used) <= Number(row.seats),
        `"${row.tool}" has seats_used (${row.seats_used}) > seats (${row.seats})`
      );
    }
  });

  it('imports cleanly — no empty tool names', () => {
    for (const row of ROWS) {
      assert.ok(row.tool.trim().length > 0, 'Found row with empty tool name');
    }
  });
});
