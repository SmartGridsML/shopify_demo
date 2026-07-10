// Weekly trigger: reads the SaaS register sheet, emails renewals due in ≤30 days
// and any tool where seats used < 60% of seats paid (waste flag).
//
// Trigger setup:
//   Extensions → Apps Script → Triggers → Add trigger
//   Function: renewalAlerts | Event source: Time-driven | Type: Week timer | Day: Monday | Time: 8am–9am
//
// Script Properties required:
//   SPREADSHEET_ID   — ID of the Google Sheet containing the SaaS register tab
//   ALERT_EMAIL      — recipient for the weekly digest

/**
 * Entry point — run weekly.
 */
function renewalAlerts() {
  var context = 'startup';
  try {
    context = 'read sheet';
    var rows = readSaasRegister();

    context = 'find renewals';
    var today = new Date();
    var result = findUpcomingRenewalsGas(rows, today, 30);

    if (result.upcoming.length === 0 && result.waste.length === 0) {
      console.log('renewalAlerts: nothing to report this week.');
      return;
    }

    context = 'send email';
    sendRenewalEmail(result.upcoming, result.waste);

    console.log('renewalAlerts: emailed '
      + result.upcoming.length + ' renewals, '
      + result.waste.length + ' waste flags.');

  } catch (err) {
    onFailure(err, 'renewalAlerts/' + context);
    throw err;
  }
}

/**
 * Reads the "saas-register" tab (or first sheet) and returns an array of row objects.
 * Expects the first row to be a header matching the CSV column names.
 */
function readSaasRegister() {
  var props = PropertiesService.getScriptProperties();
  var spreadsheetId = props.getProperty('SPREADSHEET_ID');
  if (!spreadsheetId) throw new Error('Missing Script Property: SPREADSHEET_ID');

  var ss = SpreadsheetApp.openById(spreadsheetId);
  var sheet = ss.getSheetByName('saas-register') || ss.getSheets()[0];
  var data = sheet.getDataRange().getValues();
  if (data.length < 2) return [];

  var headers = data[0].map(function(h) { return String(h).trim(); });
  return data.slice(1).map(function(row) {
    var obj = {};
    headers.forEach(function(h, i) { obj[h] = row[i]; });
    return obj;
  });
}

/**
 * GAS-compatible port of shared/findUpcomingRenewals.js.
 */
function findUpcomingRenewalsGas(rows, today, windowDays) {
  windowDays = windowDays || 30;
  var ref = new Date(today);
  ref.setHours(0, 0, 0, 0);
  var cutoff = new Date(ref);
  cutoff.setDate(cutoff.getDate() + windowDays);

  var upcoming = [];
  var waste = [];

  rows.forEach(function(row) {
    if (!row.tool || !row.renewal_date) return;

    var renewalDate = new Date(row.renewal_date);
    renewalDate.setHours(0, 0, 0, 0);
    var daysUntil = Math.round((renewalDate - ref) / 86400000);

    if (daysUntil >= 0 && renewalDate <= cutoff) {
      var r = {};
      Object.keys(row).forEach(function(k) { r[k] = row[k]; });
      r.daysUntilRenewal = daysUntil;
      upcoming.push(r);
    }

    var seats = Number(row.seats) || 0;
    var seatsUsed = Number(row.seats_used) || 0;
    if (seats > 1 && seatsUsed / seats < 0.6) {
      var w = {};
      Object.keys(row).forEach(function(k) { w[k] = row[k]; });
      w.seats = seats;
      w.seatsUsed = seatsUsed;
      w.utilisationPct = parseFloat(((seatsUsed / seats) * 100).toFixed(1));
      waste.push(w);
    }
  });

  upcoming.sort(function(a, b) {
    return new Date(a.renewal_date) - new Date(b.renewal_date);
  });

  return { upcoming: upcoming, waste: waste };
}

/**
 * Sends the weekly renewal digest email.
 */
function sendRenewalEmail(upcoming, waste) {
  var props = PropertiesService.getScriptProperties();
  var alertEmail = props.getProperty('ALERT_EMAIL');
  if (!alertEmail) throw new Error('Missing Script Property: ALERT_EMAIL');

  var today = new Date().toISOString().slice(0, 10);
  var subject = '[Ops] SaaS renewal digest — ' + today
    + ' (' + upcoming.length + ' upcoming, ' + waste.length + ' waste flags)';

  var upcomingText = upcoming.length
    ? upcoming.map(function(r) {
        return '  • ' + r.tool + ' — renews ' + String(r.renewal_date).slice(0, 10)
          + ' (in ' + r.daysUntilRenewal + ' days)'
          + '  |  EUR ' + Number(r.monthly_cost_eur).toFixed(2) + '/mo'
          + '  |  owner: ' + r.owner;
      }).join('\n')
    : '  (none this week)';

  var wasteText = waste.length
    ? waste.map(function(r) {
        return '  • ' + r.tool + ' — ' + r.seatsUsed + '/' + r.seats
          + ' seats (' + r.utilisationPct + '%)  |  owner: ' + r.owner;
      }).join('\n')
    : '  (none)';

  var body = [
    'Weekly SaaS Renewal Digest — ' + today,
    '='.repeat(45),
    '',
    'Renewing within 30 days:',
    upcomingText,
    '',
    'Under-utilised licences (<60% seats used):',
    wasteText,
    '',
    '— Shopify Ops Toolkit (automated weekly report)',
  ].join('\n');

  var html = '<div style="font-family:sans-serif;max-width:600px;">'
    + '<h2>Weekly SaaS Renewal Digest <small style="color:#6b7280;">— ' + today + '</small></h2>'
    + '<h3>Renewing within 30 days</h3>'
    + (upcoming.length
        ? '<table style="width:100%;border-collapse:collapse;font-size:14px;">'
          + '<tr style="background:#f3f4f6;"><th style="padding:6px;text-align:left;">Tool</th>'
          + '<th style="padding:6px;text-align:left;">Renewal</th>'
          + '<th style="padding:6px;text-align:right;">Days</th>'
          + '<th style="padding:6px;text-align:right;">EUR/mo</th>'
          + '<th style="padding:6px;text-align:left;">Owner</th></tr>'
          + upcoming.map(function(r) {
              var urgency = r.daysUntilRenewal <= 7 ? 'background:#fee2e2;' : '';
              return '<tr style="' + urgency + '">'
                + '<td style="padding:6px;">' + r.tool + '</td>'
                + '<td style="padding:6px;">' + String(r.renewal_date).slice(0, 10) + '</td>'
                + '<td style="padding:6px;text-align:right;">' + r.daysUntilRenewal + '</td>'
                + '<td style="padding:6px;text-align:right;">' + Number(r.monthly_cost_eur).toFixed(2) + '</td>'
                + '<td style="padding:6px;">' + r.owner + '</td>'
                + '</tr>';
            }).join('')
          + '</table>'
        : '<p style="color:#6b7280;">(none this week)</p>')
    + '<h3>Under-utilised licences</h3>'
    + (waste.length
        ? '<table style="width:100%;border-collapse:collapse;font-size:14px;">'
          + '<tr style="background:#f3f4f6;"><th style="padding:6px;text-align:left;">Tool</th>'
          + '<th style="padding:6px;text-align:right;">Used/Total</th>'
          + '<th style="padding:6px;text-align:right;">Utilisation</th>'
          + '<th style="padding:6px;text-align:left;">Owner</th></tr>'
          + waste.map(function(r) {
              return '<tr>'
                + '<td style="padding:6px;">' + r.tool + '</td>'
                + '<td style="padding:6px;text-align:right;">' + r.seatsUsed + '/' + r.seats + '</td>'
                + '<td style="padding:6px;text-align:right;color:#b45309;">' + r.utilisationPct + '%</td>'
                + '<td style="padding:6px;">' + r.owner + '</td>'
                + '</tr>';
            }).join('')
          + '</table>'
        : '<p style="color:#6b7280;">(none)</p>')
    + '<p style="margin-top:24px;font-size:12px;color:#9ca3af;">— Shopify Ops Toolkit</p>'
    + '</div>';

  GmailApp.sendEmail(alertEmail, subject, body, {
    htmlBody: html,
    name: 'Shopify Ops Toolkit',
  });
}
