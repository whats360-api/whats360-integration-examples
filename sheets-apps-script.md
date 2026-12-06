# Google Sheets / Apps Script: manual WhatsApp request example

This example constructs one fixed-text WhatsApp request from Google Apps Script. It does not read sheet rows, detect new rows, or provide a working new-row automation. The request shape is copied from the current [Whats360 API reference](https://github.com/whats360-api/whats360-api-docs/blob/main/api-reference.md), which has not been independently verified against production.

**Status:** local mock tests only. Not run in Apps Script and not live-tested against Whats360. Not production-ready.

## Manual setup and authorization
1. Open Extensions > Apps Script from a test spreadsheet.
2. In Project Settings > Script Properties, add `WHATS360_TOKEN` and `WHATS360_INSTANCE_ID`. Keep credentials out of sheet cells and source code. Limit project access to trusted editors.
3. Paste the function below. Leave `dryRun` set to `true` initially. Running it in this mode sends no HTTP request.
4. Before a real test, replace `recipientNumber` with a number you control that has agreed to receive the test. Use international digits only. Set `dryRun` to `false` only when you intend to send one message.
5. Run the function manually and review Google's authorization prompt. `UrlFetchApp` requires the `script.external_request` OAuth scope. If scopes are managed explicitly, include that scope. Each manual live run attempts one send.

## Code
```javascript
function sendWhatsAppManualExample() {
  const dryRun = true;
  const recipientNumber = 'REPLACE_WITH_YOUR_OWN_NUMBER';
  const message = 'Manual Whats360 test';
  if (!/^\d{7,15}$/.test(recipientNumber)) {
    throw new Error('Set a consenting test recipient using international digits only.');
  }

  const props = PropertiesService.getScriptProperties();
  const token = props.getProperty('WHATS360_TOKEN');
  const instanceId = props.getProperty('WHATS360_INSTANCE_ID');
  if (!token || !instanceId) {
    throw new Error('Set WHATS360_TOKEN and WHATS360_INSTANCE_ID in Script Properties.');
  }

  if (dryRun) {
    console.log('Dry run: configuration checked; no request sent.');
    return;
  }

  const params = {
    token: token,
    instance_id: instanceId,
    jid: recipientNumber + '@s.whatsapp.net',
    msg: message,
  };
  const query = Object.keys(params).map(function (key) {
    return encodeURIComponent(key) + '=' + encodeURIComponent(params[key]);
  }).join('&');

  let response;
  try {
    response = UrlFetchApp.fetch('https://whats360.live/api/v1/send-text?' + query, {
      method: 'get',
      muteHttpExceptions: true,
      followRedirects: false,
    });
  } catch (_) {
    throw new Error('Request outcome unknown. Check delivery before retrying; do not log the request URL.');
  }
  console.log('HTTP status: ' + response.getResponseCode() + '. This is not delivery confirmation.');
}
```

The local digit-length check is only an input guard, not proof that a number is valid or registered with WhatsApp. No API response field is assumed. HTTP success alone does not prove message delivery. Do not log the full request URL, token, recipient, message, or response body.

## Before adding automation
Do not attach this function unchanged to an edit, form-submit, or time-driven trigger: each run would attempt the same fixed message, not a message based on a new row.

A real row-based workflow needs an explicit row selection rule, recipient consent checks, validation, a durable processed-record key, concurrency control, and a duplicate-send policy. A timeout can leave delivery uncertain. Check the outcome before retrying; this example does not implement retries or idempotency.

For services requiring authorization, use an authorized installable trigger rather than a simple `onEdit` function. Installable triggers run as their creator. Script edits and API writes do not themselves activate edit triggers. Review the trigger's event type, permissions, quotas, and duplicate-send handling before enabling it.

## Sources and limits
- [Google: URL Fetch service and authorization](https://developers.google.com/apps-script/reference/url-fetch/url-fetch-app)
- [Google: installable triggers and their restrictions](https://developers.google.com/apps-script/guides/triggers/installable)
- [Google: simple-trigger restrictions](https://developers.google.com/apps-script/guides/triggers)
- [Whats360 API reference, unverified against production](https://github.com/whats360-api/whats360-api-docs/blob/main/api-reference.md)

Whats360 links WhatsApp numbers by QR code. It is not the Meta WhatsApp Cloud API. Send only to people who agreed to receive messages.
