import { webcrypto } from "node:crypto";
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, expect, it, vi } from "vitest";
import { CommentComposer } from "./components/CommentComposer";
import { api } from "./lib/api";

afterEach(() => {
  cleanup();
  sessionStorage.clear();
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

it.each(["ctrlKey", "metaKey"])("adds only the individual draft on %s + Enter, outside IME composition", async key => {
  vi.stubGlobal("crypto", webcrypto);
  vi.spyOn(api, "getManagedStorageStatus").mockResolvedValue({
    provider: null, available: false, authentication: "not_configured", message: "No file storage",
  });
  const create = vi.spyOn(api, "createCommentSubmission").mockResolvedValue({ id: "created", deduplicated: false });
  vi.spyOn(api, "finalizeCommentSubmission").mockResolvedValue({ ok: true, status: "ready" });
  const refresh = vi.fn().mockResolvedValue(undefined);
  const targets = [{ sampleId: "sample-a", runId: "run-a", stepId: "step-a", expectedUpdatedAt: "2026-12-16T00:00:00Z" }];
  const props = { label: "Step note", onSubmitted: refresh };
  const view = render(<CommentComposer {...props} context={{ kind: "run_steps", scope: "common", targets }} />);
  const enter = { key: "Enter", [key]: true };
  fireEvent.change(screen.getByRole("textbox"), { target: { value: "Batch" } });
  fireEvent.keyDown(screen.getByRole("textbox"), enter);
  const context = { kind: "run_steps" as const, scope: "individual" as const, targets };
  view.rerender(<CommentComposer {...props} context={context} />);
  const note = screen.getByRole("textbox");
  fireEvent.change(note, { target: { value: "薄膜" } });
  for (const event of [{ key: "Enter" }, { ...enter, repeat: true }, { ...enter, shiftKey: true },
    { ...enter, isComposing: true }, { ...enter, keyCode: 229 }]) fireEvent.keyDown(note, event);
  expect(create).not.toHaveBeenCalled();
  fireEvent.keyDown(note, enter);
  await waitFor(() => expect(refresh).toHaveBeenCalledOnce());
  expect(create).toHaveBeenCalledOnce();
  expect(create.mock.calls[0][0]).toMatchObject({ context, body: "薄膜" });
});

it("submits and finalizes a math note when the browser lacks randomUUID", async () => {
  const getRandomValues = crypto.getRandomValues.bind(crypto);
  vi.stubGlobal("crypto", { getRandomValues, subtle: webcrypto.subtle });
  vi.spyOn(api, "getManagedStorageStatus").mockResolvedValue({
    provider: null, available: false, authentication: "not_configured", message: "No file storage",
  });
  const create = vi.spyOn(api, "createCommentSubmission").mockResolvedValue({ id: "created", deduplicated: false });
  const finalize = vi.spyOn(api, "finalizeCommentSubmission").mockResolvedValue({ ok: true, status: "ready" });
  const refresh = vi.fn().mockResolvedValue(undefined);
  const context = { kind: "sample" as const, sampleId: "sample-a", expectedUpdatedAt: "2026-09-11T00:00:00Z" };
  render(<CommentComposer label="Math note" context={context} onSubmitted={refresh} submitLabel="Add note" />);
  const body = String.raw`Measured $\frac{1}{1+x}$`;
  fireEvent.change(screen.getByRole("textbox", { name: "Math note" }), { target: { value: body } });
  fireEvent.click(screen.getByRole("button", { name: "Add note" }));
  await waitFor(() => expect(refresh).toHaveBeenCalledOnce());
  expect(create).toHaveBeenCalledWith({
    id: expect.stringMatching(/^[a-f0-9]{8}-[a-f0-9]{4}-4[a-f0-9]{3}-[89ab][a-f0-9]{3}-[a-f0-9]{12}$/),
    protocol: "comment-submission/1", body, context, items: [],
  });
  expect(finalize).toHaveBeenCalledWith(create.mock.calls[0][0].id);
  expect((screen.getByRole("textbox", { name: "Math note" }) as HTMLTextAreaElement).value).toBe("");
});
