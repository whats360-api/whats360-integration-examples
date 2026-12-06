# Google Sheets row queue to WhatsApp: guarded Apps Script example

A small, local-mock-tested queue processor that reads rows from a Google Sheet and constructs a Whats360 `send-text` request. This is a separate example from the [manual fixed-text request](sheets-apps-script.md).

**Verification:** 15 local mock checks pass. Not run in Apps Script. Not live-tested against Whats360. The request shape comes from the [current repository API reference](https://github.com/whats360-api/whats360-api-docs/blob/main/api-reference.md), not an independently verified production contract. No claim of successful message delivery or exactly-once delivery is made.

## Files
- [Apps Script source](sheets-row-queue.gs)
- [Runnable local mock tests](sheets-row-queue.mock.test.cjs)

Run the tests after downloading both files into the same directory:
```bash
node sheets-row-queue.mock.test.cjs sheets-row-queue.gs
```
Tests use fake credentials and an in-memory sheet, property store, lock and HTTP client. They do not use Google services or make network requests.

## Queue layout and selection rule
Create a dedicated test spreadsheet with a sheet called `Whats360Queue`. Use these exact headers in A1:E1, and format columns as plain text before entering data:

| record_id | recipient_digits | consent | message | ready |
|---|---|---|---|---|
| test_record_001 | REPLACE_WITH_YOUR_OWN_NUMBER | NO | Test from a queue row | NO |

Replace the recipient with your own consenting test number, international digits only, before setting consent and ready to `YES`. The digit-length guard is not proof that a number is valid or registered with WhatsApp. `YES` is an operator's recorded assertion of consent, not a mechanism for obtaining it. Keep the evidence of consent through your normal process.

Every non-empty row needs a stable, unique `record_id` containing only letters, digits, underscores or hyphens, up to 80 characters. Allocate IDs once in your source system. Never derive them from a row number, change them on retry, reuse them, or copy a sent row with a new ID to force a resend. Duplicate IDs stop the entire run before any send.

Each run scans from row 2 in current sheet order. It selects the first row with `consent=YES`, `ready=YES` and no existing ledger key. It attempts at most one request, then stops. It does not promise event order when users reorder rows. Invalid eligible data stops the run rather than sending partial or guessed data.

## Setup and dry run
1. Paste `sheets-row-queue.gs` into the Apps Script editor. Use one dedicated Apps Script project for this queue.
2. Replace the spreadsheet-ID placeholder in `W360_ROWS`. Leave `dryRun: true`.
3. In Script Properties set `WHATS360_TOKEN` and `WHATS360_INSTANCE_ID`. Never put secrets in sheet cells, source code or logs. Restrict editor access to trusted operators.
4. Run `processWhats360Queue` manually and review Google's authorization request. It reads the spreadsheet, uses Script Properties and, for live requests, needs `https://www.googleapis.com/auth/script.external_request`. If you maintain explicit OAuth scopes, configure the required spreadsheet and external-request scopes yourself.
5. In dry run it validates configuration and the selected row but writes no ledger record and sends no HTTP request. Its return value is `DRY_RUN`. It is not delivery evidence.
6. Only after reviewing the test row and credentials, change `dryRun` to `false` and run once. This attempts one real message if a row is eligible. This repository's authors have not done that live test.

The function returns a status object. It deliberately does not log tokens, recipients, message text, request URLs or response bodies. Apps Script and service operators may still retain platform-level diagnostic data; do not treat Script Properties as isolation from project editors.

## Durable duplicate protection and uncertain outcomes
The ledger is in this project's Script Properties, keyed by `W360_ROW_V1:<spreadsheet ID>:<record ID>`. Row movement or content edits with the same ID do not bypass it. All statuses block future automatic attempts:

| State | Meaning | Automatic retry |
|---|---|---|
| `RESERVED` | Written and read back before HTTP. A stopped execution may have sent nothing or may have sent the message. | Never |
| `UNKNOWN_HOLD` | Fetch threw or timed out. Delivery is unknown. | Never |
| `HTTP_UNCONFIRMED_HOLD` | HTTP returned; status saved, but WhatsApp delivery is unconfirmed even for 2xx. | Never |

The script lock stays held through selection, reservation, request and final ledger write. A concurrent run returns `BUSY` without sending. Failed reservation storage stops before HTTP. If the final write fails, the earlier reservation remains and blocks the next run. If execution dies immediately after reservation and before HTTP, the record is still blocked: this deliberately prefers a potentially missed send over an accidental duplicate.

This is a guard against repeated attempts by this one project with its ledger intact, not a server-side idempotency guarantee. Copying the project, changing spreadsheet IDs, deleting the ledger or issuing requests elsewhere defeats the guard. Human sheet edits do not obey the script lock: do not edit queued rows or revoke consent in the sheet while the processor is running. Use a controlled queue or a transactional service for stronger operational guarantees.

## Review, recovery and limits
No automatic resend or ledger-reset function is included. For a held record, pause the trigger and investigate through your normal delivery evidence or provider support. If the result cannot be proved, keep it on hold. Do not infer non-delivery from an HTTP error or timeout. Any intentional resend requires a separate operator decision that accounts for duplicate risk; changing an ID to bypass the hold is not safe recovery.

The example stops at 500 total ledger entries in this project. Do not delete processed keys to regain capacity. Script Properties have storage and read/write quotas; fetches, trigger runtime and Sheets reads also have quotas. A quota failure may leave a reservation requiring review. This is for a small test queue, not a production bulk campaign engine. No ledger retention or migration tooling is included.

After manual validation, an authorized installable time-driven trigger can call `processWhats360Queue`. Do not use a simple `onEdit` trigger for authorized services. Installable triggers run as their creator; programmatic edits do not themselves activate edit triggers. This example reads the queue on each run instead of relying on an edit event. No trigger is installed by this code.

Whats360 links WhatsApp numbers by QR code and is not the Meta WhatsApp Cloud API. Send only to people who agreed to receive messages.

## Sources
- [Google LockService](https://developers.google.com/apps-script/reference/lock/lock-service) and [Lock methods](https://developers.google.com/apps-script/reference/lock/lock)
- [Google Properties](https://developers.google.com/apps-script/reference/properties/properties)
- [Google Range, including display values](https://developers.google.com/apps-script/reference/spreadsheet/range)
- [Google SpreadsheetApp](https://developers.google.com/apps-script/reference/spreadsheet/spreadsheet-app)
- [Google URL Fetch and authorization](https://developers.google.com/apps-script/reference/url-fetch/url-fetch-app)
- [Google installable triggers](https://developers.google.com/apps-script/guides/triggers/installable)
- [Google quotas](https://developers.google.com/apps-script/guides/services/quotas)
