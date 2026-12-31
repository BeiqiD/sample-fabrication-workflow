import { useEffect, useEffectEvent, useRef, useState } from "react";
import { Link } from "react-router-dom";
import type { SampleSummary } from "../../shared/types";
import { captureApplicationOwner } from "../lib/authentication-client";
import { bookmarkPath, forgetBookmark, locateCell, matchesView, readBookmark, rememberWorkspace, type StepLocation } from "../lib/processing-memory";
import type { RunGridColumn, RunGridRow } from "../lib/runGrid";
import { ActionIcon } from "./ActionIcon";
import "../processing-workspace-layout.css";

export function ContinueProcessing({ samples, origin }: { samples: SampleSummary[]; origin: object }) {
  const [owner] = useState(captureApplicationOwner);
  const [saved, setSaved] = useState(() => readBookmark(owner));
  useEffect(() => {
    const update = () => setSaved(readBookmark(owner));
    window.addEventListener("storage", update);
    return () => window.removeEventListener("storage", update);
  }, [owner]);
  const [error, setError] = useState("");
  if (!saved) return null;
  const primary = samples.find(s => s.id === saved.columns[0].id);
  const count = saved.columns.length;
  return <section className="processing-resume" aria-label="Last workspace on this device" data-assistant-private>
    <Link className="button compact-button" to={bookmarkPath(saved)} state={{ ...origin, resumeProcessing: true }}>
      <ActionIcon name="history" />Resume last workspace
    </Link>
    <div>
      {primary && <strong>{primary.code} · </strong>}{count} {count === 1 ? "sample" : "samples"} · {new Date(saved.at).toLocaleString(undefined, { dateStyle: "short", timeStyle: "short" })}
    </div>
    <button className="text-button" type="button" onClick={() => {
      try {
        forgetBookmark(owner, saved);
        setSaved(readBookmark(owner));
      } catch { setError("Could not remove this workspace from browser storage."); }
    }}>Forget</button>
    {error && <span role="alert">{error}</span>}
  </section>;
}

// A grid remounts when the primary run or sample set changes. Resolve its
// initial location once. Background refreshes must never move keyboard focus.
export function useWorkspacePosition(columns: RunGridColumn[], rows: RunGridRow[], resume: boolean,
  requestedStep: string | undefined, initial: StepLocation | null, reveal: (point: StepLocation) => void) {
  const [owner] = useState(captureApplicationOwner);
  const [start] = useState(() => {
    if (requestedStep) {
      const point = { sampleId: columns[0].sample.id, stepId: requestedStep };
      return { valid: !!locateCell(columns, rows, point), point };
    }
    const saved = readBookmark(owner);
    const valid = saved && columns[0]?.run?.status === "active" && matchesView(saved, columns)
      && (!saved.point || locateCell(columns, rows, saved.point));
    return { valid: !!valid, point: valid ? saved.point : initial };
  });
  // A user can reach a cell between the first paint and this effect.
  // Their new location takes precedence over the initial bookmark.
  const interacted = useRef(false);
  const open = useEffectEvent(() => {
    if (interacted.current) return;
    if ((resume || requestedStep) && !start.valid) return;
    rememberWorkspace(owner, columns, start.point);
    if ((resume || requestedStep) && start.point && document.activeElement === document.body) reveal(start.point);
  });
  useEffect(() => { open(); }, []);

  function remember(point: StepLocation) {
    interacted.current = true;
    rememberWorkspace(owner, columns, point);
  }
  const message = requestedStep && !start.valid ? "This step is no longer in the selected plan. Review the current records."
    : resume ? (start.valid
    ? "Workspace restored. Check samples to use common actions."
    : "The saved step or run is no longer available. Review the current records before selecting samples.") : "";
  return { remember, message };
}
