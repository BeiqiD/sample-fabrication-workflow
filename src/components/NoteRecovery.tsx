import { createContext, useContext, useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import { captureApplicationOwner, type ApplicationOwner } from "../lib/authentication-client";
import { keepOnDevice, noteSlot, pruneNotes, setKeepOnDevice, type NoteCopy } from "../lib/note-memory";
import "../note-recovery.css";

// Draft storage is opt-in for a work surface. Standalone composers without
// its navigation guard and recovery controls must not persist user input.
export const DeviceDrafts = createContext<boolean | null>(null);

export function useDraftPreference() {
  const [owner] = useState(captureApplicationOwner);
  const [enabled, setEnabled] = useState(() => keepOnDevice(owner));
  useEffect(() => {
    if (!owner.subject) return;
    pruneNotes(owner);
    const update = () => setEnabled(keepOnDevice(owner));
    window.addEventListener("storage", update);
    window.addEventListener("note-storage-changed", update);
    return () => {
      window.removeEventListener("storage", update);
      window.removeEventListener("note-storage-changed", update);
    };
  }, [owner]);
  return { owner, enabled };
}

export function DraftOptions() {
  const { owner, enabled } = useDraftPreference();
  const [error, setError] = useState("");
  if (!owner.subject) return null;
  return <details className="draft-options" data-assistant-private>
    <summary>Draft recovery · {enabled ? "This device" : "This tab"}</summary>
    <p>Unsent sample and step notes can be restored after a reload. Only text is kept, for up to 7 days.
      Reselect images, files and links. Nothing is submitted automatically.</p>
    <label><input type="checkbox" checked={enabled} onChange={e => {
      try {
        setKeepOnDevice(owner, e.target.checked);
        setError("");
      } catch {
        setError("Could not move drafts. Check browser storage and other open tabs.");
      }
    }} /> Keep text after closing the browser</label>
    <p>Use this on a trusted device only. Anyone with access to browser storage could read the text.
      Turning it off moves saved text back to this tab.</p>
    {error && <p role="alert">{error}</p>}
  </details>;
}

function readCopy(slot: ReturnType<typeof noteSlot> | null) {
  try { return slot?.read() ?? null; } catch { return null; }
}

function targetNames(targets: string, codes?: ReadonlyMap<string, string>) {
  if (!codes || !targets.startsWith("common:")) return "";
  return targets.slice("common:".length).split(",")
    .map(path => codes.get(path.split("/")[0])).filter(Boolean).join(", ");
}

// A resumed workspace deliberately starts with every batch target unchecked.
// Show the original set using only codes from the freshly loaded grid.
export function SharedDraftHint({ source, codes, onOpen }: {
  source: string;
  codes: ReadonlyMap<string, string>;
  onOpen: () => void;
}) {
  const device = useContext(DeviceDrafts);
  const [owner] = useState(captureApplicationOwner);
  const targets = useMemo(() => {
    if (!owner.subject || device === null) return null;
    return readCopy(noteSlot(owner, source))?.targets ?? null;
  }, [device, owner, source]);
  if (!targets?.startsWith("common:")) return null;
  const names = targetNames(targets, codes);
  return <div className="shared-draft-hint" data-assistant-private>
    <button type="button" className="text-button" onClick={onOpen}>Review draft</button>
    <span>{names ? "Check " + names : "No samples checked"}</span>
  </div>;
}

export function useNoteCopy(owner: ApplicationOwner, source: string, targets: string, body: string,
  partial: boolean, preparing: boolean, recover: (text: string) => void, codes?: ReadonlyMap<string, string>) {
  const device = useContext(DeviceDrafts);
  const enabled = device !== null;
  const slot = useMemo(() => enabled && owner.subject ? noteSlot(owner, source) : null, [enabled, owner, source]);
  const [pending, setPending] = useState(() => readCopy(slot));
  const [error, setError] = useState("");
  const [backed, setBacked] = useState(false);
  const [missingItems, setMissingItems] = useState(false);
  const active = useRef<NoteCopy | null>(null);
  const warning = "Text could not be backed up. Keep this tab open and check other tabs or browser storage.";

  useLayoutEffect(() => {
    if (!slot || !owner.isCurrent()) return;
    const previous = active.current;
    try {
      if (!body.trim()) {
        if (previous && !slot.remove(previous)) setPending(readCopy(slot));
        active.current = null;
        setError("");
        setBacked(false);
        setMissingItems(false);
        return;
      }
      if (pending) return;
      active.current = slot.save(body, targets, partial || missingItems, previous);
      setError("");
      setBacked(true);
    } catch {
      setBacked(false);
      setError(warning);
    }
  }, [slot, owner, targets, body, partial, pending, missingItems, device]);

  useEffect(() => {
    if (!slot || (!pending && !backed)) return;
    const changed = (event: StorageEvent) => {
      if (event.key !== null && event.key !== slot.key) return;
      const copy = readCopy(slot);
      if (active.current && active.current.id !== copy?.id) {
        setBacked(false);
        setError(warning);
      } else if (pending && copy?.id !== pending.id) setPending(copy);
    };
    window.addEventListener("storage", changed);
    return () => window.removeEventListener("storage", changed);
  }, [slot, pending, backed]);

  function removeActive() {
    const copy = active.current;
    if (!slot || !copy) return;
    try {
      if (!slot.remove(copy)) setPending(readCopy(slot));
      active.current = null;
    } catch { setError("The saved copy could not be cleared. Check it before submitting again."); }
  }

  function choose(restore: boolean) {
    if (!slot || !pending || preparing || !owner.isCurrent()) return;
    try {
      const current = slot.read();
      if (current?.id !== pending.id) {
        setPending(current);
        setError("The saved copy changed. Review this editor again.");
        return;
      }
      if (restore) {
        if (body || partial || current.targets !== targets) return;
        active.current = current;
        setMissingItems(current.partial);
        recover(current.body);
      } else if (!slot.remove(current)) return;
      setPending(null);
      setError("");
    } catch { setError(warning); }
  }

  function canRestore() {
    return !!body.trim() && backed && !pending && !partial && !preparing && !error
      && !!active.current && readCopy(slot)?.id === active.current.id;
  }
  const names = pending && targetNames(pending.targets, codes);
  const notice = slot && (pending || body.trim() || partial || error) ? <div className="note-copy" data-assistant-private>
    {pending ? <>
      <span>Unsent draft · {new Date(pending.at).toLocaleString()}</span>
      {pending.targets !== targets ? <span>Check the original samples to restore this shared draft.{names && " Select only " + names + "."}</span>
        : (body || partial) && <span>Clear this editor before restoring the earlier text.</span>}
      {pending.partial && <span>Files and links need to be added again.</span>}
      <div className="note-copy-actions">
        <button className="text-button" type="button" disabled={preparing || !!body || partial || pending.targets !== targets}
          onClick={() => choose(true)}>Restore draft</button>
        <button className="text-button" type="button" disabled={preparing} onClick={() => choose(false)}>Discard saved draft</button>
      </div>
    </> : !error && <>
      {backed && <span>Draft text saved · {device ? "This device" : "This tab"}</span>}
      {(partial || missingItems) && <span>{missingItems ? "Restored text only. Recheck files and links." : "Files and links are not backed up."}</span>}
    </>}
    {error && <span role="alert">{error}</span>}
  </div> : null;
  return { canRestore, notice, removeActive, pending: !!pending };
}
