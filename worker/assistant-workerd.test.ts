import { fileURLToPath } from "node:url";
import { build } from "esbuild";
import { Miniflare, Response as EdgeResponse } from "miniflare";
import { expect, it } from "vitest";

// Exercise the runtime's own fetch implementation, including its redirect
// options. The separate application tests cover Access and subject admission.
it("uses workerd fetch for chat and never follows a provider redirect", async () => {
  const bundle = await build({
    stdin: { resolveDir: fileURLToPath(new URL(".", import.meta.url)), loader: "ts", contents: `
      import { Hono } from "hono";
      import { assistantRoutes } from "./assistant";
      const app = new Hono();
      app.use("*", async (c, next) => { c.set("userEmail", "reader@example.test"); await next(); });
      app.route("/api", assistantRoutes);
      export default app;
    ` },
    bundle: true, platform: "browser", format: "esm", write: false,
  });
  const calls: { url: string; method: string; authorized: boolean; body: string }[] = [];
  const worker = new Miniflare({
    modules: true, script: bundle.outputFiles[0].text, compatibilityDate: "2026-07-20",
    bindings: { AUTH_MODE: "access" },
    outboundService: async request => {
      calls.push({ url: request.url, method: request.method,
        authorized: request.headers.get("Authorization") === "Bearer personal-test-key", body: await request.text() });
      if (calls.length === 2) return new EdgeResponse(null, { status: 302, headers: { Location: "https://other.example.test" } });
      return EdgeResponse.json({ choices: [{ finish_reason: "stop", message: { content: "Observation [1]" } }] });
    },
  });
  try {
    const ask = () => worker.dispatchFetch("https://app.test/api/assistant", {
      method: "POST", headers: {
        "Content-Type": "application/json", Origin: "https://app.test", "x-sfw-expected-subject": "a".repeat(64),
      },
      body: JSON.stringify({
        connection: { provider: "openai", model: "example-model", apiKey: "personal-test-key" },
        records: ["Sample observation"], question: "请总结", history: [],
      }),
    });
    const response = await ask();
    expect(response.status).toBe(200);
    expect(await response.json()).toEqual({ answer: "Observation [1]", limited: false });
    const redirect = await ask();
    expect(redirect.status).toBe(502);
    expect(await redirect.json()).toEqual({ error: "provider" });
    expect(calls).toHaveLength(2);
    for (const call of calls) {
      expect(call.url).toBe("https://api.openai.com/v1/chat/completions");
      expect(call.method).toBe("POST");
      expect(call.authorized).toBe(true);
      expect(call.body).toContain("Sample observation");
      expect(call.body).not.toContain("personal-test-key");
    }
  } finally { await worker.dispose(); }
}, 30_000);
