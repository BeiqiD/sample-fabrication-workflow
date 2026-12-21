// Run after npm run build. Uses disposable D1/R2, locally signed Access and
// an official stdio client. No provider or real Cloudflare account is used.
import assert from "node:assert/strict";
import { mkdtemp, rm } from "node:fs/promises";
import { createRequire } from "node:module";
import { tmpdir } from "node:os";
import { resolve } from "node:path";
import { Client } from "@modelcontextprotocol/sdk/client/index.js";
import { StdioClientTransport } from "@modelcontextprotocol/sdk/client/stdio.js";
import { startGenuineRecoveryRuntime } from "../../scripts/qa/phase5f/genuine-worker-recovery-runtime.mjs";
import { capabilityWorkbookFixture } from "../../src/lib/fabublox-compat.test-support.ts";

const { CHROMIUM_PATH, PLAYWRIGHT_MODULE_PATH } = process.env;
assert(CHROMIUM_PATH && PLAYWRIGHT_MODULE_PATH, "Provide Chromium and playwright-core paths");
const { chromium } = createRequire(import.meta.url)(resolve(PLAYWRIGHT_MODULE_PATH));
const root = resolve(import.meta.dirname, "../.."), report = {};
const dir = await mkdtemp(resolve(tmpdir(), "mcp-browser-"));
const client = new Client({ name: "workflow-browser-test", version: "1" });
let owner, browser;
try {
  owner = await startGenuineRecoveryRuntime(root, dir, report);
  const origin = await owner.startBrowserAccessProxy();
  await client.connect(new StdioClientTransport({ command: process.execPath, args: [resolve(import.meta.dirname, "server.mjs"), origin] }));
  const call = async (name, args = {}, error = false) => {
    const reply = await client.callTool({ name, arguments: args });
    const text = reply.content[0].text;
    assert.equal(reply.isError, error, name + " returned an unexpected result");
    assert.doesNotMatch(text, /private-sentinel|@browser-qualification|actorEmail|assetKey|access-jwt|expected-subject/i);
    return JSON.parse(text);
  };
  browser = await chromium.launch({ executablePath: CHROMIUM_PATH, headless: true });
  const page = await browser.newPage({ viewport: { width: 1280, height: 900 } });
  const errors = [];
  page.on("pageerror", error => errors.push(error.message));
  await page.route("**/*", route => {
    const url = new URL(route.request().url());
    if (url.origin === origin || ["data:", "blob:"].includes(url.protocol)) return route.continue();
    errors.push("External request to " + url.host);
    return route.abort();
  });
  page.setDefaultTimeout(10_000);
  const button = name => page.getByRole("button", { name, exact: true });
  const checkbox = name => page.getByRole("checkbox", { name });
  const sample = await owner.request("/api/samples", "POST", {
    code: "MCP-01", title: "Private-sentinel name", status: "active", description: "Private-sentinel description",
  }, 201);
  const other = await owner.request("/api/samples", "POST", { code: "MCP-02", title: "Other sample" }, 201);
  const path = "/api/samples/" + sample.id;
  await page.goto(origin + "/settings/import-workbook");
  const fixture = await capabilityWorkbookFixture();
  const [chooser] = await Promise.all([page.waitForEvent("filechooser"), page.locator(".template-import-section .file-dropzone").click()]);
  await chooser.setFiles({ name: fixture.name, mimeType: fixture.type, buffer: Buffer.from(await fixture.arrayBuffer()) });
  const [response] = await Promise.all([page.waitForResponse(r => r.url() === origin + "/api/imports/fabublox"),
    button("Confirm process-template import").click()]);
  assert.equal(response.status(), 201);
  const { templateVersionId } = await response.json();
  await page.waitForURL(url => url.pathname === "/templates/" + templateVersionId);
  await page.getByText("Inspect test film", { exact: true }).first().waitFor();
  await page.waitForFunction(() => {
    const images = [...document.images].filter(image => image.currentSrc.includes("/api/"));
    return images.length > 0 && images.every(image => image.complete && image.naturalWidth > 0);
  });
  const preview = await owner.request(path + "/runs/preview", "POST", { templateVersionId });
  const substrateConfirmation = { confirmed: true, expectedSampleUpdatedAt: preview.sampleUpdatedAt,
    expectedPreviousStateHash: preview.sampleCurrentState.hash, expectedTemplateStructureKey: preview.comparisonTarget.key,
    expectedTemplateStateHash: preview.comparisonTarget.stateHash, expectedLatestRunId: preview.expectedLatestRunId };
  const { id: runId } = await owner.request(path + "/runs", "POST", { templateVersionId, substrateConfirmation }, 201);
  console.log("Created synthetic samples and imported run");
  await page.goto(origin + "/settings");
  await page.getByRole("heading", { name: "MCP access" }).getByRole("link").click();
  await page.getByLabel("Find a sample").waitFor();
  async function select(code, record) {
    await page.getByLabel("Find a sample").fill(code);
    await button("Search").click();
    await page.locator(".mcp-results button").filter({ hasText: code }).click();
    await page.getByLabel("Record to share").selectOption(record);
    await button("Add record").click();
  }
  const pair = async (auto = false) => {
    const invitation = await call("pair_browser");
    assert.equal(invitation.page, origin + "/settings/mcp");
    await page.getByLabel("One-time pairing code").fill(invitation.code);
    await button(auto ? "Connect with auto-save" : "Connect client").click();
    await button("Revoke access").waitFor();
    const kept = await page.evaluate(() => JSON.stringify([localStorage, sessionStorage, location.href]));
    assert(!kept.includes(invitation.code));
    return (await call("list_grants")).grants;
  };
  await select("MCP-01", "run:" + runId);
  await checkbox("Read individual comments").check();
  await checkbox("Add individual comments").check();
  await checkbox("Edit step fields").check();
  const [{ target }] = await pair();
  await call("read_record", { target: other.id }, true);
  const record = await call("read_record", { target });
  assert.equal(record.kind, "run");
  const { stepId, revision } = record.steps[0];
  const item = { target, stepId, revision };
  await call("change_status", { ...item, status: "done" }, true);
  await call("edit_sample", { target, revision, title: "Unapproved" }, true);
  await call("edit_step", { ...item, stepId: "different", notes: "Disallowed" }, true);
  const note = { ...item, body: "Reviewed observation" };
  const first = await call("append_note", note);
  assert.equal(first.status, "pending");
  await call("append_note", note, true);
  assert.equal((await owner.request(path)).runs[0].steps[0].comments.length, 0);
  await button("Reject").click();
  assert.equal((await call("check_change", { changeId: first.changeId })).status, "rejected");
  const second = await call("append_note", note);
  await button("Approve and save").click();
  await page.getByRole("log").getByText(/Saved New note/).waitFor();
  assert.equal((await call("check_change", { changeId: second.changeId })).status, "saved");
  const notes = (await call("read_notes", { target, stepId })).entries;
  assert.equal(notes.length, 1);
  assert.equal(notes[0].body, note.body);
  await call("append_note", note, true);
  const current = (await call("read_record", { target })).steps[0];
  const update = { ...item, revision: current.revision, parametersText: "Reviewed synthetic parameter" };
  await call("edit_step", update);
  await button("Approve and save").click();
  await page.getByRole("log").getByText(/Saved Parameters/).waitFor();
  const after = (await owner.request(path)).runs[0].steps[0];
  assert.equal(after.parametersText, update.parametersText);
  assert.equal(after.status, current.status);
  console.log("Run-only isolation, review, rejection, stale revision and step readback passed");
  await button("Revoke access").click();
  await call("list_grants", {}, true);
  await page.reload();
  await page.setViewportSize({ width: 390, height: 844 });
  await select("MCP-02", "sample");
  await checkbox("Add sample notes").check();
  await checkbox("Read sample notes").check();
  await checkbox("Edit name, description and location").check();
  await checkbox("Propose sample status").check();
  await checkbox(/Automatically save/).check();
  const [{ target: scope }] = await pair(true);
  await call("read_record", { target }, true);
  const get = () => call("read_record", { target: scope });
  const change = async fields => ({ target: scope, revision: (await get()).revision, ...fields });
  assert.equal((await call("edit_sample", await change({ location: "Lab A" }))).status, "saved");
  assert.equal((await get()).location, "Lab A");
  const input = await change({ body: "Synthetic sample note" });
  assert.equal((await call("append_note", input)).status, "saved");
  await call("append_note", input, true);
  assert.equal((await call("read_notes", { target: scope })).entries[0].body, input.body);
  const proposal = await call("change_status", await change({ status: "active" }));
  assert.equal(proposal.status, "pending");
  const original = await get();
  assert.equal(original.status, "stored");
  await owner.request("/api/samples/" + other.id, "PATCH", { title: "Newer saved work", expectedUpdatedAt: original.revision });
  await button("Approve and save").click();
  await page.getByRole("log").getByText(/changed|latest version/i).waitFor();
  assert.equal((await call("check_change", { changeId: proposal.changeId })).status, "conflict");
  assert.equal((await get()).status, "stored");
  assert.equal((await get()).title, "Newer saved work");
  await call("change_status", await change({ status: "active" }));
  await button("Approve and save").click();
  await page.getByRole("log").getByText(/Saved Status/).waitFor();
  assert.equal((await get()).status, "active");
  await call("change_status", await change({ status: "stored" }));
  await page.reload();
  await page.getByLabel("Find a sample").waitFor();
  await call("list_grants", {}, true);
  assert.equal((await owner.request("/api/samples/" + other.id)).status, "active");
  assert.deepEqual(errors, []);
  assert.deepEqual(report.browserAccessProxy.errors, []);
  assert(!report.browserAccessProxy.requests.some(r => r.path.startsWith("/api/assistant")));
  console.log("Sample auto-save, manual status, concurrent edit, revoke, reload and no model traffic passed");
} finally {
  await client.close();
  await browser?.close();
  await owner?.close();
  await rm(dir, { recursive: true, force: true });
}
