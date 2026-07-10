#!/usr/bin/env node
/**
 * Computes the X-Shopify-Hmac-Sha256 header value for a webhook payload.
 * Use this to craft valid signed curl requests for testing n8n workflows.
 *
 * Usage:
 *   node scripts/sign-webhook.js <secret> [payload-file]
 *
 * If no payload-file is given, reads from stdin.
 *
 * Examples:
 *   # Sign an inline JSON string
 *   echo '{"id":1001}' | node scripts/sign-webhook.js my-webhook-secret
 *
 *   # Sign a payload file
 *   node scripts/sign-webhook.js my-webhook-secret n8n/sample-order.json
 *
 *   # Full curl command (order created):
 *   SIG=$(echo '{"id":1001}' | node scripts/sign-webhook.js my-webhook-secret)
 *   curl -X POST http://localhost:5678/webhook/shopify/order-created \
 *     -H "Content-Type: application/json" \
 *     -H "X-Shopify-Topic: orders/create" \
 *     -H "X-Shopify-Hmac-Sha256: $SIG" \
 *     -d '{"id":1001}'
 */

import { createHmac } from 'node:crypto';
import { readFileSync } from 'node:fs';

const [,, secret, payloadFile] = process.argv;

if (!secret) {
  console.error('Usage: node scripts/sign-webhook.js <secret> [payload-file]');
  process.exit(1);
}

let payload;
if (payloadFile) {
  payload = readFileSync(payloadFile);
} else {
  // Read from stdin
  const chunks = [];
  for await (const chunk of process.stdin) chunks.push(chunk);
  payload = Buffer.concat(chunks);
}

const signature = createHmac('sha256', secret).update(payload).digest('base64');
process.stdout.write(signature + '\n');
