// Appends new order rows to the Google Sheet, one tab per calendar month.
// Order ID in column A is the idempotency key — re-running never duplicates rows.

/**
 * @param {Array<object>} orders   New (unseen) orders to append
 * @param {string}        date     ISO date string for the report period (e.g. '2024-10-15')
 */
function writeReport(orders, date) {
  if (!orders || orders.length === 0) return;

  var props = PropertiesService.getScriptProperties();
  var spreadsheetId = props.getProperty('SPREADSHEET_ID');
  if (!spreadsheetId) throw new Error('Missing Script Property: SPREADSHEET_ID');

  var ss = SpreadsheetApp.openById(spreadsheetId);
  var tabName = date.slice(0, 7); // 'YYYY-MM'

  var sheet = ss.getSheetByName(tabName);
  if (!sheet) {
    sheet = ss.insertSheet(tabName);
    // Header row
    sheet.appendRow([
      'order_id', 'order_name', 'created_at', 'financial_status', 'fulfillment_status',
      'risk_level', 'total_price', 'currency', 'customer_email', 'line_item_count',
    ]);
    sheet.setFrozenRows(1);
  }

  // Build idempotency set from existing order_id column (column A)
  var lastRow = sheet.getLastRow();
  var existingIds = new Set();
  if (lastRow > 1) {
    var existingValues = sheet.getRange(2, 1, lastRow - 1, 1).getValues();
    existingValues.forEach(function(row) { existingIds.add(String(row[0])); });
  }

  // Filter to only new orders
  var newOrders = orders.filter(function(o) { return !existingIds.has(String(o.id)); });
  if (newOrders.length === 0) return;

  var rows = newOrders.map(function(o) {
    return [
      o.id,
      o.name,
      o.created_at,
      o.financial_status,
      o.fulfillment_status || 'unfulfilled',
      o.risk_level || 'low',
      parseFloat(o.total_price),
      o.currency,
      o.email || (o.customer && o.customer.email) || '',
      (o.line_items || []).length,
    ];
  });

  sheet.getRange(sheet.getLastRow() + 1, 1, rows.length, rows[0].length).setValues(rows);
}

/**
 * Reads all existing order IDs from the sheet for the given month tab.
 * Returns a Set<string>. Used by the idempotency check in main().
 */
function getExistingOrderIds(date) {
  var props = PropertiesService.getScriptProperties();
  var spreadsheetId = props.getProperty('SPREADSHEET_ID');
  if (!spreadsheetId) return new Set();

  var ss = SpreadsheetApp.openById(spreadsheetId);
  var tabName = date.slice(0, 7);
  var sheet = ss.getSheetByName(tabName);
  if (!sheet || sheet.getLastRow() <= 1) return new Set();

  var values = sheet.getRange(2, 1, sheet.getLastRow() - 1, 1).getValues();
  return new Set(values.map(function(row) { return String(row[0]); }));
}
