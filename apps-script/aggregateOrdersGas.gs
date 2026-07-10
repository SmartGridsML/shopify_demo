// GAS-compatible version of shared/aggregateOrders.js.
// Identical logic, no ES module syntax (GAS uses V8 but no import/export).

function aggregateOrdersGas(orders) {
  if (!orders || orders.length === 0) {
    return { orderCount: 0, revenue: 0, aov: 0, currency: 'EUR',
             topProducts: [], flaggedCount: 0, highRiskCount: 0, refundedRevenue: 0 };
  }

  var FLAGGED = { pending: true, refunded: true, partially_refunded: true };
  var productMap = {};
  var revenue = 0;
  var flaggedCount = 0;
  var highRiskCount = 0;
  var refundedRevenue = 0;
  var currency = orders[0].currency || 'EUR';

  orders.forEach(function(order) {
    var price = parseFloat(order.total_price) || 0;
    revenue += price;
    if (FLAGGED[order.financial_status]) flaggedCount++;
    if (order.risk_level === 'high') highRiskCount++;
    if (order.financial_status === 'refunded') refundedRevenue += price;

    (order.line_items || []).forEach(function(item) {
      var title = item.title || 'Unknown';
      var itemRevenue = (parseFloat(item.price) || 0) * (item.quantity || 1);
      if (!productMap[title]) productMap[title] = { revenue: 0, units: 0 };
      productMap[title].revenue += itemRevenue;
      productMap[title].units   += (item.quantity || 1);
    });
  });

  var topProducts = Object.keys(productMap)
    .map(function(title) { return { title: title, revenue: productMap[title].revenue, units: productMap[title].units }; })
    .sort(function(a, b) { return b.revenue - a.revenue; })
    .slice(0, 5);

  return {
    orderCount: orders.length,
    revenue: parseFloat(revenue.toFixed(2)),
    aov: parseFloat((revenue / orders.length).toFixed(2)),
    currency: currency,
    topProducts: topProducts,
    flaggedCount: flaggedCount,
    highRiskCount: highRiskCount,
    refundedRevenue: parseFloat(refundedRevenue.toFixed(2)),
  };
}
