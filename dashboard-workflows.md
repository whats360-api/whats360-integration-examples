# Choose the right Whats360 dashboard workflow

These workflows use dashboard features. They are not new public REST endpoints or live-tested code examples.

| Job | Start in | Only add an integration if... |
|---|---|---|
| Answer a support keyword | Bots | You need to look up or send data outside Whats360 |
| Ask the customer a series of questions | Conversation Bots | You need the answers in another system; review what that system receives |
| Give agents a form in the Inbox | Conversation Bots → Data Collector | You have an approved destination for form results |
| Set the AI assistant's style and rules | Persona, then the associated conversation bot | The chosen bot or data source calls an external service |
| Move a conversation between CRM statuses | Conversation Rules | The status must stay in sync with another system |
| Show details from your own system beside a chat | External Data Sources | You operate a source with appropriate authentication and access controls |

Start with a dedicated test conversation and synthetic records. A form being visible in the dashboard does not verify a webhook contract or show that an external account is connected. Avoid putting real customer records, session data or credentials into examples. For integration details, see [CRM and dashboard documentation](crm/README.md) and the [Whats360 webhooks repository](https://github.com/whats360-api/whats360-webhooks).
