// Unit tests for shared/verifyShopifyWebhook.js and scripts/sign-webhook.js output

import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';

import { verifyShopifyWebhook, signWebhookPayload } from '../shared/verifyShopifyWebhook.js';

const __dir = dirname(fileURLToPath(import.meta.url));
const ROOT = join(__dir, '..');

const SECRET = 'test-webhook-secret-for-unit-tests';
const SAMPLE_ORDER = readFileSync(join(ROOT, 'n8n/sample-order.json'), 'utf8');
const SAMPLE_INVENTORY = readFileSync(join(ROOT, 'n8n/sample-inventory.json'), 'utf8');

// ── verifyShopifyWebhook ──────────────────────────────────────────────────────

describe('verifyShopifyWebhook', () => {
  it('returns true for a correctly signed payload (string body)', () => {
    const sig = signWebhookPayload(SAMPLE_ORDER, SECRET);
    assert.ok(verifyShopifyWebhook(SAMPLE_ORDER, sig, SECRET));
  });

  it('returns true for a correctly signed payload (Buffer body)', () => {
    const body = Buffer.from(SAMPLE_ORDER, 'utf8');
    const sig = signWebhookPayload(body, SECRET);
    assert.ok(verifyShopifyWebhook(body, sig, SECRET));
  });

  it('returns false when signature is wrong', () => {
    const sig = signWebhookPayload(SAMPLE_ORDER, SECRET);
    const tampered = sig.slice(0, -4) + 'AAAA';
    assert.ok(!verifyShopifyWebhook(SAMPLE_ORDER, tampered, SECRET));
  });

  it('returns false when body is tampered (even one byte)', () => {
    const sig = signWebhookPayload(SAMPLE_ORDER, SECRET);
    assert.ok(!verifyShopifyWebhook(SAMPLE_ORDER + ' ', sig, SECRET));
  });

  it('returns false when secret is wrong', () => {
    const sig = signWebhookPayload(SAMPLE_ORDER, SECRET);
    assert.ok(!verifyShopifyWebhook(SAMPLE_ORDER, sig, 'wrong-secret'));
  });

  it('returns false when signature is empty string', () => {
    assert.ok(!verifyShopifyWebhook(SAMPLE_ORDER, '', SECRET));
  });

  it('returns false when body is empty', () => {
    const sig = signWebhookPayload('', SECRET);
    assert.ok(!verifyShopifyWebhook('', sig, SECRET));
  });

  it('returns false when any argument is null/undefined', () => {
    const sig = signWebhookPayload(SAMPLE_ORDER, SECRET);
    assert.ok(!verifyShopifyWebhook(null, sig, SECRET));
    assert.ok(!verifyShopifyWebhook(SAMPLE_ORDER, null, SECRET));
    assert.ok(!verifyShopifyWebhook(SAMPLE_ORDER, sig, null));
  });

  it('is not fooled by a signature of the right length but wrong value', () => {
    const sig = signWebhookPayload(SAMPLE_ORDER, SECRET);
    // Same base64 length, different content
    const fakeSig = Buffer.from('x'.repeat(32)).toString('base64');
    assert.equal(fakeSig.length, sig.length, 'test premise: lengths match');
    assert.ok(!verifyShopifyWebhook(SAMPLE_ORDER, fakeSig, SECRET));
  });

  it('works with inventory payload', () => {
    const sig = signWebhookPayload(SAMPLE_INVENTORY, SECRET);
    assert.ok(verifyShopifyWebhook(SAMPLE_INVENTORY, sig, SECRET));
  });
});

// ── signWebhookPayload ─���──────────────────────────────────────────────────────

describe('signWebhookPayload', () => {
  it('returns a non-empty base64 string', () => {
    const sig = signWebhookPayload('{"id":1}', SECRET);
    assert.ok(sig.length > 0);
    assert.ok(/^[A-Za-z0-9+/]+=*$/.test(sig), `Should be valid base64, got: ${sig}`);
  });

  it('is deterministic — same inputs always produce same signature', () => {
    const s1 = signWebhookPayload(SAMPLE_ORDER, SECRET);
    const s2 = signWebhookPayload(SAMPLE_ORDER, SECRET);
    assert.equal(s1, s2);
  });

  it('different secrets produce different signatures', () => {
    const s1 = signWebhookPayload(SAMPLE_ORDER, 'secret-a');
    const s2 = signWebhookPayload(SAMPLE_ORDER, 'secret-b');
    assert.notEqual(s1, s2);
  });

  it('different bodies produce different signatures', () => {
    const s1 = signWebhookPayload('{"id":1}', SECRET);
    const s2 = signWebhookPayload('{"id":2}', SECRET);
    assert.notEqual(s1, s2);
  });
});

// ── sign-webhook.js CLI ───────────────────────────────────────────────────────

describe('scripts/sign-webhook.js CLI', () => {
  it('produces a signature that verifyShopifyWebhook accepts', () => {
    const signScript = join(ROOT, 'scripts/sign-webhook.js');
    const samplePath = join(ROOT, 'n8n/sample-order.json');

    const cliSig = execFileSync(process.execPath, [signScript, SECRET, samplePath])
      .toString().trim();

    assert.ok(cliSig.length > 0, 'CLI should output a signature');
    assert.ok(
      verifyShopifyWebhook(SAMPLE_ORDER, cliSig, SECRET),
      `CLI signature should verify: got "${cliSig}"`
    );
  });

  it('produces the same signature as signWebhookPayload for the same input', () => {
    const signScript = join(ROOT, 'scripts/sign-webhook.js');
    const samplePath = join(ROOT, 'n8n/sample-inventory.json');

    const cliSig = execFileSync(process.execPath, [signScript, SECRET, samplePath])
      .toString().trim();
    const libSig = signWebhookPayload(SAMPLE_INVENTORY, SECRET);

    assert.equal(cliSig, libSig, 'CLI and library must produce identical signatures');
  });
});

// ── Sample payload sanity ─────────────────────────────────────────────────────

describe('Sample payload files', () => {
  it('sample-order.json is valid JSON with required fields', () => {
    const order = JSON.parse(SAMPLE_ORDER);
    assert.ok(order.id, 'order should have id');
    assert.ok(order.total_price, 'order should have total_price');
    assert.ok(order.customer, 'order should have customer');
    assert.ok(parseFloat(order.total_price) > 200, 'sample order should exceed €200 to trigger filter');
    assert.equal(order.risk_level, 'high', 'sample order should be high-risk to trigger filter');
  });

  it('sample-inventory.json is valid JSON with available < 5', () => {
    const inv = JSON.parse(SAMPLE_INVENTORY);
    assert.ok(typeof inv.available === 'number', 'available should be a number');
    assert.ok(inv.available < 5, 'sample inventory should be < 5 to trigger filter');
  });
});
