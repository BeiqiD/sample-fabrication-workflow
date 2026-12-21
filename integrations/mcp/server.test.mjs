import { test } from "node:test";
import assert from "node:assert/strict";
import { once } from "node:events";
import { fileURLToPath } from "node:url";
import { Client } from "@modelcontextprotocol/sdk/client/index.js";
import { StdioClientTransport } from "@modelcontextprotocol/sdk/client/stdio.js";
import { WebSocket } from "ws";

const origin = "https://workflow.example.test";
const script = fileURLToPath(new URL("./server.mjs", import.meta.url));
async function launch(t) {
  const client = new Client({ name: "fixture", version: "1.0" });
  await client.connect(new StdioClientTransport({ command: process.execPath, args: [script, origin] }));
  t.after(() => client.close());
  const call = (name, args = {}) => client.callTool({ name, arguments: args });
  const { tools } = await client.listTools();
  assert.deepEqual(tools.filter(tool => !tool.annotations.readOnlyHint).map(tool => tool.name),
    ["append_note", "edit_sample", "edit_step", "change_status"]);
  const invite = async () => {
    const reply = await call("pair_browser");
    assert.equal(reply.isError, false);
    const value = JSON.parse(reply.content[0].text);
    assert.equal(value.page, origin + "/settings/mcp");
    const [, port, key, proof] = value.code.match(/^SFW1-(\d+)-([a-zA-Z0-9_-]{22})([a-zA-Z0-9_-]{22})$/);
    return { url: "ws://127.0.0.1:" + port + "/workflow-mcp", protocol: "sfw1." + key, proof };
  };
  return { call, invite };
}

test("official stdio client, single-origin pairing, input checks, RPC and disconnect", { timeout: 15_000 }, async t => {
  const { call, invite } = await launch(t);
  assert.equal((await call("list_grants")).isError, true);
  const { url, protocol, proof } = await invite();
  assert.deepEqual(await invite(), { url, protocol, proof });
  for (const [site, key] of [["https://other.example.test", protocol], [origin, "sfw1.wrong"], [undefined, protocol]]) {
    const attempt = new WebSocket(url, key, { origin: site });
    await once(attempt, "error");
  }
  const browser = new WebSocket(url, protocol, { origin });
  assert.deepEqual(JSON.parse((await once(browser, "message"))[0].toString()), { proof });
  t.after(() => browser.terminate());
  assert.equal((await call("edit_sample", { target: "abc", revision: "123", status: "stored" })).isError, true);
  assert.equal((await call("delete_sample", { target: "abc" })).isError, true);
  assert.equal((await call("read_record", { target: "abc", offset: -1 })).isError, true);
  const received = once(browser, "message");
  const request = call("list_grants");
  const [data] = await received;
  const frame = JSON.parse(data.toString());
  assert.deepEqual(frame, { id: frame.id, name: "list_grants", args: {} });
  assert.equal((await call("list_grants")).isError, true);
  browser.send(JSON.stringify({ id: frame.id, ok: true, data: { grants: [] } }));
  assert.deepEqual(JSON.parse((await request).content[0].text), { grants: [] });
  // A stale response must never resolve another call.
  const second = once(browser, "message");
  const another = call("list_grants");
  await second;
  browser.send(JSON.stringify({ id: frame.id, ok: true, data: { wrong: true } }));
  assert.equal((await another).isError, true);
  assert.equal((await call("list_grants")).isError, true);
  const next = await invite();
  assert.notEqual(next.protocol, protocol);
});

test("never carries outstanding calls over to another tab", { timeout: 15_000 }, async t => {
  const { call, invite } = await launch(t);
  const { url, protocol } = await invite();
  const browser = new WebSocket(url, protocol, { origin });
  await once(browser, "message");
  const received = once(browser, "message");
  const request = call("append_note", { target: "test", body: "text", revision: "time" });
  await received;
  browser.close();
  assert.match((await request).content[0].text, /Check the record/);
  assert.equal((await call("list_grants")).isError, true);
});
