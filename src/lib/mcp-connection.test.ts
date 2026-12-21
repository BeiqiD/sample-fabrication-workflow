import { afterEach, beforeEach, expect, it, vi } from "vitest";
import type { ApplicationOwner } from "./authentication-client";
import { connectBrowser } from "./mcp-connection";

const proof = "B".repeat(22);
const code = "SFW1-38422-" + "A".repeat(22) + proof;
let socket: FixtureSocket;

class FixtureSocket {
  static OPEN = 1;
  readyState = 1;
  send = vi.fn();
  close = vi.fn();
  onmessage?: (event: { data: string }) => Promise<void>;
  constructor(readonly url: string, readonly protocol: string) { socket = this; }
  deliver(value: object) { return this.onmessage!({ data: JSON.stringify(value) }); }
}
function setup() {
  const ready = vi.fn(), ended = vi.fn(), request = vi.fn(async () => Response.json({ available: true }));
  const owner = { subject: "access:fixture", isCurrent: () => true, fetch: request } as unknown as ApplicationOwner;
  const session = connectBrowser(code, { owner, autoSave: false, expires: Date.now() + 60_000, onActivity: vi.fn(), onReview: vi.fn(),
    grants: [{ permissions: [], sampleId: "hidden-parent", runId: "hidden-run", label: "Selected run" }] }, ready, ended);
  return { ready, ended, request, session };
}
const list = () => ({ name: "list_grants", id: crypto.randomUUID(), args: {} });

beforeEach(() => {
  const tab = new EventTarget();
  Object.assign(tab, { top: tab, isSecureContext: true });
  vi.stubGlobal("window", tab);
  vi.stubGlobal("WebSocket", FixtureSocket);
});
afterEach(() => { vi.useRealTimers(); vi.unstubAllGlobals(); });

it.each([{ proof: "wrong" }, { proof, name: "list_grants" }, list()])("requires server proof before authorization", async value => {
  const ctx = setup();
  expect(socket.url).toBe("ws://127.0.0.1:38422/workflow-mcp");
  expect(socket.protocol).not.toContain(proof);
  await socket.deliver(value);
  expect(ctx.ready).not.toHaveBeenCalled();
  expect(ctx.request).not.toHaveBeenCalled();
  expect(socket.send).not.toHaveBeenCalled();
  expect(socket.close).toHaveBeenCalledOnce();
});

it("ends the connection on pagehide and never forwards browser identities or hidden parents", async () => {
  const ctx = setup();
  await socket.deliver({ proof });
  expect(ctx.ready).toHaveBeenCalledOnce();
  await socket.deliver(list());
  const sent = socket.send.mock.calls[0][0];
  expect(sent).toContain("Selected run");
  expect(sent).not.toMatch(/hidden|fixture|subject/i);
  window.dispatchEvent(new Event("pagehide"));
  await socket.deliver(list());
  expect(socket.send).toHaveBeenCalledOnce();
  expect(socket.close).toHaveBeenCalledOnce();
  expect(ctx.ended).toHaveBeenCalledOnce();
});

it("closes on the session deadline and rejects late reads", async () => {
  vi.useFakeTimers();
  const ctx = setup();
  await socket.deliver({ proof });
  await vi.advanceTimersByTimeAsync(60_000);
  expect(socket.close).toHaveBeenCalledOnce();
  expect(ctx.ended).toHaveBeenCalledWith(expect.stringMatching(/expired/i));
  await socket.deliver(list());
  expect(socket.send).not.toHaveBeenCalled();
});

it("will not accept an arbitrary URL or write arguments from an untrusted local peer", async () => {
  const ctx = setup();
  await socket.deliver({ proof });
  await socket.deliver({ ...list(), args: { path: "/api/exports/all" } });
  await socket.deliver({ ...list(), name: "append_note", args: { approve: true, target: "x", revision: "y", body: "z" } });
  expect(ctx.request).not.toHaveBeenCalled();
  expect(socket.send.mock.calls.map(([raw]) => JSON.parse(raw).ok)).toEqual([false, false]);
  ctx.session.close();
});
