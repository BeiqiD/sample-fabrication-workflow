import assert from "node:assert/strict";

// Use the deployment rehearsal's own signed loopback Worker and imported
// workbook. No production route, user account or model credentials.
async function seed(owner, templateVersionId, code, blocked) {
  const { id } = await owner.request("/api/samples", "POST", { code, title: "Test wafer " + code, status: "active" }, 201);
  const path = "/api/samples/" + id;
  const preview = await owner.request(path + "/runs/preview", "POST", { templateVersionId });
  const substrateConfirmation = {
    confirmed: true, expectedSampleUpdatedAt: preview.sampleUpdatedAt,
    expectedPreviousStateHash: preview.sampleCurrentState.hash,
    expectedTemplateStructureKey: preview.comparisonTarget.key,
    expectedTemplateStateHash: preview.comparisonTarget.stateHash,
    expectedLatestRunId: preview.expectedLatestRunId,
  };
  await owner.request(path + "/runs", "POST", { templateVersionId, substrateConfirmation }, 201);
  if (blocked) {
    const [run] = (await owner.request(path)).runs;
    const [step] = run.steps;
    await owner.request(path + "/runs/" + run.id + "/steps/" + step.id, "PATCH", {
      expectedUpdatedAt: step.updatedAt, status: "blocked", title: step.title, toolName: "Backup chamber",
      parametersText: "45 s", commentsText: "Wait for calibration", deviationNote: "Alternative tool", notes: "",
    });
  }
  return id;
}

export async function checkProcessingReview({ owner, page, origin, report, templateVersionId }) {
  const ids = [];
  for (const code of ["CHECK-A", "CHECK-B", "CHECK-C"]) ids.push(await seed(owner, templateVersionId, code, code === "CHECK-C"));
  const readStart = report.edge.requests.length;
  const button = (name, surface = page) => surface.getByRole("button", { name, exact: true });
  const dialog = name => page.getByRole("dialog", { name, exact: true });
  const cell = page.getByRole("group", { name: "CHECK-C · Coat test film", exact: true });
  const note = cell.getByRole("textbox", { name: "Individual comment" });
  const text = "Unsent observation · 薄膜";
  const back = page.locator(".processing-workspace-page > .back-link");
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto(origin + "/processing/" + ids[0] + "?with=" + ids.slice(1).join(","));
  await note.fill(text);
  await cell.getByText(/Draft text saved/).waitFor();
  await back.click();
  await button("Keep drafts and leave").click();
  await page.getByRole("link", { name: "Resume last workspace" }).click();
  await cell.and(page.locator(":focus")).waitFor();
  assert.equal(await page.locator(".sample-column-header input:checked").count(), 0);
  assert.equal(await note.inputValue(), "");
  await button("Restore draft", cell).click();
  assert.equal(await note.inputValue(), text);

  await button("Compare").click();
  const compare = dialog("Compare samples");
  await compare.getByText("Choose samples · 3 of 3").click();
  await button("Primary only", compare).click();
  await compare.getByRole("checkbox", { name: /CHECK-C/ }).check();
  await compare.getByRole("checkbox", { name: /Differences only/ }).check();
  await compare.getByText("Alternative tool", { exact: true }).waitFor();
  assert(!(await compare.innerText()).includes(text));
  await button("Open step · Coat test film for CHECK-C", compare).click();
  await cell.and(page.locator(":focus")).waitFor();

  await button("Report").click();
  const reportDialog = dialog("Experiment report");
  await reportDialog.getByRole("checkbox", { name: "Include diagrams and photos" }).check();
  await button("Prepare report", reportDialog).click();
  const editor = reportDialog.getByRole("textbox", { name: "Report text" });
  const body = await editor.inputValue();
  assert(body.includes("Alternative tool") && !body.includes(text));
  await editor.fill(body + "\nOffline notes <script>unsafe</script>");
  const [download] = await Promise.all([page.waitForEvent("download"), button("Download HTML", reportDialog).click()]);
  const chunks = [];
  for await (const chunk of await download.createReadStream()) chunks.push(chunk);
  assert.equal(await download.failure(), null);
  const html = Buffer.concat(chunks).toString("utf8");
  assert.match(html, /Offline notes &lt;script&gt;unsafe/);
  assert.match(html, /data:image\/png;base64,/);
  assert.doesNotMatch(html, /<script|\/api\/assets\//);
  await button("Close", reportDialog).click();
  assert.equal(await note.inputValue(), text);
  await note.fill("");

  await button("Tasks").click();
  await dialog("Workspace tasks").getByRole("button", { name: /Blocked.*CHECK-C/ }).click();
  await cell.and(page.locator(":focus")).waitFor();
  await back.click();
  await page.getByRole("link", { name: "Task overview", exact: true }).click();
  await page.getByRole("button", { name: /Blocked 1/ }).click();
  const row = page.getByRole("link", { name: /Blocked.*CHECK-C/ });
  await row.click();
  await cell.and(page.locator(":focus")).waitFor();
  await page.getByRole("link", { name: "← Task overview" }).click();
  await row.and(page.locator(":focus")).waitFor();
  assert.equal(new URL(page.url()).searchParams.get("taskStatus"), "blocked");
  assert(report.edge.requests.slice(readStart).every(request => request.method === "GET"));
  return { samples: ids.length, draftRestored: true, reportBytes: Buffer.byteLength(html), reviewWrites: 0 };
}
