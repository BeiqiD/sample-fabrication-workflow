import { StrictMode } from "react";
import { webcrypto } from "node:crypto";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { act, cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { createMemoryRouter, Link, RouterProvider } from "react-router-dom";
import { CommentComposer } from "./components/CommentComposer";
import { NoteDraftGuard } from "./components/NoteDraftGuard";
import { DraftOptions } from "./components/NoteRecovery";
import { api } from "./lib/api";
import * as auth from "./lib/authentication-client";
import { keepOnDevice, noteSlot, pruneNotes, setKeepOnDevice } from "./lib/note-memory";

let identity = "a";
function account(id: string): auth.ApplicationOwner {
  return { subject: "access:" + id, cacheKey: id, isCurrent: () => identity === id,
    assertCurrent() { if (!this.isCurrent()) throw new Error("Changed owner"); },
    observeResponse() {}, fetch: vi.fn() };
}
const save = vi.fn(async () => {});
const button = (name: string) => screen.getByRole("button", { name });
const editor = () => screen.getByRole("textbox", { name: "Observation" }) as HTMLTextAreaElement;
const text = (value: string) => fireEvent.change(editor(), { target: { value } });
function mount(id = "1", targets?: string[]) {
  const router = createMemoryRouter([
    { path: "/note", element: <NoteDraftGuard><Link to="/away">Leave</Link><DraftOptions />
      <CommentComposer label="Observation" onSubmitted={save} draftSource={targets ? "common-test" : undefined}
        context={targets ? { kind: "run_steps", scope: "common", targets: targets.map(sampleId =>
          ({ sampleId, runId: "r-" + sampleId, stepId: id, expectedUpdatedAt: "rev" })) }
        : { kind: "sample", sampleId: id, expectedUpdatedAt: "rev" }} />
    </NoteDraftGuard> },
    { path: "/away", element: <p>Other view</p> },
  ], { initialEntries: ["/note"] });
  render(<StrictMode><RouterProvider router={router} /></StrictMode>);
  return router;
}
const leave = () => fireEvent.click(screen.getByRole("link", { name: "Leave" }));
beforeEach(() => {
  identity = "a";
  vi.stubGlobal("crypto", webcrypto);
  vi.spyOn(auth, "captureApplicationOwner").mockImplementation(() => account(identity));
  vi.spyOn(api, "getManagedStorageStatus").mockResolvedValue({provider:"switchdrive", available:true, authentication:"service_binding", message:"Ready"});
  vi.stubGlobal("fetch", vi.fn().mockRejectedValue(new Error("Unexpected server request")));
  save.mockClear();
});
afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
  sessionStorage.clear();
  localStorage.clear();
});

it("restores unsent Unicode text after remount without publishing or exposing text in history", async () => {
  const router = mount();
  text("  薄膜   45 nm\nΔt 2 s ");
  expect(localStorage.length).toBe(0);
  expect(JSON.stringify(router.state.location)).not.toContain("薄膜");
  leave();
  fireEvent.click(await screen.findByRole("button", { name: "Keep drafts and leave" }));
  await screen.findByText("Other view");
  await act(() => router.navigate(-1));
  expect(editor().value).toBe("");
  fireEvent.click(button("Restore draft"));
  expect(editor().value).toBe("  薄膜   45 nm\nΔt 2 s ");
  expect(document.activeElement).toBe(editor());
  leave();
  fireEvent.click(button("Discard and leave"));
  await screen.findByText("Other view");
  expect(sessionStorage.length).toBe(0);
  expect(save).not.toHaveBeenCalled();
  expect(fetch).not.toHaveBeenCalled();
});

it("persists only by choice, separates owners and targets, and can move a copy back to the tab", () => {
  mount();
  text("not submitted");
  fireEvent.click(screen.getByText(/Draft recovery/));
  fireEvent.click(screen.getByRole("checkbox", { name: /Keep text after/ }));
  cleanup();
  expect(sessionStorage.length).toBe(0);
  expect(keepOnDevice(account("a"))).toBe(true);
  identity = "b";
  mount();
  expect(screen.queryByText("Restore draft")).toBeNull();
  cleanup();
  identity = "a";
  mount("2");
  expect(screen.queryByText("Restore draft")).toBeNull();
  cleanup();
  mount();
  fireEvent.click(button("Restore draft"));
  expect(editor().value).toBe("not submitted");
  fireEvent.click(screen.getByText(/Draft recovery/));
  fireEvent.click(screen.getByRole("checkbox", { name: /Keep text after/ }));
  expect(localStorage.length).toBe(0);
  expect(sessionStorage.length).toBe(1);
  text("");
  expect(sessionStorage.length).toBe(0);
});

it("requires matching checked samples, allows a review and will not overwrite typed text", () => {
  mount("s", ["a","b"]); text("shared"); cleanup();
  mount("s", ["a"]);
  expect((button("Restore draft") as HTMLButtonElement).disabled).toBe(true);
  cleanup();
  mount("s", ["b","a"]);
  text("different text");
  expect((button("Restore draft") as HTMLButtonElement).disabled).toBe(true);
  text("");
  fireEvent.click(button("Restore draft"));
  expect(editor().value).toBe("shared");
});

it("does not persist unsent links, labels or original file bytes and warns on partial recovery", () => {
  mount(); text("the text");
  fireEvent.click(within(editor().form!).getByRole("button", { name: "Add attachment" }));
  fireEvent.click(screen.getByRole("menuitem", { name: "Add attachment link" }));
  fireEvent.change(screen.getByLabelText("URL"), {target:{value:"https://example.invalid/private-value"}});
  fireEvent.click(button("Add link"));
  expect(JSON.stringify(sessionStorage)).not.toContain("private-value");
  leave();
  expect(screen.queryByText("Keep drafts and leave")).toBeNull();
  cleanup();
  mount(); fireEvent.click(button("Restore draft"));
  expect(editor().value).toBe("the text");
  expect(screen.getByText(/Restored text only/)).toBeTruthy();
  expect(screen.queryByText(/private-value/)).toBeNull();
});

it("keeps submitted requests separate and cannot resurrect a completed text draft", async () => {
  vi.spyOn(api, "createCommentSubmission").mockImplementation(async value => ({id:value.id, deduplicated:false}));
  vi.spyOn(api, "finalizeCommentSubmission").mockResolvedValue({ok:true, status:"ready"});
  mount(); text("Accepted text");
  fireEvent.click(button("Add"));
  await waitFor(() => expect(save).toHaveBeenCalled());
  await waitFor(() => expect(editor().value).toBe(""));
  cleanup(); mount();
  expect(screen.queryByText("Restore draft")).toBeNull();
  expect(api.createCommentSubmission).toHaveBeenCalledOnce();
});

it("never replaces a newer copy or erases other namespaces when a second tab resolves a draft", () => {
  const user = account(identity);
  setKeepOnDevice(user, true);
  const first = noteSlot(user, "sample:a"), second = noteSlot(user, "sample:a");
  const current = first.save("initial", "a", false, null);
  const later = second.save("later", "a", false, current);
  expect(first.remove(current)).toBe(false);
  expect(() => first.save("stale", "a", false, current)).toThrow();
  expect(first.read()).toEqual(later);
  identity = "b";
  expect(() => first.read()).toThrow();
  expect(() => first.remove(later)).toThrow();
  expect(noteSlot(account("b"), "sample:a").read()).toBeNull();
});

it("prunes expired or invalid records without touching transfers or another account", () => {
  const user = account("a");
  const clock = vi.spyOn(Date,"now").mockReturnValue(1_800_000_000_000);
  const slot = noteSlot(user,"sample:s");
  slot.save("old","s",false,null);
  sessionStorage.setItem("comment-acceptance-v1:s", "keep");
  sessionStorage.setItem(sessionStorage.key(0)! + "-malformed", "{");
  clock.mockReturnValue(1_800_000_000_000 + 8 * 86400000);
  pruneNotes(user);
  expect(sessionStorage.length).toBe(1);
  expect(slot.read()).toBeNull();
  expect(sessionStorage.getItem("comment-acceptance-v1:s")).toBe("keep");
});

it("warns about unavailable storage, retains the editor and does not offer a false safe exit", () => {
  mount();
  vi.spyOn(Storage.prototype, "setItem").mockImplementation(() => { throw new Error("quota"); });
  text("Copy out");
  expect(screen.getByRole("alert").textContent).toContain("could not be backed up");
  leave();
  expect(screen.queryByText("Keep drafts and leave")).toBeNull();
  fireEvent.click(button("Keep editing"));
  expect(editor().value).toBe("Copy out");
});

it("rechecks the saved version when the user accepts an already-open leave prompt", async () => {
  const user = account(identity);
  setKeepOnDevice(user, true);
  mount();
  text("original tab");
  const slot = noteSlot(user, "sample:1");
  leave();
  const keep = await screen.findByRole("button", {name:"Keep drafts and leave"});
  const newer = slot.save("another tab", "sample:1", false, slot.read());
  fireEvent.click(keep);
  expect(screen.getByText(/A saved draft changed/)).toBeTruthy();
  expect(screen.queryByText("Other view")).toBeNull();
  fireEvent.click(button("Keep editing"));
  expect(editor().value).toBe("original tab");
  text("");
  expect(slot.read()?.id).toBe(newer.id);
  fireEvent.click(button("Restore draft"));
  expect(editor().value).toBe("another tab");
});

it("stops advertising a safe exit when a device draft changes in another tab", () => {
  const user = account(identity);
  setKeepOnDevice(user,true);
  mount();
  text("this version");
  const slot = noteSlot(user,"sample:1");
  slot.save("second version", "sample:1", false, slot.read());
  act(() => { window.dispatchEvent(new StorageEvent("storage",{key:slot.key})); });
  expect(screen.getByRole("alert").textContent).toContain("could not be backed up");
  expect(screen.queryByText(/Draft text saved/)).toBeNull();
  leave();
  expect(screen.queryByText("Keep drafts and leave")).toBeNull();
  fireEvent.click(button("Keep editing"));
  expect(editor().value).toBe("this version");
  expect(slot.read()?.body).toBe("second version");
});
