import { useEffect, useRef, useState } from "react";
import { McpRecordPicker, type Selection } from "../components/McpRecordPicker";
import { captureApplicationOwner, usesLocalAuthentication } from "../lib/authentication-client";
import { connectBrowser, pairingDetails } from "../lib/mcp-connection";
import { checkBrowserAccess, type Review } from "../lib/mcp-session";
import "../mcp.css";

const time = (instant: number) => new Date(instant).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit", second: "2-digit" });
const stopped = "Access revoked. A request already sent may still finish. Check the record before trying again.";

export function McpPage() {
  const [phase, setPhase] = useState<"checking" | "disabled" | "idle" | "pairing" | "active">("checking");
  const [message, setMessage] = useState("");
  const [code, setCode] = useState("");
  const [grants, setGrants] = useState<Selection[]>([]);
  const [minutes, setMinutes] = useState(15);
  const [expires, setExpires] = useState(0);
  const [autoSave, setAutoSave] = useState(false);
  const [review, setReview] = useState<Review | null>(null);
  const [activity, setActivity] = useState<string[]>([]);
  const connection = useRef<ReturnType<typeof connectBrowser> | null>(null);
  const checking = useRef<AbortController | null>(null);
  const connected = phase === "active";
  const canAutoSave = grants.some(g => g.permissions.includes("edit") || g.permissions.includes("append"));

  function stop(reason: string) {
    checking.current?.abort();
    checking.current = null;
    connection.current?.close();
    connection.current = null;
    setPhase("idle");
    setReview(null);
    setGrants(previous => previous.map(g => ({ ...g, permissions: [] })));
    setCode("");
    setMessage(reason);
    setAutoSave(false);
  }
  useEffect(() => {
    const check = new AbortController();
    async function init() {
      try {
        const available = !usesLocalAuthentication() && window.isSecureContext && window.top === window
          && await checkBrowserAccess(captureApplicationOwner(), check.signal);
        if (!check.signal.aborted) setPhase(available ? "idle" : "disabled");
      } catch { if (!check.signal.aborted) setPhase("disabled"); }
    }
    void init();
    return () => {
      check.abort();
      checking.current?.abort();
      connection.current?.close();
    };
  }, []);

  async function pair() {
    if (phase !== "idle" || checking.current || !grants.length || !pairingDetails(code)) return;
    const check = checking.current = new AbortController();
    setPhase("pairing");
    setMessage("");
    setActivity([]);
    try {
      const owner = captureApplicationOwner();
      if (!await checkBrowserAccess(owner, check.signal)) throw new Error();
      if (check.signal.aborted) return;
      const until = Date.now() + minutes * 60_000;
      setExpires(until);
      connection.current = connectBrowser(code, {
        owner, grants, expires: until, autoSave: canAutoSave && autoSave, onReview: setReview,
        onActivity: action => {
          const line = time(Date.now()) + " · " + action;
          setActivity(previous => [line, ...previous].slice(0, 12));
        },
      }, () => { setPhase("active"); setCode(""); }, stop);
    } catch { if (!check.signal.aborted) stop("Unable to pair. Check your access and request a new code."); }
  }

  return <div className="page mcp-page" data-assistant-private>
    <div className="page-heading"><div>
      <h1>MCP access</h1>
      <p className="lead">Give a local AI client temporary access to specific samples and runs.
        Closing this page or changing accounts ends the connection.</p>
    </div></div>
    {phase === "checking" && <p role="status">Checking access…</p>}
    {phase === "disabled" && <p className="info-banner" role="status">Pairing requires a signed-in Cloudflare Access session,
      a secure browser tab and an installation with pairing enabled. Check access and reload this page.</p>}
    {message && <p className="info-banner" role="status">{message}</p>}
    {phase === "idle" && <div className="mcp-stack">
      <details className="mcp-setup">
        <summary>Set up Codex on this computer</summary>
        <p>Use Node.js 24 and a trusted checkout of Sample Fabrication Workflow. Run these commands from its root.
          Replace the example path with the full path to the script.</p>
        <pre>npm ci --prefix integrations/mcp --ignore-scripts{"\n"}codex mcp add sample-workflow -- node "/path/to/integrations/mcp/server.mjs" {window.location.origin}</pre>
        <p>Start a new Codex session and ask it to call <code>pair_browser</code>. Copy the one-time code here within five minutes.
          If asked, allow this site to connect to your local network. The bridge listens only on this computer.</p>
      </details>
      <section className="card mcp-card" aria-labelledby="records-title">
        <h2 id="records-title">1. Choose records</h2>
        <p className="muted">Start with read-only access. Each selection has its own permissions. Files and shared comments stay private.</p>
        <McpRecordPicker grants={grants} onChange={next => { setGrants(next); setAutoSave(false); }} />
      </section>
      <section className="card mcp-card" aria-labelledby="controls-title">
        <h2 id="controls-title">2. Connect a client</h2>
        <div className="mcp-row">
          <label className="mcp-input">One-time pairing code
            <input autoComplete="off" autoCapitalize="off" spellCheck={false} value={code} maxLength={60}
              placeholder="SFW1-…" onChange={e => setCode(e.target.value.trim())} />
          </label>
          <label className="mcp-input mcp-duration">Access duration
            <select value={minutes} onChange={e => setMinutes(Number(e.target.value))}>
              {[5, 15, 30, 60].map(m => <option key={m} value={m}>{m} minutes</option>)}
            </select>
          </label>
        </div>
        {code && !pairingDetails(code) && <p role="alert">Use the complete SFW1 code from your local client. Keep API keys out of this field.</p>}
        {canAutoSave && <label className="mcp-check"><input type="checkbox" checked={autoSave} onChange={e => setAutoSave(e.target.checked)} />
          Automatically save permitted text edits and new notes</label>}
        <p className="muted">If the browser asks, allow access to this computer or the local network.
          The client and this tab must run on the same computer.</p>
        <p className="muted">{autoSave ? "Text changes can be saved immediately. Status changes still require your approval."
          : "Every change requires your approval in this tab."} Only pair a client you trust. Its AI provider may retain shared text.</p>
        <div className="mcp-between"><span>{grants.length ? grants.length + " selected" : "Select at least one record."}</span>
          <button className="button primary" type="button" disabled={!grants.length || !pairingDetails(code)} onClick={() => void pair()}>
            {autoSave ? "Connect with auto-save" : "Connect client"}
          </button>
        </div>
      </section>
    </div>}
    {phase === "pairing" && <div className="mcp-between"><p role="status">Connecting to the local client…</p>
      <button className="button" onClick={() => stop("Pairing cancelled.")}>Cancel</button></div>}
    {connected && <div className="mcp-stack">
      <div className="mcp-between card mcp-card">
        <div><h2 aria-live="polite">Connected until {time(expires)}</h2>
          <p className="muted">{autoSave ? "Automatic text saves enabled. Status changes require approval." : "You review each change."} Keep this tab open.</p></div>
        <button className="button danger" type="button" onClick={() => stop(stopped)}>Revoke access</button>
      </div>
      {review && <section className="card mcp-card mcp-review" aria-labelledby="review-title">
        <h2 id="review-title" aria-live="polite">Review change · {review.destination}</h2>
        <p>Check the values before saving. This request expires at {time(review.expires)}.</p>
        {review.changes.map(row => <div key={row.field} className="mcp-stack"><strong>{row.field}</strong>
          {row.before && <div><span className="card-meta">Current</span><pre>{row.before}</pre></div>}
          <div><span className="card-meta">Proposed</span><pre>{row.after || "(clear this field)"}</pre></div>
        </div>)}
        <div className="mcp-row"><button className="button" type="button"
          onClick={() => void connection.current?.decide(review.changeId, false)}>Reject</button>
          <button className="button primary" type="button"
            onClick={() => void connection.current?.decide(review.changeId, true)}>Approve and save</button></div>
      </section>}
      <section className="card mcp-card">
        <h2>Shared records</h2>
        {grants.map((g, i) => <div key={i}><strong>{i + 1}. {g.localLabel}</strong>
          <p className="muted">{["Read fields", g.permissions.includes("notes") && "Read notes",
            g.permissions.includes("append") && "Add notes", g.permissions.includes("edit") && "Edit fields",
            g.permissions.includes("status") && "Propose status"].filter(Boolean).join(" · ")}</p></div>)}
      </section>
      <section className="card mcp-card"><h2>Recent activity</h2>
        <div role="log">{!activity.length && <p className="muted">Waiting for a request from your client.</p>}
          {activity.map((entry, i) => <p key={i}>{entry}</p>)}</div>
      </section>
    </div>}
  </div>;
}
