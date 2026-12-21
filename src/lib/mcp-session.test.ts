import { afterEach, describe, expect, it, vi } from "vitest";
import type { SampleDetail } from "../../shared/types";
import type { ApplicationOwner } from "./authentication-client";
import { pairingDetails } from "./mcp-connection";
import { propose, readRecord, Refusal, type Grant } from "./mcp-records";
import { McpSession, type Review } from "./mcp-session";

const revision = "2026-01-01T00:00:00Z";
function detail() {
  return {
    id: "sample", title: "Film", code: "A01", description: "Sample text", status: "active",
    updatedAt: revision, location: null, pinned: true, children: [{ id: "private-child" }],
    events: [
      { sampleId: "sample", kind: "comment", body: "visible", metadata: { action: "sample_record" }, actorEmail: "private", createdAt: revision },
      { sampleId: "sample", kind: "comment", body: "private", metadata: { runId: "r" } },
      { sampleId: "sample", kind: "comment", body: "private", metadata: { deletedAt: "y" } },
      { sampleId: "other", kind: "comment", body: "private", metadata: {} },
    ],
    comments: [
      { contextKind: "sample", body: "saved", status: "ready", attachments: ["private"], createdAt: revision },
      { contextKind: "sample", body: "private", status: "uploading" },
      { contextKind: "run_steps", body: "private", status: "ready" },
    ],
    runs: [{ id: "r", templateName: "Inspect", status: "active", sequenceNo: 1, steps: [
      { id: "s", planStatus: "current", title: "Prepare", updatedAt: revision, notes: "execution", status: "pending",
        executionImageKeys: ["private"], comments: [
          { scope: "individual", body: "individual", status: "ready", createdAt: revision, actorEmail: "private" },
          { scope: "individual", body: "legacy", createdAt: revision, assetKey: "private" },
          { scope: "common", body: "private", status: "ready" },
          { scope: "individual", body: "private", status: "failed" },
          { scope: "individual", body: "private", submissionId: "x" },
        ] },
      { id: "old", planStatus: "superseded", title: "private", updatedAt: revision },
    ] }, { id: "other", templateName: "private", steps: [{ id: "outside", planStatus: "current", updatedAt: revision }] }],
  } as unknown as SampleDetail;
}
const sample: Grant = { sampleId: "sample", label: "Film", permissions: [] };
const run: Grant = { ...sample, label: "Inspect", runId: "r" };
const target = "opaque", stepId = "s";
const note = { target, stepId, revision, body: "test observation" };

describe("MCP target and action permissions", () => {
  it("restricts pairing codes to a fixed loopback route with two independent values", () => {
    const key = "A".repeat(22), proof = "B".repeat(22), code = "SFW1-42420-" + key + proof;
    expect(pairingDetails(code)).toEqual({ url: "ws://127.0.0.1:42420/workflow-mcp", protocol: "sfw1." + key, proof });
    for (const bad of [code.replace("42420", "65536"), code.replace("42420", "80"), code + "/other", "https://" + code,
      code.replace("42420", "other:42420"), code.slice(0, -1), code.replace(key, proof + "?")]) expect(pairingDetails(bad)).toBeNull();
  });

  it("discloses only the selected record, with a separate notes permission", () => {
    const data = detail();
    const profile = readRecord(data, sample, "read_record", { target });
    expect(profile).toEqual({ kind: "sample", title: "Film", code: "A01", revision, description: "Sample text", location: null, status: "active" });
    const process = JSON.stringify(readRecord(data, run, "read_record", { target }));
    expect(process).toContain("Prepare");
    expect(process).not.toMatch(/private|Sample text|A01|execution|individual|legacy/);
    expect(() => readRecord(data, run, "read_notes", { target, stepId })).toThrow(Refusal);
    const saved = JSON.stringify(readRecord(data, { ...sample, permissions: ["notes"] }, "read_notes", { target }));
    expect(saved).toContain("saved");
    expect(saved).toContain("visible");
    expect(saved).not.toMatch(/private|individual/);
    const comments = JSON.stringify(readRecord(data, { ...run, permissions: ["notes"] }, "read_notes", { target, stepId }));
    expect(comments).toContain("individual");
    expect(comments).toContain("legacy");
    expect(comments).not.toMatch(/private|Sample text|visible/);
  });

  it("does not authorize sibling scopes, prior steps, inactive runs, unexpected fields or tool-approved writes", () => {
    const data = detail(), writable: Grant = { ...run, permissions: ["edit", "append", "status"] };
    for (const bad of [{ stepId: "old" }, { stepId: "outside" }, { stepId: "../../x" }, { autoSave: true }, { scope: "common" },
      { assetKey: "x" }, { runId: "other" }, { body: "![remote](url)" }, { revision: "stale" }]) {
      expect(() => propose(data, writable, "append_note", { ...note, ...bad })).toThrow(Refusal);
    }
    const base = { target, stepId, revision };
    expect(() => propose(data, writable, "approve", base)).toThrow();
    expect(() => propose(data, writable, "edit_sample", { target, revision, title: "new" })).toThrow();
    expect(() => propose(data, writable, "edit_step", { ...base, notes: "x" })).toThrow();
    expect(() => propose(data, writable, "edit_step", { ...base, status: "done" })).toThrow();
    expect(() => propose(data, writable, "change_status", { ...base, status: "lost" })).toThrow();
    expect(() => propose(data, { ...sample, permissions: ["append"] }, "append_note", note)).toThrow();
    expect(() => propose(data, { ...writable, sampleId: "other" }, "append_note", note)).toThrow();
    expect(() => propose(data, run, "append_note", note)).toThrow();
    const edit = propose(data, writable, "edit_step", { ...base, toolName: "Test" });
    expect(edit.body).toMatchObject({ toolName: "Test", status: "pending", title: "Prepare", notes: "execution" });
    expect(edit.changes).toEqual([{ field: "Tool", before: "", after: "Test" }]);
    data.runs[0].status = "complete";
    expect(() => propose(data, writable, "append_note", note)).toThrow();
  });
});

function session(autoSave = false) {
  const data = detail();
  let signedIn = true, available = true, pending: Review | null = null;
  const writes: object[] = [];
  const request = vi.fn(async (path: RequestInfo | URL, init?: RequestInit) => {
    if (path === "/api/mcp/session") return Response.json({ available });
    if (init?.body) {
      writes.push(JSON.parse(String(init.body)));
      if (path === "/api/run-step-comments") {
        const step = data.runs[0].steps[0];
        step.comments.push({ ...step.comments[0], body: note.body, operationGroupId: "saved-note" });
        return Response.json({ ok: true, operationGroupId: "saved-note" });
      }
      return Response.json({ ok: true });
    }
    return Response.json(data);
  });
  const owner = { subject: "access:fixture", isCurrent: () => signedIn, fetch: request } as unknown as ApplicationOwner;
  const mcp = new McpSession({ owner, grants: [{ ...run, permissions: ["append", "edit", "status"] }],
    expires: Date.now() + 300_000, autoSave, onReview(value) { pending = value; }, onActivity: vi.fn() });
  return { data, mcp, writes, request, review: () => pending, signOut: () => { signedIn = false; }, disable: () => { available = false; },
    async target() {
      const list = await mcp.call("list_grants", {}) as { grants: { target: string }[] };
      expect(JSON.stringify(list)).not.toMatch(/"sampleId"|"runId"|fixture|A01/);
      return list.grants[0].target;
    } };
}
afterEach(() => vi.useRealTimers());

describe("MCP tab lifecycle", () => {
  it("uses per-session targets and a single local approval for one exact diff", async () => {
    const s = session(), target = await s.target();
    await expect(s.mcp.call("read_record", { target: await session().target() })).rejects.toThrow();
    await s.mcp.call("append_note", { ...note, target });
    const pending = s.review()!;
    await s.mcp.decide("wrong", true);
    expect(s.writes).toHaveLength(0);
    await Promise.all([s.mcp.decide(pending.changeId, true), s.mcp.decide(pending.changeId, true)]);
    expect(s.writes).toEqual([{ body: note.body, scope: "individual", targets: [{ sampleId: "sample", runId: "r", stepId, expectedUpdatedAt: revision }] }]);
    expect(s.review()).toBeNull();
    expect(await s.mcp.call("check_change", { changeId: pending.changeId })).toMatchObject({ status: "saved" });
  });

  it.each(["expired", "revoked", "switched", "disabled", "stale", "different", "inactive"])("does not submit a %s review", async kind => {
    vi.useFakeTimers();
    const s = session(), target = await s.target();
    await s.mcp.call("append_note", { ...note, target });
    const { changeId } = s.review()!;
    if (kind === "expired") vi.setSystemTime(Date.now() + 120_001);
    if (kind === "revoked") s.mcp.close();
    if (kind === "switched") s.signOut();
    if (kind === "disabled") s.disable();
    if (kind === "stale") s.data.runs[0].steps[0].updatedAt = "later";
    if (kind === "different") s.data.runs[0].steps[0].title = "changed";
    if (kind === "inactive") s.data.runs[0].status = "complete";
    await s.mcp.decide(changeId, true);
    expect(s.writes).toHaveLength(0);
    s.mcp.close();
    await expect(s.mcp.call("list_grants", {})).rejects.toThrow();
  });

  it("checks expiry even with suspended tab timers and keeps status under manual review", async () => {
    vi.useFakeTimers();
    const s = session(true), target = await s.target();
    const args = { target, stepId, revision, status: "done" };
    expect(await s.mcp.call("change_status", args)).toMatchObject({ status: "pending" });
    expect(s.writes).toHaveLength(0);
    vi.setSystemTime(Date.now() + 300_001);
    await s.mcp.decide(s.review()!.changeId, true);
    await expect(s.mcp.call("read_record", { target })).rejects.toThrow();
    expect(s.writes).toHaveLength(0);
    s.mcp.close();
  });

  it("does not return a late read after revocation or retry a write with a lost response", async () => {
    const s = session(true), target = await s.target();
    s.request.mockResolvedValueOnce(Response.json({ available: true })).mockResolvedValueOnce(Response.json(s.data))
      .mockRejectedValueOnce(new Error("private failure"));
    await expect(s.mcp.call("append_note", { ...note, target })).rejects.toThrow(/may have reached/);
    await expect(s.mcp.call("append_note", { ...note, target })).rejects.toThrow(/paused/);
    expect(s.request.mock.calls.filter(([, init]) => init?.body)).toHaveLength(1);
    s.request.mockResolvedValueOnce(Response.json({ available: true })).mockImplementationOnce(async () => {
      s.mcp.close();
      return Response.json(s.data);
    });
    await expect(s.mcp.call("read_record", { target })).rejects.toThrow();
  });

  it("does not claim success or repeat a write when the receipt and saved record disagree", async () => {
    const s = session(true), target = await s.target();
    await expect(s.mcp.call("edit_step", { target, stepId, revision, toolName: "Other" })).rejects.toThrow(/paused/);
    await expect(s.mcp.call("append_note", { ...note, target })).rejects.toThrow(/paused/);
    expect(s.writes).toHaveLength(1);
    expect(await s.mcp.call("read_record", { target })).toMatchObject({ kind: "run" });
  });
});
