// Follow the deployment checklist on the built SPA using a signed loopback
// session and disposable D1/R2. The only workbook and images are fixtures.
import assert from "node:assert/strict";
import { mkdtemp, readFile, rm } from "node:fs/promises";
import { createRequire } from "node:module";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { capabilityProcessPng, capabilityWorkbookFixture } from "../../../src/lib/fabublox-compat.test-support.ts";
import { sha256 } from "./genuine-worker-recovery-runtime.mjs";
import { startGenuinePackageRuntime } from "./genuine-worker-package-runtime.mjs";
import { checkProcessingReview } from "./processing-review-browser.mjs";
import { verifyContentArchive } from "./full-content-export-readback.mjs";

const source = resolve(import.meta.dirname, "../../..");
const { CHROMIUM_PATH, PLAYWRIGHT_MODULE_PATH } = process.env;
assert(CHROMIUM_PATH && PLAYWRIGHT_MODULE_PATH, "Provide Chromium and playwright-core paths");
const { chromium } = createRequire(import.meta.url)(resolve(PLAYWRIGHT_MODULE_PATH));

async function chooseFile(page, control, file, key) {
  const [chooser] = await Promise.all([page.waitForEvent("filechooser"), key ? control.press(key) : control.click()]);
  await chooser.setFiles(file);
}

// A hard reload as soon as the title or link renders aborts in-flight image
// streams. Verify the actual responses and decoded pixels on both page loads.
async function waitForImages(page, selector) {
  await page.waitForFunction(selector => {
    const images = [...document.querySelectorAll(selector)].filter(image => image.currentSrc.includes("/api/"));
    return images.length > 0 && images.every(image => image.complete && image.naturalWidth > 0);
  }, selector);
}

async function importWorkbook(page, origin) {
  const fixture = await capabilityWorkbookFixture();
  const workbook = { name: fixture.name, mimeType: fixture.type, buffer: Buffer.from(await fixture.arrayBuffer()) };
  const isImport = request => request.method() === "POST" && request.url() === origin + "/api/imports/fabublox";
  let submissions = 0;
  page.on("request", request => { if (isImport(request)) submissions++; });
  await page.goto(origin + "/settings/import-workbook");
  const dropzone = page.locator(".template-import-section .file-dropzone");
  const browse = dropzone.getByRole("button", { name: "Choose or drop a workbook (.xlsx)" });
  const invalid = { ...workbook, buffer: Buffer.from("not an XLSX archive") };
  const failure = page.getByRole("alert").filter({ hasText: "Could not read FabuBlox workbook" });
  await chooseFile(page, browse, invalid, "Enter");
  await failure.waitFor();
  assert.match(await failure.innerText(), /Choose an unencrypted \.xlsx file/);
  const replace = dropzone.getByRole("button", { name: "Replace " + workbook.name });
  await replace.and(page.locator(":focus")).waitFor();
  await page.keyboard.press("Tab");
  assert(await dropzone.getByRole("button", { name: "Remove" }).evaluate(button => document.activeElement === button));
  await page.keyboard.press("Enter");
  await failure.waitFor({ state: "detached" });
  assert(await browse.evaluate(button => document.activeElement === button));
  await chooseFile(page, dropzone, invalid);
  await failure.waitFor();
  await chooseFile(page, replace, workbook, "Space");
  const confirm = page.getByRole("button", { name: "Confirm process-template import" });
  await confirm.waitFor();
  const preview = await page.locator(".template-import-section").innerText();
  assert.match(preview, /Coat test film[\s\S]*Film thickness: 25 nm[\s\S]*Inspect test film/);
  assert.equal(submissions, 0, "Preview must stay in the browser");
  const [response] = await Promise.all([page.waitForResponse(r => isImport(r.request())), confirm.dblclick()]);
  assert.equal(response.status(), 201);
  const result = await response.json();
  await page.waitForURL(url => url.pathname === "/templates/" + result.templateVersionId);
  await page.getByText("Coat test film", { exact: true }).first().waitFor();
  await waitForImages(page, "img");
  await page.reload();
  await page.getByText("Inspect test film", { exact: true }).first().waitFor();
  await waitForImages(page, "img");
  assert.equal(submissions, 1, "Rapid confirmation must create one import");
  return { templateVersionId: result.templateVersionId, sha256: sha256(workbook.buffer), byteSize: fixture.size };
}

async function recordSample(page, origin) {
  await page.goto(origin + "/samples/new");
  await page.getByLabel("Sample code").fill("DEPLOY-001");
  await page.getByLabel("Sample name").fill("Delivery check");
  const [created] = await Promise.all([
    page.waitForResponse(r => r.request().method() === "POST" && r.url() === origin + "/api/samples"),
    page.getByRole("button", { name: "Create sample" }).click(),
  ]);
  assert.equal(created.status(), 201);
  const { id } = await created.json();
  const note = page.getByRole("textbox", { name: "Add a note or observation" });
  const addNote = page.getByRole("button", { name: "Add note", exact: true });
  const list = page.locator("#sample-notes-list");
  const text = "Sample received for verification.";
  await note.fill(text);
  await addNote.click();
  await list.getByText(text, { exact: true }).waitFor();

  await note.fill("Inline evidence and external reference.");
  await chooseFile(page, page.getByTitle("Add comment images"), {
    name: "sample.png", mimeType: "image/png", buffer: Buffer.from(capabilityProcessPng),
  });
  await page.getByText(/Comment image: WEBP/).waitFor();
  await page.getByRole("button", { name: "Add attachment", exact: true }).click();
  const menu = page.getByRole("menu", { name: "Attachment options" });
  await menu.getByText(/Connect a file storage provider/).waitFor();
  assert(await menu.getByRole("menuitem", { name: "Upload attachment" }).isDisabled());
  await menu.getByRole("menuitem", { name: "Add attachment link" }).click();
  const link = "https://example.invalid/research/reference";
  await page.locator(".attachment-link-form").getByLabel("URL").fill(link);
  await page.getByRole("button", { name: "Add link" }).click();
  await addNote.click();
  const reference = list.locator(`a[href="${link}"]`).first();
  await reference.waitFor();
  await waitForImages(page, "#sample-notes-list img");
  await page.reload();
  await reference.waitFor();
  await list.getByText(text, { exact: true }).waitFor();
  await waitForImages(page, "#sample-notes-list img");
  return id;
}

async function checkAssistantPreview(page, report) {
  const requests = () => report.edge.requests.filter(request => request.path === "/api/assistant");
  const launch = page.getByRole("button", { name: "AI assistant", exact: true });
  const dialog = page.getByRole("dialog", { name: "AI assistant" });
  assert.equal(await dialog.count(), 0);
  assert.deepEqual(requests(), []);
  const note = page.getByRole("textbox", { name: "Add a note or observation" });
  await note.fill("Unsaved private draft");
  await launch.click();
  const key = dialog.getByLabel("Temporary API key");
  await key.fill("fixture-only-never-sent");
  await dialog.getByRole("button", { name: "Read this page" }).click();
  const text = await dialog.getByRole("textbox", { name: /Page text/ }).inputValue();
  assert(text.includes("Sample received for verification."));
  assert(!text.includes("Unsaved private draft") && !text.includes("fixture-only-never-sent"));
  assert(!text.includes("https://example.invalid/research/reference"));
  await dialog.getByRole("button", { name: "Use reviewed text" }).click();
  await dialog.getByRole("button", { name: "Summarize" }).click();
  assert(await dialog.getByRole("button", { name: "Send", exact: true }).isEnabled());
  await dialog.getByRole("button", { name: "Close and clear assistant" }).click();
  assert.equal(await note.inputValue(), "Unsaved private draft");
  await launch.click();
  await key.waitFor();
  assert.equal(await key.inputValue(), "");
  assert.equal(await dialog.getByLabel("Message the assistant").inputValue(), "");
  await dialog.getByRole("button", { name: "Close and clear assistant" }).click();
  const before = report.edge.requests.length;
  await page.getByRole("navigation", { name: "Primary navigation" }).getByRole("link", { name: "Samples", exact: true }).click();
  const warning = page.getByRole("alertdialog", { name: "Leave with unsaved notes?" });
  const keep = warning.getByRole("button", { name: "Keep editing" });
  await keep.waitFor();
  assert(await keep.evaluate(button => document.activeElement === button));
  await page.keyboard.press("Escape");
  await warning.waitFor({ state: "detached" });
  await page.waitForFunction(field => document.activeElement === field, await note.elementHandle());
  assert.equal(await note.inputValue(), "Unsaved private draft");
  assert(report.edge.requests.slice(before).every(request => request.method === "GET"));
  await note.fill("");
  assert.deepEqual(requests().map(r => [r.method, r.status]), [["GET", 200], ["GET", 200]]);
}

async function checkDirectoryReturn(page, origin, sampleId) {
  const code = "DEPLOY-001";
  const row = page.getByRole("link", { name: /DEPLOY-001/ });
  const viewport = page.viewportSize();
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto(origin + "/processing?q=" + code);
  await page.getByRole("button", { name: "Show all matches" }).click();
  await row.waitFor();
  assert.equal(await row.getAttribute("href"), "/processing/" + sampleId);
  const results = page.url();
  assert.equal(new URL(results).searchParams.get("status"), "all");
  assert.equal(new URL(results).searchParams.get("q"), code);
  await row.press("Enter");
  await page.getByRole("heading", { name: "Delivery check", exact: true }).waitFor();
  await page.getByRole("link", { name: "← Processing" }).click();
  await row.waitFor();
  assert.equal(page.url(), results);
  assert(await row.evaluate(element => element === document.activeElement));

  const query = new URLSearchParams({ q: code, status: "stored", sort: "code-asc", location: "W".repeat(200) });
  await page.goto(origin + "/samples?" + query);
  await page.getByRole("button", { name: "Clear filters" }).waitFor();
  assert(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth));
  await page.getByRole("button", { name: "Clear filters" }).click();
  await row.waitFor();
  assert.equal(await row.getAttribute("href"), "/samples/" + sampleId);
  assert.equal(await page.getByRole("searchbox").inputValue(), code);
  assert.equal(new URL(page.url()).searchParams.get("sort"), "code-asc");
  await page.setViewportSize(viewport);
}

async function checkDownload(page, origin, imported, sampleId) {
  await page.goto(origin + "/export");
  const [download, response] = await Promise.all([
    page.waitForEvent("download"),
    page.waitForResponse(r => new URL(r.url()).pathname === "/api/exports/all"),
    page.getByRole("button", { name: "Download full ZIP" }).click(),
  ]);
  assert.equal(response.status(), 200);
  const manifest = await response.json();
  assert(manifest.tables.samples.some(row => row.id === sampleId));
  assert.equal(manifest.tables.imports.length, 1);
  const [row] = manifest.tables.imports;
  assert.equal(row.template_version_id, imported.templateVersionId);
  assert.equal(row.source_sha256, imported.sha256);
  assert.equal(row.status, "ready");
  for (const kind of ["comment_image", "link"]) {
    assert(manifest.tables.comment_submission_items.some(item => item.kind === kind && item.status === "ready"));
  }
  const chunks = [];
  for await (const chunk of await download.createReadStream()) chunks.push(chunk);
  assert.equal(await download.failure(), null);
  const verified = await verifyContentArchive(Buffer.concat(chunks), manifest, imported);
  assert.deepEqual(verified.warningCodes, []);
  return verified;
}

async function rehearseDeployment() {
  await using cleanup = new AsyncDisposableStack();
  const output = await mkdtemp(join(tmpdir(), "deployment-browser-"));
  cleanup.defer(() => rm(output, { recursive: true, force: true }));
  const report = {};
  const owner = await startGenuinePackageRuntime(source, output, report);
  cleanup.defer(() => owner.close());
  const origin = await owner.startBrowserAccessProxy();
  const browser = await chromium.launch({ executablePath: CHROMIUM_PATH, headless: true });
  cleanup.defer(() => browser.close());
  const page = await browser.newPage({ viewport: { width: 1280, height: 900 }, acceptDownloads: true });
  page.setDefaultTimeout(30_000);
  const failures = [];
  page.on("pageerror", error => failures.push(error.message));
  await page.route("**/*", route => {
    const url = new URL(route.request().url());
    if (url.origin === origin || url.protocol === "data:") return route.continue();
    failures.push("Unexpected off-site browser request");
    return route.abort();
  });
  const imported = await importWorkbook(page, origin);
  const sampleId = await recordSample(page, origin);
  await checkAssistantPreview(page, report);
  await checkDirectoryReturn(page, origin, sampleId);
  const archive = await checkDownload(page, origin, imported, sampleId);
  const processing = await checkProcessingReview({ owner, page, origin, report, templateVersionId: imported.templateVersionId });
  await page.close();
  assert.deepEqual(failures, []);
  assert.deepEqual(report.edge.errors, []);
  assert(report.edge.requests.every(request => request.status < 400), "Unexpected browser HTTP error");
  const { workerPath, workerSha256 } = report.build;
  assert.equal(sha256(await readFile(workerPath)), workerSha256);
  return { workerSha256, chromium: browser.version(), migrations: report.migrations.length, archive, processing };
}

console.log("Signed local browser verified workbook import, sample comments, image, link, assistant preview, directory return, processing review and ZIP.", await rehearseDeployment());
