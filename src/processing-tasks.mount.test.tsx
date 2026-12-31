import { act, cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { createMemoryRouter, RouterProvider } from "react-router-dom";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import type { ProcessingTaskPage } from "../shared/types";
import { api } from "./lib/api";
import { processingDetail } from "./processing-test-fixture";
import { ProcessingPage } from "./pages/ProcessingPage";
import { ProcessingWorkspacePage } from "./pages/ProcessingWorkspacePage";

const sample = processingDetail("t", 0, "blocked");
const task = { sampleId:"t", sampleCode:"T", sampleTitle:"Focus wafer", runId:"run-t", runName:"Etch process",
  sequenceNo:1, stepId:"step-t", title:"Etch", status:"blocked" as const, entryKind:"fabrication" as const,
  updatedAt:sample.updatedAt, toolName:"Plasma" };
const response: ProcessingTaskPage = { tasks:[task], counts:{blocked:1,in_progress:0,pending:0},
  pagination:{ page:1,pageSize:25,total:1,totalPages:1 } };
const tasks = "/processing?view=tasks";
function mount(url = tasks) {
  const router = createMemoryRouter([
    {path:"/processing",element:<ProcessingPage />},
    {path:"/processing/:sampleId",element:<ProcessingWorkspacePage />},
  ],{initialEntries:[url]});
  render(<RouterProvider router={router} />);
  return router;
}
const read = vi.fn<typeof api.processingTasks>();
beforeEach(() => {
  vi.stubGlobal("fetch",vi.fn().mockRejectedValue(new Error("Unexpected network request")));
  vi.stubGlobal("ResizeObserver",class { observe() {} unobserve() {} disconnect() {} });
  vi.stubGlobal("matchMedia",vi.fn(() => ({matches:false,addEventListener:vi.fn(),removeEventListener:vi.fn()})));
  vi.spyOn(window,"scrollTo").mockImplementation(() => {});
  vi.spyOn(api,"getManagedStorageStatus").mockResolvedValue({provider:null,available:false,authentication:"not_configured",message:"Unavailable"});
  read.mockReset().mockResolvedValue(response);
  vi.spyOn(api,"processingTasks").mockImplementation(read);
  vi.spyOn(api,"getProcessingSample").mockImplementation(async id => id === "t" ? sample : processingDetail(id));
  vi.spyOn(api,"listSamples").mockResolvedValue({samples:[sample],pagination:{page:1,pageSize:50,total:1,totalPages:1},facets:{active:1,all:1,complete:0,cancelled:0}});
});
afterEach(() => {
  try { expect(fetch).not.toHaveBeenCalled(); }
  finally { cleanup(); vi.restoreAllMocks(); vi.unstubAllGlobals(); sessionStorage.clear(); localStorage.clear(); }
});

it("reads only on demand and returns from the exact current task with both directory contexts intact",async () => {
  const router = mount("/processing?q=original&status=all");
  await screen.findByText("Next · Etch");
  expect(read).not.toHaveBeenCalled();
  fireEvent.click(screen.getByRole("link",{name:"Task overview"}));
  await screen.findByRole("link",{name:/Focus wafer/});
  expect(api.getProcessingSample).not.toHaveBeenCalled();
  fireEvent.click(screen.getByRole("button",{name:/Blocked/}));
  fireEvent.change(screen.getByRole("searchbox"),{target:{value:"Plasma"}});
  await waitFor(() => expect(read.mock.calls.at(-1)?.[0]).toMatchObject({query:"Plasma",status:"blocked",page:1}));
  const path = router.state.location.search;
  expect(path).toContain("q=original");
  expect(path).toContain("taskQ=Plasma");
  fireEvent.click(await screen.findByRole("link",{name:/Focus wafer/}));
  const cell = await screen.findByRole("group",{name:"T · Etch"});
  expect(document.activeElement).toBe(cell);
  expect(router.state.location.search).toBe("?run=run-t&step=step-t");
  fireEvent.click(screen.getByRole("link",{name:/← Task overview/}));
  const row = await screen.findByRole("link",{name:/Focus wafer/});
  expect(document.activeElement).toBe(row);
  expect(router.state.location.search).toBe(path);
  fireEvent.click(screen.getByRole("link",{name:/← Processing/}));
  await screen.findByText("Next · Etch");
  expect(router.state.location.search).toBe("?q=original&status=all");
});

it("drops stale responses and handles page changes, refresh and retry",async () => {
  let resolve!: (value:ProcessingTaskPage) => void;
  read.mockReturnValueOnce(new Promise(done => { resolve = done; }));
  read.mockResolvedValueOnce({...response,pagination:{...response.pagination,total:26,totalPages:2}});
  read.mockResolvedValueOnce({...response,pagination:{...response.pagination,page:2,total:26,totalPages:2}});
  read.mockRejectedValueOnce(new Error("Temporary read error"));
  const router = mount();
  fireEvent.click(screen.getByRole("button",{name:/Blocked/}));
  await screen.findByText("Focus wafer");
  expect(read.mock.calls[0][0].signal.aborted).toBe(true);
  await act(async () => resolve({...response,tasks:[{...task,title:"Stale task"}]}));
  expect(screen.queryByText("Stale task")).toBeNull();
  fireEvent.click(screen.getByRole("button",{name:"Next"}));
  await screen.findByText("Page 2 of 2");
  expect(router.state.location.search).toContain("taskPage=2");
  fireEvent.click(screen.getByRole("button",{name:"Refresh tasks"}));
  await screen.findByText("Temporary read error");
  expect(screen.queryByText("Focus wafer")).toBeNull();
  fireEvent.click(screen.getByRole("button",{name:"Retry"}));
  await screen.findByText("Focus wafer");
  expect(router.state.location.search).not.toContain("taskPage");
  expect(api.listSamples).not.toHaveBeenCalled();
  expect(api.getProcessingSample).not.toHaveBeenCalled();
});

it("filters tasks already in the grid without a second read and preserves the checked targets",async () => {
  mount("/processing/u?with=t");
  fireEvent.click(await screen.findByRole("button",{name:"Tasks"}));
  const dialog = within(screen.getByRole("dialog",{name:"Workspace tasks"}));
  const list = dialog.getAllByRole("button",{name:/revision/});
  expect(list).toHaveLength(2);
  expect(list[0].textContent).toContain("Blocked");
  const filters = within(dialog.getByRole("group",{name:"Filter open tasks"}));
  fireEvent.click(filters.getByRole("button",{name:/Pending/}));
  expect(dialog.getAllByRole("button",{name:/revision/})).toHaveLength(1);
  fireEvent.click(dialog.getByRole("button",{name:/All open/}));
  fireEvent.change(dialog.getByRole("searchbox"),{target:{value:"t revision"}});
  fireEvent.click(dialog.getByRole("button",{name:/Blocked.*revision/}));
  expect(document.activeElement).toBe(screen.getByRole("group",{name:"T · Etch"}));
  expect(document.querySelectorAll(".sample-column-header input:checked")).toHaveLength(2);
  expect(read).not.toHaveBeenCalled();
  expect(api.getProcessingSample).toHaveBeenCalledTimes(2);
});
