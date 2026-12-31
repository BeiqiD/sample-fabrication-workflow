import { useLayoutEffect } from "react";
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { createMemoryRouter, RouterProvider } from "react-router-dom";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { NoteDraftGuard } from "./components/NoteDraftGuard";
import { useWorkspacePosition } from "./components/ContinueProcessing";
import { buildRunGrid } from "./lib/runGrid";
import { ProcessingPage } from "./pages/ProcessingPage";
import { ProcessingWorkspacePage } from "./pages/ProcessingWorkspacePage";
import { api } from "./lib/api";
import * as auth from "./lib/authentication-client";
import { processingDetail } from "./processing-test-fixture";
import { bookmarkPath, readBookmark, rememberWorkspace, forgetBookmark } from "./lib/processing-memory";

const column = (id: string) => {
  const sample = processingDetail(id);
  return { sample, run: sample.runs[0] };
};
const columns = [column("s1"), column("s2")];
const target = { sampleId: "s2", stepId: "step-s2" };
const owner = { ...auth.captureApplicationOwner(), subject: "actor-a" };
const savedView = "/processing/s1?run=run-s1&with=s2";
const resume = () => screen.getByRole("link", { name: "Resume last workspace" });

beforeEach(() => {
  vi.spyOn(auth, "captureApplicationOwner").mockReturnValue(owner);
  vi.stubGlobal("fetch", vi.fn().mockRejectedValue(new Error("Unexpected network request")));
  vi.stubGlobal("matchMedia", vi.fn(() => ({ matches: false, addEventListener: vi.fn(), removeEventListener: vi.fn() })));
  vi.stubGlobal("ResizeObserver", class { observe() {} unobserve() {} disconnect() {} });
  vi.spyOn(api, "getManagedStorageStatus").mockResolvedValue({ provider: null, available: false, authentication: "not_configured", message: "Unavailable" });
  vi.spyOn(api, "listSamples").mockResolvedValue({ samples: columns.map(c => c.sample),
    pagination: {page:1, pageSize:50, total:2, totalPages:1}, facets:{active:2, complete:0, cancelled:0, all:2} });
  vi.spyOn(api, "getProcessingSample").mockImplementation(async id => processingDetail(id));
});
afterEach(() => {
  try { expect(fetch).not.toHaveBeenCalled(); }
  finally { cleanup(); vi.restoreAllMocks(); vi.unstubAllGlobals(); localStorage.clear(); sessionStorage.clear(); }
});

function mount(entry = "/processing?q=private") {
  const router = createMemoryRouter([
    { path: "/processing", element: <ProcessingPage /> },
    { path: "/processing/:sampleId", element: <NoteDraftGuard processing><ProcessingWorkspacePage /></NoteDraftGuard> },
  ], { initialEntries: [entry] });
  render(<RouterProvider router={router} />);
  return router;
}

it("keeps a newly focused step when the initial workspace effect has yet to run", () => {
  const first = { sampleId: "s1", stepId: "step-s1" };
  rememberWorkspace(owner, columns, first);
  const reveal = vi.fn();
  function EarlyInteraction() {
    const { remember } = useWorkspacePosition(columns, buildRunGrid(columns), true, undefined, first, reveal);
    useLayoutEffect(() => { remember(target); }, []);
    return null;
  }
  render(<EarlyInteraction />);
  expect(readBookmark(owner)?.point).toEqual(target);
  expect(reveal).not.toHaveBeenCalled();
});

it("remembers IDs only, reads fresh data, restores the exact cell but no group targets", async () => {
  const router = mount(savedView);
  const cell = await screen.findByRole("group", { name: "S2 · Etch" });
  fireEvent.pointerDown(cell);
  expect(readBookmark(owner)?.point).toEqual(target);
  expect(bookmarkPath(readBookmark(owner)!)).toEqual(savedView);
  expect(JSON.stringify(localStorage)).not.toMatch(/Etch|Original note|private|selection|revision|Process family/);
  fireEvent.click(screen.getByRole("link", { name: /← Processing/ }));
  expect((await screen.findByRole("link", { name: "Resume last workspace" })).getAttribute("href")).toBe(savedView);
  fireEvent.click(resume());
  await screen.findByText(/Workspace restored/);
  expect(router.state.location.search).toBe("?run=run-s1&with=s2");
  expect(api.getProcessingSample).toHaveBeenCalledTimes(4);
  expect(document.activeElement).toBe(screen.getByRole("group", { name: "S2 · Etch" }));
  expect(document.querySelectorAll(".sample-column-header input:checked")).toHaveLength(0);
  fireEvent.click(screen.getByRole("link", { name: /← Processing/ }));
  fireEvent.click(await screen.findByRole("button", {name:"Forget"}));
  expect(readBookmark(owner)).toBeNull();
  expect(screen.queryByRole("link", { name: "Resume last workspace" })).toBeNull();
});

it("rejects old steps and mismatched runs and keeps directory search out of the bookmark", async () => {
  rememberWorkspace(owner, columns, target);
  vi.mocked(api.getProcessingSample).mockImplementation(async id => {
    const fresh = processingDetail(id);
    if (id === "s2") fresh.runs[0].id = "run-replacement";
    return fresh;
  });
  mount();
  fireEvent.click(resume());
  await screen.findByText(/no longer available/);
  expect(document.activeElement).toBe(document.body);
  expect(screen.getByRole("link", {name:/← Processing/}).getAttribute("href")).toBe("/processing?q=private");
  expect(JSON.stringify(localStorage)).not.toContain("private");
  expect(document.querySelectorAll(".sample-column-header input:checked")).toHaveLength(0);
});

it("handles an unavailable secondary sample without silently dropping it", async () => {
  rememberWorkspace(owner, columns, target);
  vi.mocked(api.getProcessingSample).mockImplementation(async id => {
    if (id === "s2") throw new Error("No longer shared");
    return processingDetail(id);
  });
  const router = mount();
  fireEvent.click(resume());
  fireEvent.click(await screen.findByRole("button", { name: "Open primary sample only" }));
  await waitFor(() => expect(router.state.location.search).toBe("?run=run-s1"));
  await screen.findByRole("group", { name: "S1 · Etch" });
  expect(readBookmark(owner)?.columns).toHaveLength(1);
});

it("ignores unowned, corrupt, injected, expired, future or stale-owner bookmarks", () => {
  rememberWorkspace({...owner, subject:null}, columns, target);
  rememberWorkspace({...owner, isCurrent:() => false}, columns, target);
  expect(localStorage.length).toBe(0);
  rememberWorkspace(owner, columns, target);
  const saved = readBookmark(owner)!;
  expect(readBookmark({...owner, subject:"actor-b"})).toBeNull();
  expect(readBookmark({...owner, isCurrent:() => false})).toBeNull();
  forgetBookmark(owner, { ...saved, at: saved.at - 1 });
  expect(readBookmark(owner)).toEqual(saved);
  const key = localStorage.key(0)!;
  for (const value of [ { columns: [{id:"evil?with=fake",run:"x"}] }, { columns:[saved.columns[0], saved.columns[0]] },
    { at: Date.now() - 8*86400000 }, { at: Date.now()+10000 }, {point:{...target,sampleId:"x"}} ]) {
    localStorage.setItem(key, JSON.stringify({...saved, ...value}));
    expect(readBookmark(owner)).toBeNull();
  }
  localStorage.setItem(key, "{broken");
  expect(readBookmark(owner)).toBeNull();
  vi.spyOn(Storage.prototype, "getItem").mockImplementation(() => { throw new Error("Denied"); });
  expect(() => rememberWorkspace(owner, columns, target)).not.toThrow();
  expect(readBookmark(owner)).toBeNull();
});

it("shows the original shared draft targets without checking them or changing the saved text",async () => {
  mount(savedView);
  const select = (code:string) => fireEvent.click(screen.getByRole("checkbox",{name:new RegExp(code)}));
  await screen.findByRole("group", {name:"S2 · Etch"});
  select("S1");
  fireEvent.click(screen.getByRole("button",{name:"Add a comment to checked samples"}));
  const field = () => screen.getByRole("textbox",{name:"Add to checked samples"}) as HTMLTextAreaElement;
  fireEvent.change(field(),{target:{value:"Check sample 2 later"}});
  fireEvent.click(screen.getByRole("link",{name:/← Processing/}));
  fireEvent.click(await screen.findByRole("button",{name:"Keep drafts and leave"}));
  fireEvent.click(await screen.findByRole("link",{name:"Resume last workspace"}));
  await screen.findByText("Check S2");
  expect(document.querySelectorAll(".sample-column-header input:checked")).toHaveLength(0);
  fireEvent.click(screen.getByRole("button",{name:"Review draft"}));
  const restore = () => screen.getByRole("button",{name:"Restore draft"}) as HTMLButtonElement;
  expect(restore().disabled).toBe(true);
  select("S1");
  expect(restore().disabled).toBe(true);
  expect(field().value).toEqual("");
  select("S1");
  select("S2");
  fireEvent.click(restore());
  expect(field().value).toBe("Check sample 2 later");
  expect(document.querySelectorAll(".sample-column-header input:checked")).toHaveLength(1);
});
