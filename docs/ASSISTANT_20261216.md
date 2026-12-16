# Optional AI assistant

## Try it on the Access-protected Worker

1. Open **AI** in the top bar. The dialog opens on demand. Its first request checks which connections the signed-in account may use.
2. Choose the shared connection when available. Otherwise choose **OpenAI** or **DeepSeek**, enter a model ID supported by that account and paste a temporary **provider API key** in the masked field. OpenAI starts at `gpt-4.1-mini`. ChatGPT subscriptions and API billing are separate. You can create a key in the [OpenAI API dashboard](https://platform.openai.com/api-keys). Keep keys out of questions, notes, screenshots and support tickets.
3. Ask directly or choose **Read this page**. The latter collects rendered text in the browser. Read the preview, edit or remove anything sensitive, then return to chat. **Select records** can combine individual excerpts from several saved projects and samples. **Summarize** prepares an editable question. You can also ask in Chinese.
4. Check the destination host shown beside **Send**. Only **Send** or Ctrl/Command + Enter submits a chat request. Each turn sends the selected excerpts, previous exchanges and new question to the same connection via the application Worker. For an initial test, use synthetic text such as “Sample A has two entries. Only one has a date.” Ask “Which observation is missing a date? Say if the evidence is insufficient.” Verify the reply against the source.
5. **New chat** clears excerpts, questions and replies and keeps the connection. Start a new chat to change sources or models after the first successful reply. Reading a new page never refreshes an earlier excerpt automatically. Minimize or Escape retains the current chat. **×** clears the chat and personal key. Reloading or ending the signed-in session also clears them. **Forget key** clears just the personal credential.

### What the model sees

Without excerpts the application sends the conversation and its built-in instructions. **Read this page** is available on processing, sample, project, template, search and reference views. It skips the new-sample form, settings, maintenance and export. It reads the current page's rendered main content, including text outside the viewport. It skips form values, editable regions, hidden subtrees, collapsed details, dialog content, standard note author metadata and comment attachment lists. It takes up to 12,000 characters per page capture and identifies a shortened capture in the preview.

**Select records** reads the same application APIs as the signed-in user. It offers saved Markdown, captions, reference excerpts, sample descriptions, ready notes and current-plan steps. **Select all** is available when all remaining excerpts in a source fit. A record longer than the chat limit is split into numbered parts. You can select a later part without attaching the beginning. It does not fetch file bytes or follow links. Selected text can itself contain names, measurements, Markdown URLs and confidential information. Read every excerpt before sending. Follow your institution's data handling rules and the provider's retention terms.

The service receives plain text and numbered excerpts. Check citations and measurements. The application treats replies as text, never as commands or executable markup. **Use as draft** appears only for eligible complete replies up to 10,000 characters without embedded image markup. It targets the empty sample note, the named active step's empty individual comment, or a new project Markdown note. The application rechecks the page and destination when you click. **Add note**, **Add** or **Save Markdown** still uses the normal editor. There is no assistant action for batch changes, completing a step, changing a plan, deleting records or operating equipment.

## Administrator setup

Use the Worker's **runtime Variables and Secrets** on an installation with `AUTH_MODE=access`. A shared connection is optional. Existing Access and application permissions still apply. The standalone Node build does not expose this integration. Disabled authentication cannot use a provider.

| Runtime name | Configuration |
| --- | --- |
| `ASSISTANT_PERSONAL_KEYS` | Personal API keys are enabled for authenticated users by default. Set to `disabled` to turn them off. |
| `ASSISTANT_API_KEY` | Encrypted Worker Secret for the shared provider. Never add it to build variables, source, browser configuration or a `VITE_` variable. |
| `ASSISTANT_ALLOWED_EMAILS` | Comma-separated exact Access email addresses allowed to use the shared credential. A missing grant, an empty list and a wildcard grant no access. |
| `ASSISTANT_CHAT_URL` | Optional full HTTPS Chat Completions URL. Defaults to `https://api.openai.com/v1/chat/completions`. Use a trusted endpoint with no credentials, query, fragment or nonstandard port. Redirects are rejected. |
| `ASSISTANT_MODEL` | Shared model ID. The default OpenAI endpoint can use `gpt-4.1-mini` by default. Specify a model for any other endpoint. |

Deploy the runtime configuration. Confirm the intended host and model with an allowed account before sharing real data. An account outside the shared allowlist should see only personal mode if enabled. Remove the shared allowlist to revoke shared access and rotate a compromised key at its provider. No schema migration is needed.

The browser keeps a personal key in memory. Each send uses HTTPS to transmit it to the same-origin Worker, which places it in the selected provider's authorization header. Personal connections use fixed OpenAI and DeepSeek hosts. Only the Worker has the shared credential. Chat requests and replies use no-store responses. This feature writes no keys, questions or excerpts to application storage or records. A draft saved by the user becomes ordinary record content. Browser extensions, password managers, network intermediaries and provider-side retention have their own policies. Avoid logging request bodies or authorization headers.

### Limits and failures

- A chat accepts up to 24 excerpts totaling 24,000 characters, 4,000 characters per question, eight exchanges and 32,000 characters of prior conversation. A response is limited to 2,048 generated tokens and 12,000 displayed characters. Ask for a shorter response if a reply is marked incomplete.
- Use a model with a text Chat Completions API, system messages and non-streaming replies. The default OpenAI request uses `store: false` and `max_completion_tokens`. Other endpoints use `max_tokens`. Models that only support other APIs need a different adapter.
- **Stop** stops waiting. A provider may still process and charge for a cancelled or timed-out request. The Worker waits up to 45 seconds for the provider and never silently resends an exchange. Configure provider budgets and rate limits. The one-in-flight check per user is local to a Worker isolate and provides no global spending cap.
- A rejected credential or model calls for checking the provider account and its model permissions. After a shared connection or sign-in change, close and reopen the dialog. Only use synthetic, approved fixtures for an initial live check.

## 2026-12-16 development check

Source `8b5cb2c` was built in a clean cloud checkout using Node 24. A synthetic deployment used disposable D1 and R2, a signed loopback session and Chromium 151. The deployment check exercised workbook import, sample comments, images, a link, assistant preview, filtered directory return and ZIP readback. Worker bootstrap, the production artifact smoke check and Wrangler's dry run passed. Checksums agreed before and after preparation. The source builds used the existing 25 migrations.

Two additional signed browser runs used synthetic records. The ordinary runtime observed four assistant configuration reads and zero chat submissions at 320, 390, 740 and 1280 pixels. A separate test runtime intercepted the three provider destinations and returned controlled responses to twelve requests. The installed application and its authorization checks ran unchanged. The cases covered edited page text, a selected step comment, project Markdown, a direct question, follow-up history, a quota error, inert image markup and clearing the dialog. No request reached a real model service.

The assistant staged a note on a sample and on the named active step, refusing to overwrite a manually entered draft. The project trial saved a desktop note through **Save Markdown**, reused that saved text, then discarded a second draft in the mobile layout. The draft action itself caused no record writes. Existing sample edit/cancel and project navigation safeguards passed 12 cases each. In a four-sample view the assistant filled only the fourth column's current individual note and preserved the checkbox selection.

The long conversation layout used 320, 360, 390, 720, 721, 859, 860, 1200, 1201, 1280 and 1640 CSS pixels in both themes. The popup had no horizontal overflow. Scoped axe checks for setup, preview, selection, a reply and six long-content layouts reported no violations. These checks cover browser emulation. Physical devices, real credentials, provider billing and answer quality remain unverified.
