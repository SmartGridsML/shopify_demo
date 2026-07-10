// Sends the daily summary email via GmailApp.
// The email body is built by buildSummaryEmailGas() — a GAS-compatible version
// of shared/buildSummaryEmail.js (same logic, no ES module syntax).

/**
 * @param {object} agg    Output of aggregateOrdersGas()
 * @param {string} date   ISO date string for the report period
 */
function sendSummary(agg, date) {
  var props = PropertiesService.getScriptProperties();
  var alertEmail = props.getProperty('ALERT_EMAIL');
  if (!alertEmail) throw new Error('Missing Script Property: ALERT_EMAIL');

  var email = buildSummaryEmailGas(agg, date);

  GmailApp.sendEmail(alertEmail, email.subject, email.text, {
    htmlBody: email.html,
    name: 'Shopify Ops Toolkit',
  });
}

/**
 * GAS-compatible email builder (mirrors shared/buildSummaryEmail.js).
 * Avoids template literals and arrow functions for broadest GAS compatibility.
 */
function buildSummaryEmailGas(agg, date) {
  var currency = agg.currency || 'EUR';

  function fmt(n) {
    return Number(n).toFixed(2).replace(/\B(?=(\d{3})+(?!\d))/g, ',');
  }

  var subject = 'Daily sales report — ' + date
    + ' (' + agg.orderCount + ' orders, ' + currency + ' ' + fmt(agg.revenue) + ')';

  var topLines = agg.topProducts.length
    ? agg.topProducts.map(function(p, i) {
        return '  ' + (i + 1) + '. ' + p.title
          + ' — ' + currency + ' ' + fmt(p.revenue) + ' (' + p.units + ' units)';
      }).join('\n')
    : '  (no line items)';

  var text = [
    'Daily Sales Report: ' + date,
    '========================================',
    '',
    'Orders:          ' + agg.orderCount,
    'Revenue:         ' + currency + ' ' + fmt(agg.revenue),
    'AOV:             ' + currency + ' ' + fmt(agg.aov),
    '',
    'Flagged orders:  ' + agg.flaggedCount + '  (pending / refunded / partial)',
    'High-risk:       ' + agg.highRiskCount,
    'Refunded rev:    ' + currency + ' ' + fmt(agg.refundedRevenue),
    '',
    'Top 5 products by revenue:',
    topLines,
    '',
    '— Shopify Ops Toolkit (automated)',
  ].join('\n');

  // Simple HTML — full version in shared/buildSummaryEmail.js
  var html = '<div style="font-family:sans-serif;max-width:600px;">'
    + '<h2>Daily Sales Report — ' + date + '</h2>'
    + '<p><strong>Orders:</strong> ' + agg.orderCount + '</p>'
    + '<p><strong>Revenue:</strong> ' + currency + ' ' + fmt(agg.revenue) + '</p>'
    + '<p><strong>AOV:</strong> ' + currency + ' ' + fmt(agg.aov) + '</p>'
    + '<p><strong>Flagged:</strong> ' + agg.flaggedCount
    + ' &nbsp; <strong>High-risk:</strong> ' + agg.highRiskCount + '</p>'
    + '</div>';

  return { subject: subject, text: text, html: html };
}
