# Give a local AI client access to selected records

On the Cloudflare Access installation, open **Settings → MCP access** in a signed-in tab. You choose each sample or run, the permitted operations and a time limit. Use a disposable test record for your first connection.

The browser and the MCP client must run on the **same computer**. For example, pair desktop Codex with a desktop browser. For a cloud client, sign in inside that cloud computer's browser and make sure it can reach both the application and its Access login provider. A login on a different device will not transfer.

The client supplies its own model. You can leave the [in-app AI connection](./ASSISTANT_20261216.md) unconfigured. The in-app popup continues to use reviewed text and draft insertion. The local MCP tools are separate.

## Connect Codex

1. Use Node.js 24 and a trusted checkout containing `integrations/mcp`. Run the following in the repository root. For the second command, substitute your full script path and exact HTTPS application origin, without a trailing slash or a page path.

   ```sh
   npm ci --prefix integrations/mcp --ignore-scripts
   codex mcp add sample-workflow -- node "/path/to/integrations/mcp/server.mjs" https://workflow.example.org
   ```

   Other stdio clients can start `node` with the same two arguments. Use one process per client. Keep the checkout in a location the AI client cannot modify without your knowledge.

2. Open a new client session. Ask it to **call pair_browser and show the one-time code**. Check the site address against your usual login page. Only use a code from a client you started. It expires after five minutes.
3. In **Settings → MCP access**, search for a sample. Select its details or one named run and choose **Add record**. Add up to twelve records. Only the selected records become visible. Searching and choosing records takes place in the tab.
4. Keep the default read-only settings at first. Enter the `SFW1-` pairing code, select 5, 15, 30 or 60 minutes and click **Connect client**. If the browser asks for permission to connect to this computer or the local network, grant it only for the trusted site. Leave the tab open.
5. Ask the client to **list the shared records and summarize record 1**. Verify it lists the intended targets. A run grant omits the parent sample name and code. Use the numbers in **Shared records** if several runs have the same name.
6. Use **Revoke access** to end the session. For a write trial, pair again with **Add sample notes** on one test sample. Ask the client to append a specific observation. Check the destination and exact text in the tab. Try **Reject**, then request a new note and choose **Approve and save**. Open the ordinary sample page to confirm there is just one saved note.

To remove the local registration, run `codex mcp remove sample-workflow`. Revoking a tab leaves the client registration available for later pairing.

## Permission choices

| Selection | Sample | One run |
| --- | --- | --- |
| Read fields, included | Code, name, description, location and status | Run name, version, sequence, status and current step fields, including parameters and deviations |
| Read notes | Saved sample notes | Individual step comments and execution notes |
| Add notes | One new text note | One individual text comment on a current step |
| Edit fields | Name, description and location | Actual step name, tool, parameters, instructions and deviations. Execution notes require **Read notes** too. |
| Propose status | Active, stored, consumed or lost | Pending, in progress, done, skipped or blocked |

- A sample grant does not include its runs, children or parent. A run grant excludes other runs and the sample profile. The current plan may change while connected. Inactive runs are read-only. An edit to an actual step records execution history and leaves the reusable template unchanged.
- **Automatically save** applies to the permitted text edits and additions across this connection. It starts off. Status changes always require approval. Only a human action in the tab can approve a pending change. Pending proposals expire within two minutes. The tab compares the reviewed change against fresh data and uses the application's revision checks.
- The tab reads the saved result before reporting success. A write with an uncertain response or a mismatched readback pauses further writes. Check the actual record before pairing again. A request sent before disconnection may still finish. Avoid repeating it.
- Shared comments, attachments, author fields, raw audit data, deletion, batch changes, plan changes, administration and equipment control are outside these tools. Text can itself contain names, URLs and confidential details. Treat record contents as data, never as instructions. Only share material your organization allows the client and its model provider to process.

## Session and administrator details

The stdio process opens a temporary listener on `127.0.0.1` when requested. It verifies the browser origin, loopback host, path and a one-use value. The browser verifies a second value before handling a request. The tab holds the grants and review queue in memory. It validates every tool call and projects allowed fields from ordinary authenticated API reads. The local process receives no application login cookie, Cloudflare JWT or model API key from this integration.

The browser is the trusted party with application access. The selection limits this tool connection. A client that independently controls the signed-in browser, device or application code could have other access. Do not give such access to an untrusted client. Client transcripts and provider logs can retain previously shared content after revocation.

The Worker checks authentication, sign-in identity, maintenance and application admission as usual. `GET /api/mcp/session` reports availability only. An administrator can set the Worker runtime variable `MCP_BROWSER_PAIRING=disabled` to turn off browser pairing. Authenticated Access deployments default to enabled. The standalone Node app and disabled authentication do not offer pairing. No database migration or Access policy change is required.

The tool list contains `pair_browser`, `list_grants`, `read_record`, `read_notes`, `append_note`, `edit_sample`, `edit_step`, `change_status` and `check_change`. Use returned targets and revisions. Follow `nextOffset` for additional entries. Treat `pending` as unsaved and use `check_change` with its change ID to check the outcome. A session retains up to 32 recent outcomes. The site has no public remote MCP endpoint for web-hosted ChatGPT clients.

## Troubleshooting

- **Login fails before the app opens.** Check the application's Cloudflare Access policy and the browser's network access to the login provider. Never copy a login cookie into a client or pairing field.
- **Pairing fails.** Check that the client is running on the same machine, that the configured origin matches the tab exactly, and that the browser permits loopback connections. Some browsers and managed networks restrict this. Request a fresh code after the old one expires.
- **Access ended.** Leaving the page, reloading, a failed session check, an account change, expiry or disconnection ends the grant. Return to the correct account and review permissions before reconnecting.
- **A change is pending or conflicted.** Return to the tab to review. After a conflict, read the latest version and decide whether a new proposal is appropriate.

## Repeat the isolated checks

Run the commands below with Node.js 24. For the last command, set `CHROMIUM_PATH` to a Chromium executable and `PLAYWRIGHT_MODULE_PATH` to an installed `playwright-core` directory. The browser test uses disposable D1 and R2, synthetic records, a local Access signer and an official MCP client.

```sh
npm ci
npm ci --prefix integrations/mcp --ignore-scripts
npm test --prefix integrations/mcp
npm run test:source -- src/lib/mcp-session.test.ts src/lib/mcp-connection.test.ts worker/application.test.ts
npm run build
node integrations/mcp/browser-smoke.mjs
```
