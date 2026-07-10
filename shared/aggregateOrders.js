/**
 * Aggregates a flat array of Shopify order objects into a report summary.
 *
 * Returns:
 *   orderCount        number
 *   revenue           number   (sum of total_price, same currency assumed)
 *   aov               number   (average order value; 0 when no orders)
 *   currency          string   (currency of the first order, or 'EUR')
 *   topProducts       Array<{ title, revenue, units }> sorted by revenue desc, top 5
 *   flaggedCount      number   (financial_status: pending | refunded | partially_refunded)
 *   highRiskCount     number   (risk_level: 'high')
 *   refundedRevenue   number   (sum of total_price for refunded orders)
 */
export function aggregateOrders(orders) {
  if (!orders || orders.length === 0) {
    return {
      orderCount: 0,
      revenue: 0,
      aov: 0,
      currency: 'EUR',
      topProducts: [],
      flaggedCount: 0,
      highRiskCount: 0,
      refundedRevenue: 0,
    };
  }

  const FLAGGED_STATUSES = new Set(['pending', 'refunded', 'partially_refunded']);
  const productMap = new Map(); // title → { revenue, units }

  let revenue = 0;
  let flaggedCount = 0;
  let highRiskCount = 0;
  let refundedRevenue = 0;
  const currency = orders[0].currency || 'EUR';

  for (const order of orders) {
    const price = parseFloat(order.total_price) || 0;
    revenue += price;

    if (FLAGGED_STATUSES.has(order.financial_status)) flaggedCount++;
    if (order.risk_level === 'high') highRiskCount++;
    if (order.financial_status === 'refunded') refundedRevenue += price;

    for (const item of (order.line_items || [])) {
      const title = item.title || 'Unknown';
      const itemRevenue = (parseFloat(item.price) || 0) * (item.quantity || 1);
      const existing = productMap.get(title) || { revenue: 0, units: 0 };
      productMap.set(title, {
        revenue: existing.revenue + itemRevenue,
        units: existing.units + (item.quantity || 1),
      });
    }
  }

  const topProducts = [...productMap.entries()]
    .map(([title, stats]) => ({ title, ...stats }))
    .sort((a, b) => b.revenue - a.revenue)
    .slice(0, 5);

  return {
    orderCount: orders.length,
    revenue: parseFloat(revenue.toFixed(2)),
    aov: parseFloat((revenue / orders.length).toFixed(2)),
    currency,
    topProducts,
    flaggedCount,
    highRiskCount,
    refundedRevenue: parseFloat(refundedRevenue.toFixed(2)),
  };
}
