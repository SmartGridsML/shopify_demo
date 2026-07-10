/**
 * Runs `fn` up to `maxAttempts` times with exponential backoff.
 * Respects a `retryAfterMs` hint returned by the caller (for 429 responses).
 *
 * @param {() => Promise<{ result: any, retryAfterMs?: number, shouldRetry?: boolean }>} fn
 *   Must return { result } on success, or { shouldRetry: true, retryAfterMs? } to retry.
 * @param {object} opts
 * @param {number} opts.maxAttempts   default 3
 * @param {number} opts.baseDelayMs   default 1000
 * @param {Function} opts.onFailure   called with (error) on final failure, then rethrows
 */
export async function withRetry(fn, opts = {}) {
  const { maxAttempts = 3, baseDelayMs = 1000, onFailure } = opts;

  let lastError;
  for (let attempt = 1; attempt <= maxAttempts; attempt++) {
    try {
      const outcome = await fn();
      if (!outcome.shouldRetry) return outcome.result;

      // Caller signals retry (e.g. 429)
      const delay = outcome.retryAfterMs ?? baseDelayMs * 2 ** (attempt - 1);
      if (attempt < maxAttempts) await sleep(delay);
      lastError = new Error(`Retryable response on attempt ${attempt}`);
    } catch (err) {
      lastError = err;
      if (attempt < maxAttempts) await sleep(baseDelayMs * 2 ** (attempt - 1));
    }
  }

  if (onFailure) onFailure(lastError);
  throw lastError;
}

function sleep(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}
