# Google Sheets to WhatsApp notification (Apps Script)

Send a WhatsApp message from a Google Sheet with Google Apps Script and the whats360.live REST API. Uses only the documented `send-text` endpoint. See [API docs](https://github.com/whats360-api/whats360-api-docs).

**Status:** not executed, not live-tested against whats360.live production. A starting point, not production-ready code.

## Setup
1. In your sheet: Extensions > Apps Script.
2. Project Settings > Script Properties: add `WHATS360_TOKEN` (your API token) and `WHATS360_INSTANCE_ID` (your device ID). Do not hardcode the token in the script.
3. Paste the function below.

## Code
```javascript
function sendWhatsAppFromSheet() {
  const props = PropertiesService.getScriptProperties();
  const token = props.getProperty('WHATS360_TOKEN');
  const instanceId = props.getProperty('WHATS360_INSTANCE_ID');
  const jid = '201234567890@s.whatsapp.net'; // recipient: <international number>@s.whatsapp.net
  const msg = 'New row added to the sheet.';

  const q = [
    'token=' + encodeURIComponent(token),
    'instance_id=' + encodeURIComponent(instanceId),
    'jid=' + encodeURIComponent(jid),
    'msg=' + encodeURIComponent(msg),
  ].join('&');

  const res = UrlFetchApp.fetch('https://whats360.live/api/v1/send-text?' + q, { method: 'get' });
  Logger.log(res.getResponseCode() + ' ' + res.getContentText());
}
```

Run it manually, or attach a trigger (on edit, on form submit, or time-driven) from the Apps Script Triggers page.

## Notes
- `send-text` is a GET endpoint with parameters token, instance_id, jid, msg ([api-reference](https://github.com/whats360-api/whats360-api-docs/blob/main/api-reference.md)).
- The success response body shape is not documented. Log it and check the HTTP status code; do not assume a field structure.
- Tokens in URLs can appear in logs. Keep the token in Script Properties and do not share the script's logs.
- whats360.live links WhatsApp numbers by QR code; it is not the Meta WhatsApp Cloud API. Message only people who agreed to receive messages.
