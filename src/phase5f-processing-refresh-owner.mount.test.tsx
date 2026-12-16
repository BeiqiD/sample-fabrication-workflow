// @vitest-environment jsdom
import { act, cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { SampleDetail, SampleRun } from "../shared/types";
import { MultiSampleRunGrid } from "./components/MultiSampleRunGrid";
import { api, type MetrologyTemplateSummary } from "./lib/api";

function deferred<T>() {
  let resolve!: (value: T) => void;
  const promise = new Promise<T>(accept => { resolve = accept; });
  return { promise, resolve };
}

function ownerFixture(owner: "a" | "b" | "c", adHoc = false): { sample: SampleDetail; run: SampleRun } {
  const date = "2026-10-10T12:30:00Z";
  const run: SampleRun = {
    id: `run-${owner}`, recipeFamilyId: "family-a", templateVersionId: "template-a", templateName: "Etch process", templateType: "process", templateVersion: 1, runKind: "process", status: "active",
    currentPlanRevisionId: `revision-${owner}`, planRevisionNumber: 1, predecessorRunId: null, anchorStepId: null, sequenceNo: 1, runGroupId: "group-a", initialStateHash: null, initialStateImageKeys: [], createdAt: date, completedAt: null,
    steps: [{ id: `step-${owner}`, templateStepId: adHoc ? null : "template-step-a", logicalStepKey: "step-key-a", sectionName: null, definitionHash: null, expectedStateHash: null, position: 0, planPosition: 0, origin: adHoc ? "ad_hoc" : "template", entryKind: "fabrication", planStatus: "current", title: "Etch", status: "pending",
      notes: "Original note", toolName: null, parametersText: null, commentsText: null, deviationNote: null, plannedTitle: adHoc ? null : "Etch", plannedToolName: null, plannedParametersText: null, plannedCommentsText: null, plannedImageKeys: [], executionImageKeys: [], comments: [], actualizedAt: null, verificationIds: [], stateVerification: null, createdAt: date, updatedAt: date }],
  };
  const sample: SampleDetail = {
    id: `sample-${owner}`, code: `S-00${owner === "a" ? 1 : 2}`, title: `Owner ${owner}`, status: "active", location: null, parentId: null, inheritedStateHash: null, pinned: false, createdAt: date, updatedAt: date,
    latestWorkflowName: null, latestWorkflowVersion: null, latestRunStatus: null, currentStepTitle: null, currentStateStepTitle: null, currentStateThumbnailKey: null, description: null, parent: null, children: [], events: [], stateVerifications: [], runs: [run], comments: [],
  };
  return { sample, run };
}

const savedTemplate: MetrologyTemplateSummary = { id: "saved-template-a", name: "SEM", toolName: "SEM instrument", hasDefaultContent: true, createdAt: "2026-10-10T12:30:00Z" };
type Saved = (affectedSampleIds?: readonly string[]) => Promise<void>;
let unexpectedFetch: ReturnType<typeof vi.fn<typeof fetch>>;

beforeEach(() => {
  vi.stubGlobal("matchMedia", vi.fn((query: string) => ({ matches: false, media: query, addEventListener: vi.fn(), removeEventListener: vi.fn() })));
  vi.stubGlobal("ResizeObserver", class { observe() {} unobserve() {} disconnect() {} });
  unexpectedFetch = vi.fn<typeof fetch>().mockRejectedValue(new Error("Unexpected network request in refresh owner test"));
  vi.stubGlobal("fetch", unexpectedFetch);
  vi.spyOn(api, "getManagedStorageStatus").mockResolvedValue({ provider: null, available: false, authentication: "not_configured", message: "Not configured in this test." });
  vi.spyOn(api, "updateRunStep").mockResolvedValue({ ok: true });
  vi.spyOn(api, "createRunStep").mockResolvedValue({ id: "accepted-new-step-b" });
  vi.spyOn(api, "confirmRunSteps").mockResolvedValue({ ok: true, confirmed: 2 });
  vi.spyOn(api, "listMetrologyTemplates").mockResolvedValue({ templates: [savedTemplate], pagination: { page: 1, pageSize: 50, total: 1, totalPages: 1 } });
  vi.spyOn(api, "createMetrologyTemplate").mockResolvedValue({ id: "created-template-a", version: 1 });
  vi.spyOn(api, "createMetrologyRunEntry").mockResolvedValue({ id: "accepted-metrology-b" });
});

afterEach(() => {
  cleanup();
  expect(unexpectedFetch).not.toHaveBeenCalled();
  vi.restoreAllMocks(); vi.unstubAllGlobals(); document.body.style.overflow = "";
});

function renderOwners(onSaved = vi.fn<Saved>(async () => {}), options: { adHoc?: boolean } = {}) {
  const a = ownerFixture("a"), b = ownerFixture("b", options.adHoc);
  const props = { primaryRun: a.run, columns: [a, b], onSaved };
  return { ...render(<MultiSampleRunGrid {...props} />), a, b, props, onSaved };
}

function ownerCell(container: HTMLElement, ownerIndex: number) {
  return container.querySelectorAll<HTMLElement>(".run-grid-row .sample-step-cell")[ownerIndex]!;
}

function openAddMenu(container: HTMLElement) {
  fireEvent.click(within(ownerCell(container, 1)).getByRole("button", { name: "Add after this entry" }));
}

function fillExecution(dialog: HTMLElement) {
  fireEvent.change(within(dialog).getByRole("combobox"), { target: { value: "in_progress" } });
  fireEvent.change(within(dialog).getByRole("textbox", { name: /^Actual tool/ }), { target: { value: "Owner B tool" } });
  fireEvent.change(within(dialog).getByRole("textbox", { name: /^Actual parameters/ }), { target: { value: "30 seconds" } });
  fireEvent.change(within(dialog).getByRole("textbox", { name: /^What happened/ }), { target: { value: "Corrected owner B only" } });
  fireEvent.change(within(dialog).getByRole("textbox", { name: /^Reason for deviation/ }), { target: { value: "Observed result" } });
}

describe("Current step shortcuts", () => {
  it("targets the named unfinished sample even when unchecked and keeps both drafts", () => {
    const view = renderOwners();
    const first = ownerCell(view.container, 0);
    const second = ownerCell(view.container, 1);
    const notes = [first, second].map(cell => within(cell).getByRole("textbox", { name: "Individual comment" }) as HTMLTextAreaElement);
    notes.forEach((note, index) => fireEvent.change(note, { target: { value: `Keep ${index}` } }));
    fireEvent.click(screen.getByRole("button", { name: "View step for S-001" }));
    expect(document.activeElement).toBe(first);
    const checkboxes = screen.getAllByRole("checkbox") as HTMLInputElement[];
    checkboxes.filter(box => box.checked).forEach(box => { if (box.checked) fireEvent.click(box); });
    const selection = checkboxes.map(box => box.checked);
    const columns = [view.a, view.b].map(({ sample, run }, index) => ({
      sample, run: { ...run, steps: [{ ...run.steps[0], status: index ? "blocked" as const : "done" as const }] },
    }));
    view.rerender(<MultiSampleRunGrid {...view.props} primaryRun={columns[0].run} columns={columns} />);
    expect(screen.getByText(/Current step · 1 of 1 · blocked/)).toBeTruthy();
    const current = view.container.querySelector(".current-step-target")!;
    expect(current.querySelector("strong")?.textContent).toBe("Etch");
    expect(current.querySelector("span")?.textContent).toBe("S-002");
    expect(second.getAttribute("aria-current")).toBe("step");
    expect(first.hasAttribute("aria-current")).toBe(false);
    fireEvent.click(screen.getByRole("button", { name: "Write note for S-002" }));
    expect(document.activeElement).toBe(notes[1]);
    expect(notes.map(input => input.value)).toEqual(["Keep 0", "Keep 1"]);
    expect(checkboxes.map(box => box.checked)).toEqual(selection);
    expect(view.onSaved).not.toHaveBeenCalled();
    expect(api.confirmRunSteps).not.toHaveBeenCalled();
  });

  it("counts the current plan, skips finished entries and never suggests writing on a closed run", () => {
    const { run, sample } = ownerFixture("a");
    const step = run.steps[0];
    run.steps = [
      { ...step, id: "old", planStatus: "superseded" },
      { ...step, id: "skipped", logicalStepKey: "skipped", status: "skipped" },
      { ...step, position: 1, planPosition: 1, status: "in_progress" },
    ];
    const renderGrid = () => <MultiSampleRunGrid primaryRun={run} columns={[{ sample, run }]} onSaved={vi.fn()} />;
    const view = render(renderGrid());
    expect(screen.getByText(/Current step · 2 of 2 · in progress/)).toBeTruthy();
    run.steps[2].status = "done";
    view.rerender(renderGrid());
    expect(screen.getByText(/No unfinished steps in this view/)).toBeTruthy();
    expect(screen.queryByRole("button", { name: /Write note/ })).toBeNull();
    run.status = "complete";
    run.steps[2].status = "pending";
    view.rerender(renderGrid());
    expect(view.container.querySelector(".current-run-step")).toBeNull();
  });
});

describe("Processing refresh scope from actual grid owner actions", () => {
  it("keeps mobile plan details and actual correction focus accessible after opening batch help", async () => {
    vi.stubGlobal("matchMedia", vi.fn((query: string) => ({ matches: true, media: query, addEventListener: vi.fn(), removeEventListener: vi.fn() })));
    const a = ownerFixture("a"), b = ownerFixture("b");
    const plannedTitle = "Long planned etching step with a complete procedure title";
    Object.assign(a.run.steps[0], { plannedTitle, plannedToolName: "Planned etcher", plannedParametersText: "Full planned parameters, including the exact duration.", plannedCommentsText: "Keep this complete plan note available." });
    const view = render(<MultiSampleRunGrid primaryRun={a.run} columns={[a, b]} onSaved={async () => {}} />);
    const help = screen.getByText("Plan and batch help").closest("details")!;
    expect(help.open).toBe(false);
    fireEvent.click(within(help).getByText("Plan and batch help"));
    expect(help.open).toBe(true);
    expect(within(help).getByText("Plan on the left; actual execution stays in each sample column.")).toBeTruthy();
    expect(within(help).getByText("Common actions use checked samples")).toBeTruthy();
    expect(screen.getByRole("checkbox", { name: "Owner a S-001" })).toBeTruthy();
    expect(screen.getByRole("checkbox", { name: "Owner b S-002" })).toBeTruthy();
    const planButton = screen.getByRole("button", { name: `View process-step details for ${plannedTitle}` });
    planButton.focus(); fireEvent.click(planButton);
    const plan = screen.getByRole("dialog", { name: plannedTitle });
    expect(within(plan).getByText("Planned etcher")).toBeTruthy();
    expect(within(plan).getByText("Full planned parameters, including the exact duration.")).toBeTruthy();
    expect(within(plan).getByText("Keep this complete plan note available.")).toBeTruthy();
    await waitFor(() => expect(document.activeElement).toBe(within(plan).getByRole("button", { name: "Close process-step details" })));
    fireEvent.keyDown(document, { key: "Escape" });
    await waitFor(() => expect(document.activeElement).toBe(planButton));
    expect(screen.queryByRole("dialog", { name: plannedTitle })).toBeNull();
    const correction = within(ownerCell(view.container, 0)).getByRole("button", { name: "Correct" });
    correction.focus(); fireEvent.click(correction);
    const actual = screen.getByRole("dialog", { name: "Correct execution" });
    await waitFor(() => expect(document.activeElement).toBe(within(actual).getByRole("combobox", { name: "Status" })));
    expect(within(actual).getByRole("textbox", { name: "Actual tool" })).toBeTruthy();
    fireEvent.click(within(actual).getByRole("button", { name: "Cancel" }));
    await waitFor(() => expect(document.activeElement).toBe(correction));
    expect(api.updateRunStep).not.toHaveBeenCalled();
    expect(api.confirmRunSteps).not.toHaveBeenCalled();
  });

  it.each([false, true])("refreshes exactly the edited fabrication owner after an accepted correction (adHoc=%s)", async adHoc => {
    const owner = renderOwners(undefined, { adHoc });
    fireEvent.click(within(ownerCell(owner.container, 1)).getByRole("button", { name: "Correct" }));
    const dialog = screen.getByRole("dialog", { name: "Correct execution" });
    fillExecution(dialog);
    if (adHoc) fireEvent.change(within(dialog).getByRole("textbox", { name: /^Step name/ }), { target: { value: "Owner B actual step" } });
    fireEvent.click(within(dialog).getByRole("button", { name: "Save correction" }));
    await waitFor(() => expect(owner.onSaved).toHaveBeenCalledTimes(1));
    expect(api.updateRunStep).toHaveBeenCalledExactlyOnceWith("sample-b", "run-b", "step-b", {
      status: "in_progress", title: adHoc ? "Owner B actual step" : "Etch", toolName: "Owner B tool", parametersText: "30 seconds", commentsText: "Corrected owner B only", deviationNote: "Observed result", notes: "Original note", expectedUpdatedAt: owner.b.run.steps[0].updatedAt,
      assetKey: undefined, assetId: undefined, assetMetadata: undefined,
    });
    expect(owner.onSaved).toHaveBeenCalledExactlyOnceWith(["sample-b"]);
    expect(api.createRunStep).not.toHaveBeenCalled();
    expect(screen.queryByRole("dialog", { name: "Correct execution" })).toBeNull();
  });

  it("refreshes only the owner of an accepted added fabrication step without changing its write payload", async () => {
    const owner = renderOwners();
    openAddMenu(owner.container);
    fireEvent.click(screen.getByRole("button", { name: "Fabrication" }));
    const dialog = screen.getByRole("dialog", { name: "Add fabrication step" });
    fireEvent.change(within(dialog).getByRole("textbox", { name: /^Step name/ }), { target: { value: "Owner B clean" } });
    fireEvent.change(within(dialog).getByRole("textbox", { name: /^Actual tool/ }), { target: { value: "Owner B tool" } });
    fireEvent.change(within(dialog).getByRole("textbox", { name: /^Actual parameters/ }), { target: { value: "30 seconds" } });
    fireEvent.change(within(dialog).getByRole("textbox", { name: /^What happened/ }), { target: { value: "Owner B insertion" } });
    fireEvent.change(within(dialog).getByRole("textbox", { name: /^Reason for deviation/ }), { target: { value: "Additional cleaning" } });
    fireEvent.click(within(dialog).getByRole("button", { name: "Add step" }));
    await waitFor(() => expect(owner.onSaved).toHaveBeenCalledTimes(1));
    expect(api.createRunStep).toHaveBeenCalledExactlyOnceWith("sample-b", "run-b", {
      afterStepId: "step-b", title: "Owner B clean", toolName: "Owner B tool", parametersText: "30 seconds", commentsText: "Owner B insertion", deviationNote: "Additional cleaning", assetKey: undefined, assetId: undefined, assetMetadata: undefined,
    });
    expect(owner.onSaved).toHaveBeenCalledExactlyOnceWith(["sample-b"]);
    expect(api.updateRunStep).not.toHaveBeenCalled();
    expect(screen.queryByRole("dialog", { name: "Add fabrication step" })).toBeNull();
  });

  it("keeps the original Metrology owner and refresh callback across a held insertion and a run-object update", async () => {
    const add = deferred<{ id: string }>(), refresh = deferred<void>();
    vi.mocked(api.createMetrologyRunEntry).mockReturnValue(add.promise);
    const onSaved = vi.fn<Saved>(() => refresh.promise), replacementOnSaved = vi.fn<Saved>(async () => {});
    const owner = renderOwners(onSaved);
    openAddMenu(owner.container); fireEvent.click(screen.getByRole("button", { name: "Metrology" }));
    const dialog = screen.getByRole("dialog", { name: "Add metrology" });
    fireEvent.click(await within(dialog).findByRole("button", { name: /SEM.*Add/ }));
    expect(api.createMetrologyRunEntry).toHaveBeenCalledExactlyOnceWith("sample-b", "run-b", { templateVersionId: savedTemplate.id, afterStepId: "step-b" });
    expect(onSaved).not.toHaveBeenCalled();
    const freshRun: SampleRun = { ...owner.b.run, steps: owner.b.run.steps.map(step => ({ ...step, updatedAt: "2026-10-10T12:35:00Z" })) };
    const freshSample: SampleDetail = { ...owner.b.sample, updatedAt: "2026-10-10T12:35:00Z", runs: [freshRun] };
    owner.rerender(<MultiSampleRunGrid {...owner.props} columns={[owner.a, { sample: freshSample, run: freshRun }]} onSaved={replacementOnSaved} />);
    await act(async () => add.resolve({ id: "accepted-metrology-b" }));
    expect(onSaved).toHaveBeenCalledExactlyOnceWith(["sample-b"]);
    expect(replacementOnSaved).not.toHaveBeenCalled();
    expect((within(dialog).getByRole("button", { name: "Close" }) as HTMLButtonElement).disabled).toBe(true);
    expect(api.createMetrologyTemplate).not.toHaveBeenCalled();
    expect(api.createMetrologyRunEntry).toHaveBeenCalledTimes(1);
    await act(async () => refresh.resolve());
    expect(screen.queryByRole("dialog", { name: "Add metrology" })).toBeNull();
  });

  it("refreshes both exact accepted owners for a grouped action", async () => {
    const owner = renderOwners();
    fireEvent.click(screen.getByRole("button", { name: "Confirm 2 selected sample steps as done" }));
    await waitFor(() => expect(owner.onSaved).toHaveBeenCalledTimes(1));
    expect(api.confirmRunSteps).toHaveBeenCalledExactlyOnceWith({ targets: [
      { sampleId: "sample-a", runId: "run-a", stepId: "step-a", expectedUpdatedAt: owner.a.run.steps[0].updatedAt },
      { sampleId: "sample-b", runId: "run-b", stepId: "step-b", expectedUpdatedAt: owner.b.run.steps[0].updatedAt },
    ] });
    expect(owner.onSaved).toHaveBeenCalledExactlyOnceWith(["sample-a", "sample-b"]);
    expect(api.updateRunStep).not.toHaveBeenCalled();
  });

  it("keeps all three original owners and the original callback across held grouped confirmation and new props", async () => {
    const confirm = deferred<{ ok: true; confirmed: number }>(), refresh = deferred<void>();
    vi.mocked(api.confirmRunSteps).mockReturnValue(confirm.promise);
    const onSaved = vi.fn<Saved>(() => refresh.promise), replacementOnSaved = vi.fn<Saved>(async () => {});
    const a = ownerFixture("a"), b = ownerFixture("b"), c = ownerFixture("c");
    const props = { primaryRun: a.run, columns: [a, b, c], onSaved };
    const view = render(<MultiSampleRunGrid {...props} />);
    fireEvent.click(screen.getByRole("button", { name: "Confirm 3 selected sample steps as done" }));
    const expectedTargets = [a, b, c].map(({ sample, run }) => ({ sampleId: sample.id, runId: run.id, stepId: run.steps[0].id, expectedUpdatedAt: run.steps[0].updatedAt }));
    expect(api.confirmRunSteps).toHaveBeenCalledExactlyOnceWith({ targets: expectedTargets });
    expect(onSaved).not.toHaveBeenCalled();
    const freshColumns = [a, b, c].map(({ sample, run }) => {
      const freshRun = { ...run, steps: run.steps.map(step => ({ ...step, updatedAt: "2026-10-10T14:10:00Z" })) };
      return { sample: { ...sample, runs: [freshRun] }, run: freshRun };
    });
    view.rerender(<MultiSampleRunGrid {...props} columns={freshColumns} onSaved={replacementOnSaved} />);
    fireEvent.click(screen.getByRole("checkbox", { name: "Owner c S-002" }));
    await act(async () => confirm.resolve({ ok: true, confirmed: 3 }));
    expect(onSaved).toHaveBeenCalledExactlyOnceWith(["sample-a", "sample-b", "sample-c"]);
    expect(replacementOnSaved).not.toHaveBeenCalled();
    expect(api.confirmRunSteps).toHaveBeenCalledExactlyOnceWith({ targets: expectedTargets });
    expect(screen.getByRole("button", { name: "Saving confirmed steps" }).hasAttribute("disabled")).toBe(true);
    await act(async () => refresh.resolve());
    expect(screen.queryByRole("button", { name: "Saving confirmed steps" })).toBeNull();
    expect(screen.getByRole("button", { name: "Confirm 2 selected sample steps as done" }).hasAttribute("disabled")).toBe(false);
    expect(api.confirmRunSteps).toHaveBeenCalledTimes(1);
  });
});
