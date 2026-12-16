import { act, cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { createMemoryRouter, Outlet, RouterProvider } from "react-router-dom";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { SampleDetail, SampleListResponse } from "../shared/types";
import { api } from "./lib/api";
import { SampleDirectoryHistory } from "./lib/sample-directory-navigation";
import { NewSamplePage } from "./pages/NewSamplePage";
import { ProcessingPage } from "./pages/ProcessingPage";
import { ProcessingWorkspacePage } from "./pages/ProcessingWorkspacePage";
import { SamplePage } from "./pages/SamplePage";
import { SamplesPage } from "./pages/SamplesPage";
import { SampleTimelinePage } from "./pages/SampleTimelinePage";
import { WorkbookImportPage } from "./pages/WorkbookImportPage";

vi.mock("./components/FabubloxImporter", () => ({
  FabubloxImporter: ({ onImported }: { onImported: (result: { templateVersionId: string }) => Promise<void> }) =>
    <button onClick={() => void onImported({ templateVersionId: "template-a" })}>Finish import</button>,
}));

const timestamp = "2026-12-16T00:00:00.000Z";
const sample: SampleDetail = {
  id: "sample-a", code: "FILM-01", title: "Nitride film", status: "stored", location: "Rack A",
  description: null, parentId: null, inheritedStateHash: null, pinned: false, createdAt: timestamp, updatedAt: timestamp,
  latestWorkflowName: null, latestWorkflowVersion: null, latestRunStatus: null, currentStepTitle: null,
  currentStateStepTitle: null, currentStateThumbnailKey: null,
  parent: null, children: [], runs: [], events: [], stateVerifications: [], comments: [],
};
function results(samples: SampleDetail[] = [], all = samples.length, page = 1): SampleListResponse {
  return {
    samples, facets: { active: 0, complete: 0, cancelled: 0, all },
    pagination: { page, pageSize: 50, total: (page - 1) * 50 + samples.length, totalPages: page },
  };
}

let router: ReturnType<typeof createMemoryRouter>;
function mount(path: string, state?: unknown) {
  const url = new URL(path, "https://example.test");
  router = createMemoryRouter([{
    element: <SampleDirectoryHistory><Outlet /></SampleDirectoryHistory>,
    children: [
      { path: "/samples", element: <SamplesPage /> },
      { path: "/samples/new", element: <NewSamplePage /> },
      { path: "/samples/:sampleId", element: <SamplePage /> },
      { path: "/samples/:sampleId/timeline", element: <SampleTimelinePage /> },
      { path: "/processing", element: <ProcessingPage /> },
      { path: "/processing/:sampleId", element: <ProcessingWorkspacePage /> },
      { path: "/settings/import-workbook", element: <WorkbookImportPage /> },
      { path: "/templates/:id", element: <h1>Accepted template</h1> },
    ],
  }], { initialEntries: [{ pathname: url.pathname, search: url.search, state }] });
  render(<RouterProvider router={router} />);
}
const route = () => router.state.location.pathname + router.state.location.search;
const row = () => screen.findByRole("link", { name: /FILM-01/ });
const button = (name: string | RegExp) => screen.getByRole("button", { name });
const search = () => screen.getByRole("searchbox") as HTMLInputElement;
const filtered = "/samples?q=film&location=Rack+A&status=stored&sort=code-asc&page=2";

beforeEach(() => {
  vi.stubGlobal("matchMedia", () => ({ matches: false, addEventListener() {}, removeEventListener() {} }));
  vi.spyOn(api, "listSampleDirectoryOptions").mockResolvedValue({ locations: [], parents: [], workflows: [] });
  vi.spyOn(api, "getSample").mockResolvedValue(sample);
  vi.spyOn(api, "getProcessingSample").mockResolvedValue(sample);
  vi.stubGlobal("fetch", vi.fn(() => Promise.resolve(Response.json({
    provider: null, available: false, authentication: "not_configured", message: "File storage is not configured.",
  }))));
});
afterEach(() => {
  cleanup();
  router.dispose();
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
  vi.useRealTimers();
});

describe("Returning to Samples and Processing", () => {
  it("keeps the filtered page through the timeline, re-reads and focuses the row by ID", async () => {
    const other = { ...sample, id: "other", code: "OTHER" };
    const list = vi.spyOn(api, "listSamples").mockResolvedValueOnce(results([sample, other], 52, 2))
      .mockResolvedValueOnce(results([other, sample], 52, 2));
    mount(filtered);
    const link = await row();
    expect(link.getAttribute("href")).toBe("/samples/sample-a");
    fireEvent.click(link);
    fireEvent.click(await screen.findByRole("link", { name: "View full timeline" }));
    fireEvent.click(await screen.findByRole("link", { name: "Open sample" }));
    const back = await screen.findByRole("link", { name: "← Samples" });
    expect(back.getAttribute("href")).toBe(filtered);
    fireEvent.click(back);
    expect(await row()).toBe(document.activeElement);
    expect(route()).toBe(filtered);
    expect(search().value).toBe("film");
    expect(list).toHaveBeenCalledTimes(2);
    expect(list.mock.calls[1][0]).toMatchObject({ query: "film", page: 2, location: "Rack A", sampleStatus: "stored", sort: "code-asc" });
  });

  it.each([filtered, "/processing?status=all&q=film&page=2"])("remembers the row on browser Back from %s", async path => {
    vi.spyOn(api, "listSamples").mockResolvedValue(results([sample], 51, 2));
    mount(path);
    fireEvent.click(await row());
    await screen.findByRole("heading", { name: sample.title });
    await act(async () => { await router.navigate(-1); });
    expect(await row()).toBe(document.activeElement);
    expect(route()).toBe(path);
    await act(async () => { await router.navigate("/samples"); });
    expect(await row()).not.toBe(document.activeElement);
  });

  it("returns to Processing after opening the same sample from its workspace", async () => {
    const path = "/processing?q=film&status=all";
    vi.spyOn(api, "listSamples").mockResolvedValue(results([sample]));
    mount(path);
    fireEvent.click(await row());
    fireEvent.click(await screen.findByRole("link", { name: "Open sample" }));
    await screen.findByRole("link", { name: "View full timeline" });
    fireEvent.click(screen.getByRole("link", { name: "← Processing" }));
    expect(await row()).toBe(document.activeElement);
    expect(route()).toBe(path);
  });

  it("resumes the picker after the first import without starting a run or losing the filtered directory", async () => {
    vi.spyOn(api, "listSamples").mockResolvedValue(results([sample], 51, 2));
    const families = vi.spyOn(api, "listTemplateFamilies")
      .mockResolvedValueOnce({ families: [], pagination: { page: 1, pageSize: 50, total: 0, totalPages: 1 } })
      .mockRejectedValueOnce(new Error("Fresh template read interrupted"));
    const start = vi.spyOn(api, "startProcessRun");
    mount(filtered);
    fireEvent.click(await row());
    fireEvent.click(await screen.findByRole("link", { name: "Start first process" }));
    fireEvent.click(await screen.findByRole("link", { name: "Import workbook" }));
    expect((await screen.findByRole("link", { name: "Return to sample" })).getAttribute("href")).toBe("/processing/sample-a");
    fireEvent.click(await screen.findByRole("button", { name: "Finish import" }));
    await screen.findByText("Fresh template read interrupted");
    expect(families).toHaveBeenCalledTimes(2);
    expect(route()).toBe("/processing/sample-a");
    expect(start).not.toHaveBeenCalled();
    fireEvent.click(button("Cancel"));
    fireEvent.click(await screen.findByRole("link", { name: "← Samples" }));
    expect(await row()).toBe(document.activeElement);
    expect(route()).toBe(filtered);
  });

  it("ignores external return paths and sample IDs supplied by a workbook URL", async () => {
    mount("/settings/import-workbook?workbookSampleId=sample-b", { workbookSampleId: "//outside.invalid" });
    const accept = await screen.findByRole("button", { name: "Finish import" });
    expect(screen.queryByRole("link", { name: "Return to sample" })).toBeNull();
    fireEvent.click(accept);
    await screen.findByRole("heading", { name: "Accepted template" });
    expect(route()).toBe("/templates/template-a");
  });

  it("avoids focusing an unrelated row when edits remove the original match", async () => {
    vi.spyOn(api, "listSamples").mockResolvedValueOnce(results([sample]))
      .mockResolvedValueOnce(results([{ ...sample, id: "other", code: "OTHER" }]));
    mount("/samples?status=stored");
    fireEvent.click(await row());
    fireEvent.click(await screen.findByRole("link", { name: "← Samples" }));
    expect(await screen.findByRole("link", { name: /OTHER/ })).not.toBe(document.activeElement);
    expect(route()).toBe("/samples?status=stored");
  });

  it("keeps focus on a control the user chose during a delayed return", async () => {
    let finish!: (data: SampleListResponse) => void;
    vi.spyOn(api, "listSamples").mockReturnValue(new Promise(resolve => { finish = resolve; }));
    mount(filtered, { restoreSampleId: sample.id });
    const field = search();
    field.focus();
    await act(async () => finish(results([sample], 51, 2)));
    await row();
    expect(document.activeElement).toBe(field);
  });

  it.each([undefined, { sampleDirectory: "//elsewhere.invalid", search: "?q=abc" },
    { sampleDirectory: "/processing", search: "/unexpected" }])("keeps a safe default for missing or invalid entry state %j", async state => {
    mount("/samples/sample-a", state);
    expect((await screen.findByRole("link", { name: "← Samples" })).getAttribute("href")).toBe("/samples");
  });
});

describe("Sample discovery and creation", () => {
  it.each([
    ["Sample code", 100], ["Sample name", 200], ["Location", 500], ["Description", 10_000],
  ] as const)("keeps a long %s paste intact and identifies the field before any write", async (label, limit) => {
    const write = vi.spyOn(api, "createSample").mockResolvedValue({ id: sample.id });
    mount("/samples/new");
    fireEvent.change(screen.getByLabelText("Sample code"), { target: { value: sample.code } });
    fireEvent.change(screen.getByLabelText("Sample name"), { target: { value: sample.title } });
    const input = screen.getByLabelText(label) as HTMLInputElement;
    const paste = "W".repeat(limit + 1);
    fireEvent.change(input, { target: { value: paste } });
    fireEvent.click(button("Create sample"));
    const error = await screen.findByRole("alert");
    expect(error.textContent).toContain(`Use ${limit} or fewer.`);
    expect(input.value).toBe(paste);
    expect(input.getAttribute("aria-describedby")).toBe(error.id);
    expect(document.activeElement).toBe(input);
    expect(write).not.toHaveBeenCalled();
    fireEvent.change(input, { target: { value: paste.slice(0, limit) } });
    expect(screen.queryByRole("alert")).toBeNull();
    fireEvent.click(button("Create sample"));
    await waitFor(() => expect(route()).toBe("/samples/sample-a"));
    expect(write).toHaveBeenCalledTimes(1);
  });

  it("rejects blank codes, then refocuses a duplicate code without losing the draft", async () => {
    const write = vi.spyOn(api, "createSample")
      .mockRejectedValueOnce(new Error("Sample code FILM-01 already exists"))
      .mockResolvedValueOnce({ id: sample.id });
    mount("/samples/new", { sampleDirectory: "/processing", search: "?q=film&status=all" });
    const code = screen.getByLabelText("Sample code");
    const title = screen.getByLabelText("Sample name") as HTMLInputElement;
    fireEvent.change(title, { target: { value: "Unpublished name" } });
    fireEvent.change(code, { target: { value: "  " } });
    fireEvent.click(button("Create sample"));
    expect((await screen.findByRole("alert")).textContent).toContain("blank");
    expect(write).not.toHaveBeenCalled();
    fireEvent.change(code, { target: { value: " FILM-01 " } });
    fireEvent.click(button("Create sample"));
    await screen.findByText(/already in use/);
    expect(document.activeElement).toBe(code);
    expect(title.value).toBe("Unpublished name");
    expect(write).toHaveBeenCalledTimes(1);
    fireEvent.change(code, { target: { value: "FILM-02" } });
    fireEvent.click(button("Create sample"));
    expect((await screen.findByRole("link", { name: "← Processing" })).getAttribute("href")).toBe("/processing?q=film&status=all");
    expect(write).toHaveBeenLastCalledWith(expect.objectContaining({ code: "FILM-02", title: title.value, status: "stored" }));
  });

  it.each(["/samples", "/processing"])("gives the first sample one visible creation action on %s", async path => {
    vi.spyOn(api, "listSamples").mockResolvedValue(results());
    mount(path);
    await screen.findByRole("heading", { name: path === "/samples" ? "No samples yet" : "Start with a sample" });
    const create = screen.getByRole("link", { name: "New sample" });
    expect(create.closest(".empty-state")).toBeTruthy();
    fireEvent.click(create);
    expect((await screen.findByRole("combobox", { name: "Status" }) as HTMLSelectElement).value).toBe("stored");
    expect(screen.getByText(/code is permanent/)).toBeTruthy();
    expect(screen.getByText(/Find stored samples under All/)).toBeTruthy();
    fireEvent.click(screen.getByRole("link", { name: "Cancel" }));
    await waitFor(() => expect(route()).toBe(path));
  });

  it.each([filtered, "/processing?status=all&q=film&page=2"])("cancels creation without losing the page or sending a write on %s", async path => {
    vi.spyOn(api, "listSamples").mockResolvedValue(results([sample], 51, 2));
    const write = vi.spyOn(api, "createSample");
    mount(path);
    await row();
    fireEvent.click(screen.getByRole("link", { name: "New sample" }));
    const cancel = await screen.findByRole("link", { name: "Cancel" });
    expect(cancel.getAttribute("href")).toBe(path);
    fireEvent.click(cancel);
    await row();
    expect(route()).toBe(path);
    expect(write).not.toHaveBeenCalled();
  });

  it("keeps the search when switching to a status that includes the match", async () => {
    const list = vi.spyOn(api, "listSamples").mockResolvedValueOnce(results([], 1)).mockResolvedValueOnce(results([sample]));
    mount("/processing?status=complete&q=film");
    await screen.findByRole("heading", { name: "No matches in Completed" });
    expect(screen.getByText("1 sample matches your search across all statuses.")).toBeTruthy();
    fireEvent.click(button("Show all matches"));
    await row();
    expect(route()).toBe("/processing?status=all&q=film");
    expect(search().value).toBe("film");
    expect(document.activeElement).toBe(button(/^All/));
    expect(list.mock.calls[1][0]).toMatchObject({ query: "film", status: "all", page: 1 });
    expect(list).toHaveBeenCalledTimes(2);
  });

  it("never claims the installation is empty when status counts are unavailable", async () => {
    vi.spyOn(api, "listSamples").mockResolvedValue({ samples: [], pagination: results().pagination });
    mount("/processing");
    await screen.findByText("No active processing");
    expect(screen.queryByText("Start with a sample")).toBeNull();
    expect(button(/^All/).textContent).toContain("—");
  });

  it.each([
    ["/processing?q=missing&status=all", "/processing?status=all"],
    ["/samples?status=stored&q=missing&sort=code-desc", "/samples?status=stored&sort=code-desc"],
  ])("clears only the query and returns focus to Search on %s", async (path, expected) => {
    vi.spyOn(api, "listSamples").mockResolvedValueOnce(results()).mockResolvedValueOnce(results([sample]));
    mount(path);
    fireEvent.click(await screen.findByRole("button", { name: "Clear search" }));
    await row();
    expect(route()).toBe(expected);
    expect(search().value).toBe("");
    expect(document.activeElement).toBe(search());
  });

  it("can drop every sample filter while retaining the search and sort", async () => {
    vi.spyOn(api, "listSamples").mockResolvedValueOnce(results()).mockResolvedValueOnce(results([sample]));
    mount("/samples?q=film&status=active&parent=seed&process=Etch&location=Box&sort=code-desc");
    const filters = within(screen.getByRole("group", { name: "Active sample filters and sorting" }));
    expect(filters.getAllByRole("button", { name: /^Remove / })).toHaveLength(5);
    fireEvent.click(await screen.findByRole("button", { name: "Clear filters" }));
    await row();
    expect(route()).toBe("/samples?q=film&sort=code-desc");
    expect(filters.getAllByRole("button", { name: /^Remove / })).toHaveLength(1);
    expect(filters.getByRole("button", { name: /Remove Sample code/ })).toBeTruthy();
    expect(document.activeElement).toBe(button(/Filter & sort/));
  });

  it("discards draft filters on Escape and returns focus after applying a new filter", async () => {
    const list = vi.spyOn(api, "listSamples").mockResolvedValue(results([sample]));
    mount("/samples?q=film");
    await row();
    const trigger = button(/Filter & sort/);
    fireEvent.click(trigger);
    const location = screen.getByLabelText("Location");
    fireEvent.change(location, { target: { value: "Box" } });
    fireEvent.keyDown(location, { key: "Escape", isComposing: true });
    expect(trigger.getAttribute("aria-expanded")).toBe("true");
    fireEvent.keyDown(location, { key: "Escape" });
    expect(document.activeElement).toBe(trigger);
    expect(trigger.getAttribute("aria-expanded")).toBe("false");
    expect(list).toHaveBeenCalledTimes(1);
    fireEvent.click(trigger);
    expect((screen.getByLabelText("Location") as HTMLInputElement).value).toBe("");
    fireEvent.change(screen.getByLabelText("Location"), { target: { value: "Rack A" } });
    fireEvent.click(button("Apply"));
    await waitFor(() => expect(route()).toBe("/samples?q=film&location=Rack+A"));
    expect(document.activeElement).toBe(trigger);
  });

  it.each(["/samples", "/processing"])("waits for composition to finish before querying %s", async path => {
    const list = vi.spyOn(api, "listSamples").mockResolvedValue(results([sample]));
    mount(path);
    await row();
    vi.useFakeTimers();
    const field = search();
    fireEvent.compositionStart(field);
    fireEvent.change(field, { target: { value: "yang" } });
    await act(async () => { await vi.advanceTimersByTimeAsync(500); });
    expect(list).toHaveBeenCalledTimes(1);
    fireEvent.compositionEnd(field, { target: { value: "样品" } });
    await act(async () => { await vi.advanceTimersByTimeAsync(200); });
    expect(list).toHaveBeenCalledTimes(2);
    expect(list.mock.calls[1][0]).toMatchObject({ query: "样品", page: 1 });
    expect(search().value).toBe("样品");
  });
});
