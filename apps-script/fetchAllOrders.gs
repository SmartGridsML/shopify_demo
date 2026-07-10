// Fetches all orders from yesterday via the Shopify Admin REST API.
// Uses UrlFetchApp (Apps Script) with cursor pagination and exponential backoff.
// Reads credentials from Script Properties.

/**
 * @returns {Array<object>} All orders created yesterday (UTC).
 */
function fetchAllOrders() {
  var props = PropertiesService.getScriptProperties();
  var domain = props.getProperty('SHOPIFY_STORE_DOMAIN');
  var token  = props.getProperty('SHOPIFY_ADMIN_TOKEN');

  if (!domain || !token) {
    throw new Error('Missing Script Properties: SHOPIFY_STORE_DOMAIN and/or SHOPIFY_ADMIN_TOKEN');
  }

  // Yesterday in ISO format
  var yesterday = new Date();
  yesterday.setUTCDate(yesterday.getUTCDate() - 1);
  var dateStr = yesterday.toISOString().slice(0, 10);
  var createdAtMin = dateStr + 'T00:00:00Z';
  var createdAtMax = dateStr + 'T23:59:59Z';

  var baseUrl = 'https://' + domain + '/admin/api/2024-10/orders.json';
  var firstUrl = baseUrl
    + '?status=any&limit=250'
    + '&created_at_min=' + encodeURIComponent(createdAtMin)
    + '&created_at_max=' + encodeURIComponent(createdAtMax);

  var allOrders = [];
  var url = firstUrl;

  while (url) {
    var response = fetchWithRetry(url, token);
    var data = JSON.parse(response.getContentText());
    allOrders = allOrders.concat(data.orders || []);

    var linkHeader = response.getHeaders()['Link'] || response.getHeaders()['link'] || '';
    var parsed = parseLinkHeaderGas(linkHeader);
    url = parsed.next || null;
  }

  return allOrders;
}

/**
 * Wraps UrlFetchApp.fetch with up to 3 retries, honouring Retry-After on 429.
 */
function fetchWithRetry(url, token) {
  var MAX_ATTEMPTS = 3;
  var BASE_DELAY_MS = 1000;

  for (var attempt = 1; attempt <= MAX_ATTEMPTS; attempt++) {
    var response = UrlFetchApp.fetch(url, {
      headers: { 'X-Shopify-Access-Token': token },
      muteHttpExceptions: true,
    });

    var code = response.getResponseCode();

    if (code === 200) return response;

    if (code === 429) {
      var retryAfter = parseInt(
        response.getHeaders()['Retry-After'] || response.getHeaders()['retry-after'] || '2',
        10
      );
      if (attempt < MAX_ATTEMPTS) {
        Utilities.sleep(retryAfter * 1000);
        continue;
      }
    }

    if (attempt < MAX_ATTEMPTS) {
      Utilities.sleep(BASE_DELAY_MS * Math.pow(2, attempt - 1));
      continue;
    }

    throw new Error('Shopify API request failed after ' + MAX_ATTEMPTS + ' attempts. Status: ' + code + ' URL: ' + url);
  }
}

/**
 * Minimal Link header parser for Apps Script (no regex lookbehind needed).
 * Returns { next: string|null, previous: string|null }.
 */
function parseLinkHeaderGas(header) {
  var result = { next: null, previous: null };
  if (!header) return result;

  var parts = header.split(/,\s*(?=<)/);
  for (var i = 0; i < parts.length; i++) {
    var urlMatch = parts[i].match(/<([^>]+)>/);
    var relMatch = parts[i].match(/rel="([^"]+)"/);
    if (!urlMatch || !relMatch) continue;
    if (relMatch[1] === 'next')     result.next     = urlMatch[1];
    if (relMatch[1] === 'previous') result.previous = urlMatch[1];
  }
  return result;
}
