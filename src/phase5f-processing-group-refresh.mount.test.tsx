// @vitest-environment jsdom
import { webcrypto } from "node:crypto";
import { act, cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { MemoryRouter, Route, Routes, useNavigate } from "react-router-dom";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { ProcessingSampleDetail, SampleRun } from "../shared/types";
import type { RunGridColumn } from "./lib/runGrid";
import { api } from "./lib/api";
import { ProcessingWorkspacePage } from "./pages/ProcessingWorkspacePage";

type GridProps = {
  columns: RunGridColumn[];
  primaryRun: SampleRun;
  onSaved: (affectedSampleIds?: readonly string[]) => Promise<void>;
};
const grid = vi.hoisted(() => ({ current: null as GridProps | null }));
// Keep the real grid and route mounted. The wrapper only observes the sample
// references supplied to the grid; all selection and confirmation use its UI.
vi.mock("./components/MultiSampleRunGrid", async importOriginal => {
  const original = await importOriginal<typeof import("./components/MultiSampleRunGrid")>();
  return {
    ...original,
    MultiSampleRunGrid: (props: GridProps) => {
      grid.current = props;
      return <original.MultiSampleRunGrid {...props} />;
    },
  };
});
vi.mock("./components/ReferenceSourceFocus", () => ({ ProcessingReferenceSourceFocus: () => null }));

const at = "2026-10-10T14:00:00.000Z";
const ids = Array.from({ length: 8 }, (_, index) => `sample-${index}`);
const originalTargets = ids.slice(0, 3).map(id => ({
  sampleId: id, runId: `run-${id}`, stepId: `step-${id}`, expectedUpdatedAt: at,
}));
function detail(id: string, revision = 0, status: "pending" | "in_progress" | "done" = "pending"): ProcessingSampleDetail {
  const run: SampleRun = {
    id: `run-${id}`, recipeFamilyId: "family-a", templateVersionId: "template-a",
    templateName: "Process family", templateType: "process", templateVersion: 1,
    runKind: "process", status: "active", currentPlanRevisionId: `plan-${id}`,
    planRevisionNumber: 1, predecessorRunId: null, anchorStepId: null, sequenceNo: 1,
    runGroupId: "group-a", initialStateHash: null, initialStateImageKeys: [],
    createdAt: at, completedAt: null,
    steps: [{
      id: `step-${id}`, templateStepId: "template-step-a", logicalStepKey: "step-key-a",
      sectionName: null, definitionHash: null, expectedStateHash: null, position: 0, planPosition: 0,
      origin: "template", entryKind: "fabrication", planStatus: "current", title: "Etch", status,
      notes: "Original note", toolName: null, parametersText: null, commentsText: null,
      deviationNote: null, plannedTitle: "Etch", plannedToolName: null, plannedParametersText: null,
      plannedCommentsText: null, plannedImageKeys: [], executionImageKeys: [], comments: [],
      actualizedAt: status === "done" ? at : null, verificationIds: [], stateVerification: null,
      createdAt: at, updatedAt: at,
    }],
  };
  return {
    id, code: id.toUpperCase(), title: `${id} revision ${revision}`, status: "active",
    location: null, parentId: null, inheritedStateHash: null, pinned: false,
    createdAt: at, updatedAt: at, latestWorkflowName: "Process family", latestWorkflowVersion: 1,
    latestRunStatus: "active", currentStepTitle: "Etch", currentStateStepTitle: null,
    currentStateThumbnailKey: null, runs: [run], stateVerifications: [],
  };
}
function deferred<T>() {
  let resolve!: (value: T) => void;
  let reject!: (error: Error) => void;
  const promise = new Promise<T>((accept, fail) => { resolve = accept; reject = fail; });
  return { promise, resolve, reject };
}
const url = `/processing/${ids[0]}?with=${ids.slice(1).join(",")}`;
function Navigation() {
  const navigate = useNavigate();
  return <>
    <button onClick={() => navigate("/processing/sample-z")}>Switch source</button>
    <button onClick={() => navigate(url)}>Return source</button>
  </>;
}
const network = vi.fn<typeof fetch>();
let server: Map<string, ProcessingSampleDetail>;
let queued: Map<string, Promise<ProcessingSampleDetail>[]>;
beforeEach(() => {
  grid.current = null;
  server = new Map([...ids, "sample-z"].map(id => [id, detail(id)]));
  queued = new Map();
  network.mockReset().mockRejectedValue(new Error("Unexpected network request"));
  vi.stubGlobal("fetch", network);
  vi.stubGlobal("matchMedia", vi.fn((query: string) => ({ matches: false, media: query, addEventListener: vi.fn(), removeEventListener: vi.fn() })));
  vi.stubGlobal("ResizeObserver", class { observe() {} unobserve() {} disconnect() {} });
  vi.spyOn(api, "getManagedStorageStatus").mockResolvedValue({ provider: null, available: false, authentication: "not_configured", message: "Not configured in this test." });
  vi.spyOn(api, "getProcessingSample").mockImplementation(id => queued.get(id)?.shift() ?? Promise.resolve(server.get(id)!));
  vi.spyOn(api, "confirmRunSteps").mockResolvedValue({ ok: true, confirmed: 3 });
});
afterEach(() => {
  try { expect(network).not.toHaveBeenCalled(); }
  finally { cleanup(); vi.restoreAllMocks(); vi.unstubAllGlobals(); }
});
const columns = () => grid.current!.columns.map(column => column.sample);
const requests = () => vi.mocked(api.getProcessingSample).mock.calls.map(([id]) => id);
function queue(id: string) {
  const result = deferred<ProcessingSampleDetail>();
  const existing = queued.get(id) ?? [];
  existing.push(result.promise); queued.set(id, existing);
  return result;
}
async function ready() {
  render(<MemoryRouter initialEntries={[url]}><Navigation /><Routes>
    <Route path="/processing/:sampleId" element={<ProcessingWorkspacePage />} />
  </Routes></MemoryRouter>);
  await screen.findByRole("button", { name: "Confirm 8 selected sample steps as done" });
  expect(requests()).toEqual(ids);
  return columns();
}
function chooseFirstThree() {
  for (const id of ids.slice(3)) {
    fireEvent.click(screen.getByRole("checkbox", { name: `${id} revision 0 ${id.toUpperCase()}` }));
  }
}
function confirmThree() {
  fireEvent.click(screen.getByRole("button", { name: "Confirm 3 selected sample steps as done" }));
}
function markFirstThreeDone() {
  for (const id of ids.slice(0, 3)) server.set(id, detail(id, 1, "done"));
}

describe("Processing refresh after a step action or note", () => {
  const cell = (index: number) => within(document.querySelectorAll<HTMLElement>(".run-grid-row .sample-step-cell")[index]);

  function comments() {
    vi.stubGlobal("crypto", webcrypto);
    const create = vi.spyOn(api, "createCommentSubmission").mockImplementation(async input => ({ id: input.id, deduplicated: false }));
    const finish = vi.spyOn(api, "finalizeCommentSubmission").mockResolvedValue({ ok: true, status: "ready" });
    return { create, finish };
  }

  it.each(["Done", "State verified"])("refreshes only the target of %s and preserves the other seven columns", async action => {
    const update = vi.spyOn(api, "updateRunStep").mockResolvedValue({ ok: true });
    const verify = vi.spyOn(api, "verifyState").mockResolvedValue({ verification: {
      id: "check", sampleId: ids[5], afterRunStepId: "step-" + ids[5], previousVerificationId: null,
      runPlanRevisionId: null, expectedStateHash: null, result: "matched", note: null, status: "valid",
      actorEmail: null, createdAt: at, coveredRunStepIds: ["step-" + ids[5]],
    } });
    const before = await ready();
    chooseFirstThree();
    server.set(ids[5], detail(ids[5], 1, "done"));
    if (action === "State verified") fireEvent.click(cell(5).getByRole("button", { name: /^State / }));
    fireEvent.click(cell(5).getByRole("button", { name: action }));
    await waitFor(() => expect(columns()[5]).toBe(server.get(ids[5])));
    expect(action === "Done" ? update : verify).toHaveBeenCalledExactlyOnceWith(
      ids[5], "run-" + ids[5], "step-" + ids[5], expect.objectContaining({ expectedUpdatedAt: at }),
    );
    expect(action === "Done" ? verify : update).not.toHaveBeenCalled();
    expect(requests()).toEqual([...ids, ids[5]]);
    before.forEach((sample, i) => { if (i !== 5) expect(columns()[i]).toBe(sample); });
  });

  it("saves an unchecked individual note without reading checked columns or replacing another draft", async () => {
    const { create, finish } = comments();
    const before = await ready();
    chooseFirstThree();
    const other = cell(0).getByRole("textbox", { name: "Individual comment" }) as HTMLTextAreaElement;
    fireEvent.change(other, { target: { value: "Keep this draft" } });
    const note = cell(4).getByRole("textbox", { name: "Individual comment" });
    server.set(ids[4], detail(ids[4], 1));
    fireEvent.change(note, { target: { value: "单列观察" } });
    fireEvent.keyDown(note, { key: "Enter", ctrlKey: true });
    await waitFor(() => expect(columns()[4]).toBe(server.get(ids[4])));
    expect(create).toHaveBeenCalledOnce();
    expect(create.mock.calls[0][0]).toMatchObject({
      body: "单列观察", context: { scope: "individual", targets: [{ sampleId: ids[4] }] },
    });
    expect(finish).toHaveBeenCalledExactlyOnceWith(create.mock.calls[0][0].id);
    expect(requests()).toEqual([...ids, ids[4]]);
    expect(columns()[0]).toBe(before[0]);
    expect(other.value).toBe("Keep this draft");
    expect(other.isConnected).toBe(true);
  });

  it("refreshes original common note targets after selection changes during finalization", async () => {
    const { create, finish } = comments();
    const held = deferred<{ ok: true; status: "ready" }>();
    finish.mockReturnValue(held.promise);
    const before = await ready();
    chooseFirstThree();
    fireEvent.click(screen.getByRole("button", { name: "Add a comment to checked samples" }));
    const box = screen.getByRole("textbox", { name: "Add to checked samples" });
    fireEvent.change(box, { target: { value: "Three owners" } });
    fireEvent.submit(box.closest("form")!);
    await waitFor(() => expect(finish).toHaveBeenCalledOnce());
    for (const i of [0, 5]) fireEvent.click(screen.getByRole("checkbox", { name: ids[i] + " revision 0 " + ids[i].toUpperCase() }));
    expect(requests()).toEqual(ids);
    expect(create.mock.calls[0][0].context).toEqual({ kind: "run_steps", scope: "common", targets: originalTargets });
    for (const id of ids.slice(0, 3)) server.set(id, detail(id, 1));
    await act(async () => held.resolve({ ok: true, status: "ready" }));
    expect(requests()).toEqual([...ids, ...ids.slice(0, 3)]);
    before.forEach((sample, i) => expect(columns()[i]).toBe(i < 3 ? server.get(ids[i]) : sample));
    expect(create).toHaveBeenCalledOnce();
  });

  it("keeps a rejected write local without refreshing any sample", async () => {
    vi.spyOn(api, "updateRunStep").mockRejectedValue(new Error("Step changed elsewhere"));
    await ready();
    fireEvent.click(cell(4).getByRole("button", { name: "Done" }));
    await screen.findByText("Step changed elsewhere");
    expect(requests()).toEqual(ids);
  });

  it("keeps the same common editor, draft and link across phone and desktop layouts", async () => {
    const media = Object.assign(new EventTarget(), { matches: false });
    vi.stubGlobal("matchMedia", (query: string) => query === "(max-width: 720px)"
      ? media : { matches: false, addEventListener() {}, removeEventListener() {} });
    const changeLayout = (mobile: boolean) => {
      media.matches = mobile;
      act(() => { media.dispatchEvent(new Event("change")); });
    };
    const confirm = vi.spyOn(window, "confirm").mockReturnValue(false);
    await ready();
    const open = screen.getByRole("button", { name: "Add a comment to checked samples" });
    fireEvent.click(open);
    const box = screen.getByRole("textbox", { name: "Add to checked samples" }) as HTMLTextAreaElement;
    fireEvent.change(box, { target: { value: "共享观察" } });
    fireEvent.click(within(box.form!).getByRole("button", { name: "Add attachment" }));
    fireEvent.click(screen.getByRole("menuitem", { name: "Add attachment link" }));
    const url = screen.getByLabelText("URL") as HTMLInputElement;
    fireEvent.change(url, { target: { value: "https://example.invalid/observation" } });
    changeLayout(true);
    expect(within(screen.getByRole("dialog")).getByLabelText("URL")).toBe(url);
    expect(confirm).not.toHaveBeenCalled();
    fireEvent.keyDown(document, { key: "Escape", isComposing: true });
    expect(confirm).not.toHaveBeenCalled();
    fireEvent.keyDown(document, { key: "Escape" });
    expect(confirm).toHaveBeenCalledOnce();
    changeLayout(false);
    expect(screen.getByRole("textbox", { name: "Add to checked samples" })).toBe(box);
    expect(box.value).toBe("共享观察");
    expect(url.value).toBe("https://example.invalid/observation");
    fireEvent.change(box, { target: { value: "" } });
    fireEvent.click(open);
    expect(confirm).toHaveBeenCalledTimes(2);
    expect(url.isConnected).toBe(true);
    confirm.mockReturnValue(true);
    fireEvent.click(within(box.form!).getByRole("button", { name: "Cancel common comment" }));
    expect(url.isConnected).toBe(false);
    expect(requests()).toEqual(ids);
  });

  it("does not close the next common draft when a previous submission finishes", async () => {
    const { finish } = comments();
    const held = deferred<{ ok: true; status: "ready" }>();
    finish.mockReturnValue(held.promise);
    await ready();
    fireEvent.click(screen.getByRole("button", { name: "Add a comment to checked samples" }));
    const note = screen.getByRole("textbox", { name: "Add to checked samples" }) as HTMLTextAreaElement;
    fireEvent.change(note, { target: { value: "First" } });
    fireEvent.submit(note.form!);
    await waitFor(() => expect(finish).toHaveBeenCalledOnce());
    fireEvent.change(note, { target: { value: "Second" } });
    await act(async () => held.resolve({ ok: true, status: "ready" }));
    expect(note.isConnected).toBe(true);
    expect(note.value).toBe("Second");
    expect(screen.queryByText("Uploading comment…")).toBeNull();
  });
});

describe("Processing grouped confirmation through the actual grid and page", () => {
  it("reads exactly the three accepted original owners and retains all five other sample references", async () => {
    const before = await ready();
    chooseFirstThree();
    expect(requests()).toEqual(ids); // Selection never reads or writes.
    markFirstThreeDone(); confirmThree();
    await waitFor(() => expect(screen.queryByRole("button", { name: "Saving confirmed steps" })).toBeNull());
    expect(api.confirmRunSteps).toHaveBeenCalledExactlyOnceWith({ targets: originalTargets });
    expect(requests()).toEqual([...ids, ...ids.slice(0, 3)]);
    expect(columns().map(sample => sample.id)).toEqual(ids);
    for (const index of [0, 1, 2]) expect(columns()[index]).toBe(server.get(ids[index]));
    for (const index of [3, 4, 5, 6, 7]) expect(columns()[index]).toBe(before[index]);
    expect(screen.getByRole("button", { name: "Confirm 0 selected sample steps as done" }).hasAttribute("disabled")).toBe(true);
  });

  it("excludes an already done selected owner and an unchecked pending owner from writes and reads", async () => {
    server.set(ids[1], detail(ids[1], 0, "done"));
    render(<MemoryRouter initialEntries={[url]}><Routes>
      <Route path="/processing/:sampleId" element={<ProcessingWorkspacePage />} />
    </Routes></MemoryRouter>);
    await screen.findByRole("button", { name: "Confirm 7 selected sample steps as done" });
    const before = columns(); chooseFirstThree();
    server.set(ids[0], detail(ids[0], 1, "done"));
    server.set(ids[2], detail(ids[2], 1, "done"));
    fireEvent.click(screen.getByRole("button", { name: "Confirm 2 selected sample steps as done" }));
    await waitFor(() => expect(screen.queryByRole("button", { name: "Saving confirmed steps" })).toBeNull());
    expect(api.confirmRunSteps).toHaveBeenCalledExactlyOnceWith({ targets: [originalTargets[0], originalTargets[2]] });
    expect(requests()).toEqual([...ids, ids[0], ids[2]]);
    for (const index of [1, 3, 4, 5, 6, 7]) expect(columns()[index]).toBe(before[index]);
  });

  it("holds confirmation pending through the accepted write and all three owner reads without replaying it", async () => {
    await ready(); chooseFirstThree();
    const accepted = deferred<{ ok: true; confirmed: number }>();
    vi.mocked(api.confirmRunSteps).mockReturnValue(accepted.promise);
    const reads = ids.slice(0, 3).map(queue); confirmThree();
    expect(screen.getByRole("button", { name: "Saving confirmed steps" }).hasAttribute("disabled")).toBe(true);
    expect(requests()).toEqual(ids);
    // Changes to current selection while the write is held cannot change the
    // already captured original three-target payload or owner refresh scope.
    fireEvent.click(screen.getByRole("checkbox", { name: `${ids[3]} revision 0 ${ids[3].toUpperCase()}` }));
    await act(async () => accepted.resolve({ ok: true, confirmed: 3 }));
    expect(requests()).toEqual([...ids, ...ids.slice(0, 3)]);
    expect(api.confirmRunSteps).toHaveBeenCalledExactlyOnceWith({ targets: originalTargets });
    await act(async () => reads[0].resolve(detail(ids[0], 1, "done")));
    await act(async () => reads[1].resolve(detail(ids[1], 1, "done")));
    expect(screen.getByRole("button", { name: "Saving confirmed steps" }).hasAttribute("disabled")).toBe(true);
    await act(async () => reads[2].resolve(detail(ids[2], 1, "done")));
    expect(screen.queryByRole("button", { name: "Saving confirmed steps" })).toBeNull();
    expect(api.confirmRunSteps).toHaveBeenCalledTimes(1);
  });

  it("does not refresh or alter the captured target payload when the confirmation is rejected", async () => {
    const before = await ready(); chooseFirstThree();
    vi.mocked(api.confirmRunSteps).mockRejectedValue(new Error("One or more steps changed elsewhere. Reload before confirming."));
    confirmThree();
    await screen.findByText("One or more steps changed elsewhere. Reload before confirming.");
    expect(api.confirmRunSteps).toHaveBeenCalledExactlyOnceWith({ targets: originalTargets });
    expect(requests()).toEqual(ids);
    expect(columns()).toEqual(before);
    expect(screen.getByRole("button", { name: "Confirm 3 selected sample steps as done" }).hasAttribute("disabled")).toBe(false);
  });

  it("publishes no partial owner results after a failed group refresh and retains all three invalidations", async () => {
    const before = await ready(); chooseFirstThree();
    const failed = queue(ids[1]); markFirstThreeDone(); confirmThree();
    await waitFor(() => expect(requests()).toHaveLength(11));
    await act(async () => failed.reject(new Error("Second confirmed owner unavailable")));
    expect(columns()).toEqual(before);
    expect(screen.getByRole("alert").textContent).toContain("Second confirmed owner unavailable");
    expect(api.confirmRunSteps).toHaveBeenCalledTimes(1);
    // A later unrelated invalidation must cover all three accepted owners,
    // rather than treating the successfully fetched siblings as published.
    const count = requests().length;
    server.set(ids[4], detail(ids[4], 2));
    await act(async () => grid.current!.onSaved([ids[4]]));
    expect(requests().slice(count)).toEqual([ids[0], ids[1], ids[2], ids[4]]);
    for (const index of [0, 1, 2, 4]) expect(columns()[index]).toBe(server.get(ids[index]));
    for (const index of [3, 5, 6, 7]) expect(columns()[index]).toBe(before[index]);
    expect(api.confirmRunSteps).toHaveBeenCalledTimes(1);
  });

  it("rejects a mismatched owner response atomically and lets Retry read all owners without another confirmation", async () => {
    const before = await ready(); chooseFirstThree();
    const mismatch = queue(ids[2]); markFirstThreeDone(); confirmThree();
    await waitFor(() => expect(requests()).toHaveLength(11));
    await act(async () => mismatch.resolve(detail(ids[7], 99, "done")));
    expect(columns()).toEqual(before);
    expect(screen.getByRole("alert").textContent).toMatch(/sample.*match/i);
    const count = requests().length;
    fireEvent.click(screen.getByRole("button", { name: "Retry" }));
    await waitFor(() => expect(screen.queryByRole("alert")).toBeNull());
    expect(requests().slice(count)).toEqual(ids);
    expect(api.confirmRunSteps).toHaveBeenCalledTimes(1);
    await waitFor(() => {
      for (const index of [0, 1, 2]) expect(columns()[index]).toBe(server.get(ids[index]));
    });
  });

  it("fences a held accepted original confirmation after switching the route source", async () => {
    await ready(); chooseFirstThree();
    const accepted = deferred<{ ok: true; confirmed: number }>();
    vi.mocked(api.confirmRunSteps).mockReturnValue(accepted.promise);
    confirmThree();
    fireEvent.click(screen.getByRole("button", { name: "Switch source" }));
    await screen.findByRole("heading", { name: "sample-z revision 0" });
    const before = columns(); const count = requests().length;
    await act(async () => accepted.resolve({ ok: true, confirmed: 3 }));
    expect(api.confirmRunSteps).toHaveBeenCalledExactlyOnceWith({ targets: originalTargets });
    expect(requests()).toHaveLength(count);
    expect(columns()).toEqual(before);
    expect(columns().map(sample => sample.id)).toEqual(["sample-z"]);
  });
});
