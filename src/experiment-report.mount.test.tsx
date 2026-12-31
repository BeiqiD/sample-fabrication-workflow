import { act, cleanup, fireEvent, render, screen, within } from "@testing-library/react";
import { createMemoryRouter, RouterProvider } from "react-router-dom";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { processingDetail } from "./processing-test-fixture";
import { NoteDraftGuard } from "./components/NoteDraftGuard";
import { ReportButton } from "./components/ExperimentReport";
import * as auth from "./lib/authentication-client";

const button = (name: string) => screen.getByRole("button", {name});
const click = (name: string) => fireEvent.click(button(name));
const editor = () => screen.getByRole("textbox",{name:"Report text"}) as HTMLTextAreaElement;

function mount() {
  const a = processingDetail("wafer"), b = processingDetail("other");
  const past = processingDetail("old-run").runs[0];
  past.status = "complete";
  past.templateName = "Prior plan";
  past.steps[0].notes = "From history";
  a.runs.push(past);
  b.runs[0].steps[0].notes = "From B";
  const columns = [a,b].map(sample => ({ sample,run:sample.runs[0] }));
  const router = createMemoryRouter([
    {path:"/work",element:<NoteDraftGuard processing><ReportButton columns={columns} /></NoteDraftGuard>},
    {path:"/away",element:<div>Left workspace</div>},
  ], {initialEntries:["/away","/work"],initialIndex:1});
  render(<RouterProvider router={router} />);
  button("Report").focus();
  click("Report");
  return {router,a,b};
}
async function prepare() {
  click("Prepare report");
  return await screen.findByRole("textbox",{name:"Report text"}) as HTMLTextAreaElement;
}

beforeEach(() => {
  vi.stubGlobal("fetch",vi.fn().mockRejectedValue(new Error("Unexpected network request")));
});
afterEach(() => {
  try { expect(fetch).not.toHaveBeenCalled(); }
  finally { cleanup(); vi.restoreAllMocks(); vi.unstubAllGlobals(); }
});

it("uses explicit run scope and keeps the source immutable, including during preview and restart", async () => {
  const {a,b} = mount();
  const original = JSON.stringify({a,b});
  click("Clear runs");
  expect((button("Prepare report") as HTMLButtonElement).disabled).toBe(true);
  fireEvent.click(screen.getByRole("checkbox",{name:/Prior plan/}));
  const field = await prepare();
  expect(field.value).toContain("From history");
  expect(field.value).not.toMatch(/Original note|From B/);
  fireEvent.change(field,{target:{value:"# New title\nEdited <input>"}});
  click("Preview report");
  const preview = screen.getByTitle("Report preview");
  expect(preview.getAttribute("sandbox")).toBe("");
  expect(preview.getAttribute("srcdoc")).toContain("Edited &lt;input&gt;");
  click("Edit report");
  click("Change selection");
  expect(screen.getByRole("alertdialog",{name:"Discard report edits?"})).toBeTruthy();
  click("Cancel");
  expect(editor().value).toContain("Edited");
  click("Change selection");
  click("Discard edits");
  expect((await prepare()).value).not.toContain("Edited");
  expect(JSON.stringify({a,b})).toBe(original);
  expect(JSON.stringify(localStorage) + JSON.stringify(sessionStorage)).not.toContain("Edited");
  click("Close");
  expect(document.activeElement).toBe(button("Report"));
});

it("warns about report edits on Escape, unload and browser Back, and respects Keep editing", async () => {
  const {router} = mount();
  const field = await prepare();
  fireEvent.change(field,{target:{value:"Untitled report"}});
  const unload = new Event("beforeunload",{cancelable:true});
  window.dispatchEvent(unload);
  expect(unload.defaultPrevented).toBe(true);
  fireEvent.keyDown(window,{key:"Escape"});
  click("Cancel");
  expect(editor().value).toBe("Untitled report");
  await act(() => router.navigate(-1));
  const prompt = within(screen.getByRole("alertdialog",{name:"Leave with unsaved report edits?"}));
  expect(prompt.queryByText("Keep drafts and leave")).toBeNull();
  fireEvent.click(prompt.getByRole("button",{name:"Keep editing"}));
  expect(editor().value).toEqual("Untitled report");
  await act(() => router.navigate(-1));
  click("Discard and leave");
  await screen.findByText("Left workspace");
});

it("allows stopping an image read and then preparing a text-only report",async () => {
  const read = vi.fn((_url: RequestInfo | URL, init?: RequestInit) => new Promise<Response>((_,reject) => {
    init?.signal?.addEventListener("abort",() => reject(new Error("Cancelled")));
  }));
  vi.spyOn(auth,"captureApplicationOwner").mockReturnValue({...auth.captureApplicationOwner(),fetch:read});
  const {a} = mount();
  a.runs[0].steps[0].executionImageKeys = ["one.png"];
  const toggle = screen.getByRole("checkbox",{name:"Include diagrams and photos"});
  fireEvent.click(toggle);
  click("Prepare report");
  fireEvent.click(await screen.findByRole("button",{name:"Cancel preparation"}));
  await screen.findByRole("button",{name:"Prepare report"});
  await act(async () => {});
  expect(read).toHaveBeenCalledTimes(1);
  fireEvent.click(toggle);
  expect((await prepare()).value).toContain("Experiment report");
  expect(read).toHaveBeenCalledTimes(1);
});
