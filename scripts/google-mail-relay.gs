/**
 * Email relay for RTGS Meeting Intelligence.
 * Script property RELAY_SECRET must equal MAIL_RELAY_SECRET on the server.
 * Deploy > New deployment > Web app; Execute as: Me; Who has access: Anyone.
 */
function doPost(e) {
  try {
    var body = JSON.parse(e.postData.contents);
    var secret = PropertiesService.getScriptProperties().getProperty('RELAY_SECRET');
    if (!secret || secret.length < 32 || body.secret !== secret) return reply({ ok: false, error: 'unauthorized' });

    var to = String(body.to || '');
    if (!/^[^\s@,;<>]+@[^\s@,;<>]+\.[^\s@,;<>]+$/.test(to)) return reply({ ok: false, error: 'invalid_recipient' });
    if (MailApp.getRemainingDailyQuota() < 1) return reply({ ok: false, error: 'quota' });

    MailApp.sendEmail({
      to: to,
      subject: String(body.subject || '').slice(0, 250),
      body: String(body.text || ''),
      htmlBody: String(body.html || ''),
      name: String(body.fromName || 'RTGS Meeting Intelligence')
    });
    return reply({ ok: true });
  } catch (err) {
    console.error(err);
    return reply({ ok: false, error: 'send_failed' });
  }
}

/** Run once from the editor to grant the "send email" permission. */
function authorize() {
  console.log('Emails left today: ' + MailApp.getRemainingDailyQuota());
}

function reply(o) {
  return ContentService.createTextOutput(JSON.stringify(o)).setMimeType(ContentService.MimeType.JSON);
}
