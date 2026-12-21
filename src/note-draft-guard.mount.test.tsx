import { webcrypto } from "node:crypto";
import { StrictMode } from "react";
import { act, cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { createMemoryRouter, Link, RouterProvider } from "react-router-dom";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { CommentComposer } from "./components/CommentComposer";
import { NoteDraftGuard } from "./components/NoteDraftGuard";
import { api } from "./lib/api";

const at = "2026-12-21T10:00:00Z";
const refresh = vi.fn(async () => {});
const network = vi.fn<typeof fetch>();
function mount(processing = false) {
  const editors = <NoteDraftGuard processing={processing}>
    <Link to="/samples">Directory</Link>
    {processing ? ["a", "b"].map(id => <CommentComposer key={id} label={"Note " + id} onSubmitted={refresh}
      context={{ kind: "run_steps", scope: "individual",
        targets: [{ sampleId: id, runId: "run-" + id, stepId: "step-" + id, expectedUpdatedAt: at }] }} />)
      : <CommentComposer label="Note a" onSubmitted={refresh} context={{ kind: "sample", sampleId: "a", expectedUpdatedAt: at }} />}
  </NoteDraftGuard>;
  const router = createMemoryRouter([
    { path: processing ? "/processing/:id" : "/samples/:id", element: editors },
    { path: "/samples", element: <p>Sample directory</p> },
  ], { initialEntries: ["/samples", processing ? "/processing/a?run=one&with=b" : "/samples/a"] });
  render(<StrictMode><RouterProvider router={router} /></StrictMode>);
  return router;
}

const field = (id = "a") => screen.getByRole("textbox", { name: "Note " + id }) as HTMLTextAreaElement;
const type = (element: HTMLElement, value: string) => fireEvent.change(element, { target: { value } });
const unloadBlocked = () => !window.dispatchEvent(new Event("beforeunload", { cancelable: true }));
const leave = () => fireEvent.click(screen.getByRole("link", { name: "Directory" }));
const button = (name: string) => screen.getByRole("button", { name });

beforeEach(() => {
  sessionStorage.clear();
  vi.stubGlobal("crypto", webcrypto);
  vi.stubGlobal("fetch", network.mockReset().mockRejectedValue(new Error("Unexpected request")));
  vi.spyOn(api, "getManagedStorageStatus").mockResolvedValue({
    provider: "switchdrive", available: true, authentication: "service_binding", message: "Ready",
  });
  refresh.mockClear();
});
afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
  sessionStorage.clear();
  expect(unloadBlocked()).toBe(false);
  expect(network).not.toHaveBeenCalled();
});

describe("Leaving an unsent sample or processing note", () => {
  it("defaults to keeping a private draft, restores focus on Escape and requires an explicit discard", async () => {
    const router = mount();
    const note = field();
    expect(unloadBlocked()).toBe(false);
    type(note, "  ");
    expect(unloadBlocked()).toBe(false);
    type(note, "未提交的观察");
    expect(unloadBlocked()).toBe(true);
    leave();
    const dialog = await screen.findByRole("alertdialog", { name: "Leave with unsaved notes?" });
    expect(document.activeElement).toBe(button("Keep editing"));
    expect(dialog.textContent).not.toContain(note.value);
    expect(JSON.stringify([localStorage, sessionStorage, router.state.location])).not.toContain(note.value);
    fireEvent.keyDown(document, { key: "Escape", isComposing: true });
    expect(dialog.isConnected).toBe(true);
    fireEvent.keyDown(document, { key: "Escape" });
    await waitFor(() => expect(document.activeElement).toBe(note));
    expect(note.value).toBe("未提交的观察");
    expect(router.state.location.pathname).toBe("/samples/a");
    leave();
    fireEvent.click(await screen.findByRole("button", { name: "Discard and leave" }));
    await screen.findByText("Sample directory");
    expect(unloadBlocked()).toBe(false);
    expect(refresh).not.toHaveBeenCalled();
    await act(() => router.navigate(-1));
    expect(field().value).toBe("");
  });

  it("keeps both cells through blocked Back, column and run changes but allows source focus", async () => {
    const router = mount(true);
    const a = field(), b = field("b");
    type(a, "A"); type(b, "B");
    await act(() => router.navigate("?with=b&run=one&focus=note#source", { replace: true }));
    expect(router.state.location.hash).toBe("#source");
    expect(screen.queryByRole("alertdialog")).toBeNull();
    for (const url of ["?with=c&run=one", "?run=two&with=b", "/processing/c", null]) {
      await act(() => url === null ? router.navigate(-1) : router.navigate(url));
      fireEvent.click(await screen.findByRole("button", { name: "Keep editing" }));
      await waitFor(() => expect(document.activeElement).toBe(b));
      expect([field().value, field("b").value]).toEqual(["A", "B"]);
      expect(router.state.location.pathname).toBe("/processing/a");
    }
    type(b, "");
    expect(unloadBlocked()).toBe(true);
    type(a, "");
    expect(unloadBlocked()).toBe(false);
    await act(() => router.navigate(-1));
    await screen.findByText("Sample directory");
  });

  it("tracks a partially entered link and prepared links without warning for an empty link form", async () => {
    mount();
    fireEvent.click(button("Add attachment"));
    fireEvent.click(screen.getByRole("menuitem", { name: "Add attachment link" }));
    expect(unloadBlocked()).toBe(false);
    const link = screen.getByLabelText("URL");
    type(link, "https://example.invalid/note");
    leave();
    fireEvent.click(await screen.findByRole("button", { name: "Keep editing" }));
    await waitFor(() => expect(document.activeElement).toBe(link));
    fireEvent.click(button("Add link"));
    expect(unloadBlocked()).toBe(true);
    fireEvent.click(screen.getByRole("button", { name: /Remove draft link/ }));
    expect(unloadBlocked()).toBe(false);
  });

  it("protects a file-only note until the file is removed", async () => {
    mount();
    const input = screen.getByLabelText("Add comment attachments") as HTMLInputElement;
    await waitFor(() => expect(input.disabled).toBe(false));
    fireEvent.change(input, { target: { files: [new File(["test"], "result.txt")] } });
    leave();
    fireEvent.click(await screen.findByRole("button", { name: "Keep editing" }));
    expect(unloadBlocked()).toBe(true);
    fireEvent.click(button("Remove draft attachment: result.txt"));
    expect(unloadBlocked()).toBe(false);
  });

  it("releases the submitted cell only, leaving the other draft protected", async () => {
    const save = vi.spyOn(api, "createCommentSubmission").mockImplementation(async input => ({ id: input.id, deduplicated: false }));
    vi.spyOn(api, "finalizeCommentSubmission").mockResolvedValue({ ok: true, status: "ready" });
    mount(true);
    const a = field(), b = field("b");
    type(a, "Save this"); type(b, "Keep that");
    fireEvent.click(within(a.form!).getByRole("button", { name: "Add" }));
    await waitFor(() => expect(refresh).toHaveBeenCalledOnce());
    expect(a.value).toBe("");
    leave();
    fireEvent.click(await screen.findByRole("button", { name: "Keep editing" }));
    await waitFor(() => expect(document.activeElement).toBe(b));
    expect(b.value).toBe("Keep that");
    type(b, "");
    leave();
    await screen.findByText("Sample directory");
    expect(save).toHaveBeenCalledOnce();
  });
});
