// Entry point for the daily sales report.
// Wire this function to a time-driven trigger in Apps Script:
//   Extensions → Apps Script → Triggers → Add trigger
//   Function: main | Event source: Time-driven | Type: Day timer | Time: 6am–7am
//
// Script Properties required (Extensions → Apps Script → Project Settings → Script Properties):
//   SHOPIFY_STORE_DOMAIN  e.g. your-store.myshopify.com
//   SHOPIFY_ADMIN_TOKEN   shpat_xxxxxxxxxxxxxxxxxxxx
//   SPREADSHEET_ID        Google Sheet ID (from its URL)
//   ALERT_EMAIL           ops@yourcompany.com

function main() {
  var context = 'startup';
  try {
    // Derive yesterday's date string
    var yesterday = new Date();
    yesterday.setUTCDate(yesterday.getUTCDate() - 1);
    var date = yesterday.toISOString().slice(0, 10);

    context = 'fetchAllOrders';
    var allOrders = fetchAllOrders();

    context = 'idempotency check';
    var existingIds = getExistingOrderIds(date);
    var newOrders = allOrders.filter(function(o) { return !existingIds.has(String(o.id)); });

    context = 'writeReport';
    writeReport(newOrders, date);

    context = 'aggregation';
    // Aggregate ALL orders for the day (not just new ones) for the email summary
    var agg = aggregateOrdersGas(allOrders);

    context = 'sendSummary';
    sendSummary(agg, date);

    console.log('Daily report complete — ' + date
      + ' | orders: ' + allOrders.length
      + ' | new rows: ' + newOrders.length);

  } catch (err) {
    onFailure(err, context);
    throw err; // Re-throw so Apps Script marks the execution as failed
  }
}
