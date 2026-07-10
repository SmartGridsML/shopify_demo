/**
 * Verifies a Shopify webhook HMAC-SHA256 signature.
 *
 * Shopify signs the raw request body with the app's client secret and sends
 * the base64-encoded digest in the X-Shopify-Hmac-Sha256 header.
 *
 * Uses timingSafeEqual to prevent timing attacks.
 *
 * @param {string|Buffer} rawBody    The raw (unparsed) request body bytes.
 * @param {string}        signature  Value of X-Shopify-Hmac-Sha256 header (base64).
 * @param {string}        secret     The Shopify app's client secret (SHOPIFY_SECRET).
 * @returns {boolean} true if the signature is valid.
 */
import { createHmac, timingSafeEqual } from 'node:crypto';

export function verifyShopifyWebhook(rawBody, signature, secret) {
  if (!rawBody || !signature || !secret) return false;

  const body = typeof rawBody === 'string' ? Buffer.from(rawBody, 'utf8') : rawBody;
  const computed = createHmac('sha256', secret).update(body).digest('base64');

  const a = Buffer.from(computed);
  const b = Buffer.from(signature);

  // Lengths must match before timingSafeEqual (it throws if they differ)
  if (a.length !== b.length) return false;
  return timingSafeEqual(a, b);
}

/**
 * Computes the HMAC-SHA256 signature for a payload — used by sign-webhook.js
 * and n8n's Code node to generate test signatures.
 *
 * @param {string|Buffer} rawBody
 * @param {string}        secret
 * @returns {string} base64-encoded HMAC-SHA256 digest
 */
export function signWebhookPayload(rawBody, secret) {
  const body = typeof rawBody === 'string' ? Buffer.from(rawBody, 'utf8') : rawBody;
  return createHmac('sha256', secret).update(body).digest('base64');
}
