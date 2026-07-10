/**
 * Idempotency filter: given a Set of order IDs already written to the sheet,
 * returns only the orders from `incoming` whose IDs are not in `existingIds`.
 *
 * Safe to call multiple times with the same inputs — always returns the same result.
 *
 * @param {Set<number|string>} existingIds  IDs already persisted (from sheet column A)
 * @param {Array<object>}      incoming     Raw order objects from the API
 * @returns {Array<object>} Orders not yet in the sheet
 */
export function diffNewOrders(existingIds, incoming) {
  if (!incoming || incoming.length === 0) return [];
  // Coerce both sides to strings for safe comparison (sheet values come back as strings).
  const seen = new Set([...existingIds].map(String));
  return incoming.filter((order) => !seen.has(String(order.id)));
}
