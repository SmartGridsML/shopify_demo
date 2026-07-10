/**
 * Builds plain-text and HTML email bodies for the daily sales summary.
 *
 * @param {object} agg    Output of aggregateOrders()
 * @param {string} date   ISO date string for the report period (e.g. '2024-10-15')
 * @returns {{ subject: string, text: string, html: string }}
 */
export function buildSummaryEmail(agg, date) {
  const fmt = (n) => n.toLocaleString('en-GB', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
  const currency = agg.currency || 'EUR';

  const subject = `Daily sales report — ${date} (${agg.orderCount} orders, ${currency} ${fmt(agg.revenue)})`;

  const topProductLines = agg.topProducts.length
    ? agg.topProducts.map((p, i) =>
        `  ${i + 1}. ${p.title} — ${currency} ${fmt(p.revenue)} (${p.units} units)`
      ).join('\n')
    : '  (no line items)';

  const text = [
    `Daily Sales Report: ${date}`,
    '='.repeat(40),
    '',
    `Orders:          ${agg.orderCount}`,
    `Revenue:         ${currency} ${fmt(agg.revenue)}`,
    `AOV:             ${currency} ${fmt(agg.aov)}`,
    '',
    `Flagged orders:  ${agg.flaggedCount}  (pending / refunded / partial)`,
    `High-risk:       ${agg.highRiskCount}`,
    `Refunded rev:    ${currency} ${fmt(agg.refundedRevenue)}`,
    '',
    'Top 5 products by revenue:',
    topProductLines,
    '',
    '— Shopify Ops Toolkit (automated)',
  ].join('\n');

  const topProductRows = agg.topProducts.length
    ? agg.topProducts.map((p, i) =>
        `<tr>
          <td style="padding:4px 8px;color:#666;">${i + 1}</td>
          <td style="padding:4px 8px;">${escHtml(p.title)}</td>
          <td style="padding:4px 8px;text-align:right;">${currency} ${fmt(p.revenue)}</td>
          <td style="padding:4px 8px;text-align:right;">${p.units}</td>
        </tr>`
      ).join('\n')
    : '<tr><td colspan="4" style="padding:4px 8px;color:#666;">(no line items)</td></tr>';

  const flagBadge = agg.flaggedCount > 0
    ? `<span style="background:#fef3cd;color:#856404;padding:2px 8px;border-radius:4px;">⚠ ${agg.flaggedCount} flagged</span>`
    : `<span style="background:#d1fae5;color:#065f46;padding:2px 8px;border-radius:4px;">✓ None flagged</span>`;

  const riskBadge = agg.highRiskCount > 0
    ? `<span style="background:#fee2e2;color:#991b1b;padding:2px 8px;border-radius:4px;">🚨 ${agg.highRiskCount} high-risk</span>`
    : `<span style="background:#d1fae5;color:#065f46;padding:2px 8px;border-radius:4px;">✓ No high-risk</span>`;

  const html = `
<div style="font-family:sans-serif;max-width:600px;margin:0 auto;color:#1a1a1a;">
  <h2 style="border-bottom:2px solid #e5e7eb;padding-bottom:8px;">
    Daily Sales Report
    <span style="font-size:14px;font-weight:normal;color:#6b7280;">— ${escHtml(date)}</span>
  </h2>

  <table style="width:100%;border-collapse:collapse;margin-bottom:24px;">
    <tr>
      <td style="padding:8px;background:#f9fafb;border-radius:4px;">
        <div style="font-size:12px;color:#6b7280;text-transform:uppercase;letter-spacing:.05em;">Orders</div>
        <div style="font-size:24px;font-weight:600;">${agg.orderCount}</div>
      </td>
      <td style="padding:8px;background:#f9fafb;border-radius:4px;">
        <div style="font-size:12px;color:#6b7280;text-transform:uppercase;letter-spacing:.05em;">Revenue</div>
        <div style="font-size:24px;font-weight:600;">${currency} ${fmt(agg.revenue)}</div>
      </td>
      <td style="padding:8px;background:#f9fafb;border-radius:4px;">
        <div style="font-size:12px;color:#6b7280;text-transform:uppercase;letter-spacing:.05em;">AOV</div>
        <div style="font-size:24px;font-weight:600;">${currency} ${fmt(agg.aov)}</div>
      </td>
    </tr>
  </table>

  <div style="margin-bottom:16px;">
    ${flagBadge}&nbsp;&nbsp;${riskBadge}
    ${agg.refundedRevenue > 0 ? `<br><small style="color:#6b7280;">Refunded: ${currency} ${fmt(agg.refundedRevenue)}</small>` : ''}
  </div>

  <h3 style="margin-bottom:8px;">Top Products by Revenue</h3>
  <table style="width:100%;border-collapse:collapse;font-size:14px;">
    <thead>
      <tr style="background:#f3f4f6;">
        <th style="padding:6px 8px;text-align:left;font-weight:500;">#</th>
        <th style="padding:6px 8px;text-align:left;font-weight:500;">Product</th>
        <th style="padding:6px 8px;text-align:right;font-weight:500;">Revenue</th>
        <th style="padding:6px 8px;text-align:right;font-weight:500;">Units</th>
      </tr>
    </thead>
    <tbody>${topProductRows}</tbody>
  </table>

  <p style="margin-top:24px;font-size:12px;color:#9ca3af;">
    — Shopify Ops Toolkit (automated daily report)
  </p>
</div>`.trim();

  return { subject, text, html };
}

function escHtml(str) {
  return String(str)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}
