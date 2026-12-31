import { cleanup, fireEvent, render, screen, within } from "@testing-library/react";
import { createMemoryRouter, RouterProvider } from "react-router-dom";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { processingDetail } from "./processing-test-fixture";
import { api } from "./lib/api";
import { ProcessingWorkspacePage } from "./pages/ProcessingWorkspacePage";

const a = () => processingDetail("a");
function b() {
  const sample = processingDetail("b", 1, "blocked");
  const run = sample.runs[0];
  const step = run.steps[0];
  step.toolName = "Plasma B";
  step.plannedToolName = "Plasma A";
  step.parametersText = "20 s";
  step.deviationNote = "Used backup";
  run.steps.push({ ...step, position:1, id:"orphan", logicalStepKey:"only-b", title:"Repeat", plannedTitle:"Repeat", status:"in_progress" });
  return sample;
}
const open = (name: string) => fireEvent.click(screen.getByRole("button", {name}));

function mount(url = "/processing/a?with=b") {
  const router = createMemoryRouter([{ path: "/processing/:sampleId", element: <ProcessingWorkspacePage /> }], { initialEntries:[url] });
  render(<RouterProvider router={router} />);
  return router;
}

beforeEach(() => {
  vi.stubGlobal("fetch", vi.fn().mockRejectedValue(new Error("Unexpected network request")));
  vi.stubGlobal("matchMedia", vi.fn(() => ({ matches: false, addEventListener: vi.fn(), removeEventListener: vi.fn() })));
  vi.stubGlobal("ResizeObserver", class { observe() {} unobserve() {} disconnect() {} });
  vi.spyOn(api, "getManagedStorageStatus").mockResolvedValue({ provider:null, available:false, authentication:"not_configured", message:"Unavailable" });
  vi.spyOn(api, "getProcessingSample").mockImplementation(async id => id === "a" ? a() : id === "b" ? b() : processingDetail(id));
});
afterEach(() => {
  try { expect(fetch).not.toHaveBeenCalled(); }
  finally { cleanup(); vi.restoreAllMocks(); vi.unstubAllGlobals(); sessionStorage.clear(); localStorage.clear(); }
});

it("compares all displayed samples independently of common selection and jumps to the exact cell with a draft intact", async () => {
  mount();
  const button = await screen.findByRole("button", {name:"Compare"});
  const draft = screen.getAllByRole("textbox", { name:"Individual comment" })[0] as HTMLTextAreaElement;
  fireEvent.change(draft, {target:{value:"unsaved observation"}});
  fireEvent.click(screen.getByRole("checkbox", {name:/Clear all/}));
  button.focus();
  fireEvent.click(button);
  const dialog = within(screen.getByRole("dialog", { name:"Compare samples" }));
  expect(dialog.getByText("Blocked")).toBeTruthy();
  expect(dialog.getAllByText("Plan · Plasma A").length).toBeGreaterThan(0);
  expect(dialog.queryByText("unsaved observation")).toBeNull();
  const field = dialog.getByRole("searchbox");
  fireEvent.change(field, { target:{value:"absent"} });
  expect(dialog.getByText(/No matching steps/)).toBeTruthy();
  fireEvent.change(field, { target:{value:"plasma b"} });
  fireEvent.click(dialog.getByRole("checkbox",{name:/Differences only/}));
  fireEvent.click(dialog.getByRole("button",{ name:"Open step · Etch for B" }));
  expect(screen.queryByRole("dialog")).toBeNull();
  expect(document.activeElement).toBe(screen.getByRole("group", {name:"B · Etch"}));
  expect(draft.value).toBe("unsaved observation");
  expect(screen.getByRole("checkbox", {name:/Select all/})).toBeTruthy();
  expect(api.getProcessingSample).toHaveBeenCalledTimes(2);
});

it("uses a separate sample route for an extra step in a different revision", async () => {
  const router = mount();
  fireEvent.click(await screen.findByRole("button", {name:"Compare"}));
  open("Open step · Repeat for B");
  const cell = await screen.findByRole("group", {name:"B · Repeat"});
  expect(router.state.location.pathname + router.state.location.search).toBe("/processing/b?run=run-b&step=orphan");
  expect(document.activeElement).toBe(cell);
  expect(document.querySelectorAll(".sample-column-header input:checked")).toHaveLength(0);
});

it("compares the plan for a single run, restores focus and handles a retired deep link", async () => {
  mount("/processing/a?run=run-a&step=unavailable");
  await screen.findByText(/no longer in the selected plan/);
  const trigger = screen.getByRole("button", { name:"Compare" });
  trigger.focus();
  fireEvent.click(trigger);
  const dialog = within(screen.getByRole("dialog", {name:"Plan and execution"}));
  expect(dialog.getByRole("columnheader", {name:"Plan"})).toBeTruthy();
  fireEvent.click(dialog.getByRole("checkbox", {name:/Plan changes only/}));
  expect(dialog.getByText(/No differences/)).toBeTruthy();
  fireEvent.keyDown(window, {key:"Escape"});
  expect(screen.queryByRole("dialog")).toBeNull();
  expect(document.activeElement).toBe(trigger);
});

it("compares an independent subset and switches to the remaining sample's own plan", async () => {
  mount("/processing/a?with=b,c");
  fireEvent.click(await screen.findByRole("button", {name:"Compare"}));
  const dialog = within(screen.getByRole("dialog", { name:"Compare samples" }));
  fireEvent.click(dialog.getByText("Choose samples · 3 of 3"));
  fireEvent.click(dialog.getByRole("button", {name:"Primary only"}));
  expect(dialog.getAllByText("Plan")).toHaveLength(1);
  expect(dialog.queryByText("Blocked")).toBeNull();
  fireEvent.click(dialog.getByRole("checkbox",{name:/B · b revision/}));
  expect(dialog.getByText("Choose samples · 2 of 3")).toBeTruthy();
  expect(dialog.getByText("Blocked")).toBeTruthy();
  fireEvent.click(dialog.getByRole("checkbox",{name:/A · a revision/}));
  expect(dialog.getAllByText("Plasma A").length).toBeGreaterThan(0);
  fireEvent.click(dialog.getByRole("button",{name:"Close"}));
  expect(document.querySelectorAll(".sample-column-header input:checked")).toHaveLength(3);
});
