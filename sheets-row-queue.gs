// Local-mock-tested example only. Not tested in Apps Script or against Whats360.
const W360_ROWS = Object.freeze({
  spreadsheetId: 'REPLACE_WITH_TEST_SPREADSHEET_ID',
  sheetName: 'Whats360Queue',
  dryRun: true,
  maxRecords: 500,
});

function processWhats360Queue() {
  return processWhats360QueueWithConfig_(W360_ROWS);
}

function processWhats360QueueWithConfig_(cfg) {
  if (!cfg.spreadsheetId || cfg.spreadsheetId.indexOf('REPLACE_') === 0) {
    throw new Error('Configure a dedicated test spreadsheet first.');
  }
  const lock = LockService.getScriptLock();
  if (!lock.tryLock(1000)) return { state: 'BUSY' };
  try {
    const props = PropertiesService.getScriptProperties();
    const token = props.getProperty('WHATS360_TOKEN');
    const instance = props.getProperty('WHATS360_INSTANCE_ID');
    if (!token || !instance) throw new Error('Missing Script Properties credentials.');
    const sheet = SpreadsheetApp.openById(cfg.spreadsheetId).getSheetByName(cfg.sheetName);
    if (!sheet) throw new Error('Queue sheet not found.');
    const rows = sheet.getDataRange().getDisplayValues();
    const headers = ['record_id', 'recipient_digits', 'consent', 'message', 'ready'];
    if (!rows.length || headers.some((h, i) => rows[0][i] !== h)) {
      throw new Error('Expected the documented five-column header.');
    }
    const seen = new Set();
    for (const row of rows.slice(1)) {
      if (row.every(v => v === '')) continue;
      const id = row[0];
      if (!/^[A-Za-z0-9_-]{1,80}$/.test(id) || seen.has(id)) {
        throw new Error('Every non-empty row needs a unique stable record_id.');
      }
      seen.add(id);
    }
    // Script Properties are shared within this project, not across copied projects.
    const prefix = 'W360_ROW_V1:' + cfg.spreadsheetId + ':';
    const ledger = props.getProperties();
    for (const row of rows.slice(1)) {
      const [id, recipient, consent, message, ready] = row;
      if (!id || ready !== 'YES' || consent !== 'YES') continue;
      const key = prefix + id;
      if (Object.prototype.hasOwnProperty.call(ledger, key)) continue;
      if (!/^\d{7,15}$/.test(recipient) || !message.trim()) {
        throw new Error('Eligible row has an invalid recipient or empty message.');
      }
      const params = { token: token, instance_id: instance,
        jid: recipient + '@s.whatsapp.net', msg: message };
      const query = Object.keys(params).map(k =>
        encodeURIComponent(k) + '=' + encodeURIComponent(params[k])).join('&');
      const url = 'https://whats360.live/api/v1/send-text?' + query;
      if (url.length > 2000) throw new Error('Request URL exceeds this example limit.');
      if (cfg.dryRun) return { state: 'DRY_RUN' };
      if (Object.keys(ledger).filter(k => k.indexOf('W360_ROW_V1:') === 0).length >= cfg.maxRecords) {
        throw new Error('Ledger limit reached. Stop; do not delete deduplication records.');
      }
      const reservation = JSON.stringify({ state: 'RESERVED', at: new Date().toISOString() });
      // Persist BEFORE sending. If execution dies here, this ID remains blocked.
      props.setProperty(key, reservation);
      if (props.getProperty(key) !== reservation) throw new Error('Reservation not verified. No send attempted.');
      let status;
      try {
        const response = UrlFetchApp.fetch(url, {
          method: 'get', muteHttpExceptions: true, followRedirects: false,
        });
        status = response.getResponseCode();
      } catch (_) {
        // Includes timeouts. Keep RESERVED even if this update itself fails.
        props.setProperty(key, JSON.stringify({ state: 'UNKNOWN_HOLD', at: new Date().toISOString() }));
        return { state: 'UNKNOWN_HOLD' };
      }
      // HTTP response is not application success or proof of WhatsApp delivery.
      props.setProperty(key, JSON.stringify({ state: 'HTTP_UNCONFIRMED_HOLD',
        httpStatus: status, at: new Date().toISOString() }));
      return { state: 'HTTP_UNCONFIRMED_HOLD', httpStatus: status };
    }
    return { state: 'NO_ELIGIBLE_ROWS' };
  } finally {
    lock.releaseLock();
  }
}
