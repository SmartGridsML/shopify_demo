// Alert email sent when the daily report script fails.
// Called from the catch block in main() — never silently swallows errors.

/**
 * @param {Error}  error   The caught error object
 * @param {string} context Short description of what was being attempted
 */
function onFailure(error, context) {
  var props = PropertiesService.getScriptProperties();
  var alertEmail = props.getProperty('ALERT_EMAIL');

  var subject = '[ALERT] Shopify daily report failed — ' + context;
  var body = [
    'The Shopify daily sales report script failed.',
    '',
    'Context: ' + context,
    'Error:   ' + (error && error.message ? error.message : String(error)),
    '',
    'Stack:',
    (error && error.stack ? error.stack : '(no stack available)'),
    '',
    'Time: ' + new Date().toISOString(),
    '',
    '— Shopify Ops Toolkit',
  ].join('\n');

  if (alertEmail) {
    try {
      GmailApp.sendEmail(alertEmail, subject, body, { name: 'Shopify Ops Toolkit [ALERT]' });
    } catch (mailErr) {
      // Log to Apps Script execution log — last resort if email itself fails
      console.error('onFailure: could not send alert email:', mailErr.message);
    }
  }

  // Always log regardless of email success
  console.error(subject + '\n' + body);
}
