import { object } from "../../integrations/mcp/tool-spec.ts";
import { subscribeAuthentication } from "./authentication-client";
import { Refusal } from "./mcp-records";
import { McpSession, type SessionOptions } from "./mcp-session";

export function pairingDetails(code: string) {
  const match = /^SFW1-([1-9][0-9]{3,4})-([a-zA-Z0-9_-]{22})([a-zA-Z0-9_-]{22})$/.exec(code.trim());
  if (!match || Number(match[1]) < 1024 || Number(match[1]) > 65535) return null;
  return { url: "ws://127.0.0.1:" + match[1] + "/workflow-mcp", protocol: "sfw1." + match[2], proof: match[3] };
}

export function connectBrowser(code: string, options: SessionOptions, ready: () => void, ended: (message: string) => void) {
  const pairing = pairingDetails(code);
  if (!pairing || !window.isSecureContext || window.top !== window || !options.grants.length) throw new Error();
  const session = new McpSession(options);
  const socket = new WebSocket(pairing.url, pairing.protocol);
  const unavailable = "Could not pair. Check local network permission, use a fresh code and open this page on the same computer as the MCP client.";
  const lost = "Disconnected. Check the record in the app if a save was in progress.";
  let stopped = false, busy = false, paired = false;
  const timeout = setTimeout(() => stop(unavailable), 20_000);
  const expires = setTimeout(() => stop("Access expired. Pair again to share records."), options.expires - Date.now());
  const unsubscribe = subscribeAuthentication(() => { if (!session.active()) stop("Sign-in changed. Access ended."); });
  const leave = () => stop("Access ended when you left this page.");
  window.addEventListener("pagehide", leave);
  function stop(message: string) {
    if (stopped) return;
    stopped = true;
    clearTimeout(timeout);
    clearTimeout(expires);
    unsubscribe();
    window.removeEventListener("pagehide", leave);
    session.close();
    socket.close();
    if (message) ended(message);
  }
  socket.onclose = socket.onerror = () => stop(paired ? lost : unavailable);
  socket.onmessage = async event => {
    if (!session.active() || busy || typeof event.data !== "string" || event.data.length > 100_000) return stop(lost);
    busy = true;
    try {
      const frame: unknown = JSON.parse(event.data);
      if (!paired) {
        if (socket.protocol !== pairing.protocol || !object(frame) || frame.proof !== pairing.proof
          || Object.keys(frame).length !== 1) return stop(unavailable);
        clearTimeout(timeout);
        paired = true;
        ready();
        return;
      }
      if (!object(frame) || typeof frame.id !== "string" || !/^[a-f0-9-]{36}$/.test(frame.id)
        || typeof frame.name !== "string" || Object.keys(frame).length !== 3) return stop(lost);
      const { id, name, args } = frame;
      let ok = true, data: object;
      try {
        data = await session.call(name, args);
      } catch (error) {
        ok = false;
        data = { error: error instanceof Refusal ? error.message : "Request unavailable. Check sign-in and record access." };
      }
      if (!session.active() || socket.readyState !== WebSocket.OPEN) return stop(lost);
      socket.send(JSON.stringify({ id, ok, data }));
    } catch { stop(lost); }
    finally { busy = false; }
  };
  return {
    async decide(id: string, approved: boolean) {
      await session.decide(id, approved);
      if (!session.active()) stop(lost);
    },
    close: () => stop(""),
  };
}
