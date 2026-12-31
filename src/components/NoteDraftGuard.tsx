import { createContext, useCallback, useContext, useEffect, useId, useLayoutEffect, useRef, useState,
  type ReactNode, type RefObject } from "react";
import { createPortal } from "react-dom";
import { useBlocker, type BlockerFunction } from "react-router-dom";
import { DeviceDrafts, useDraftPreference } from "./NoteRecovery";
import { useModalDialog } from "../lib/use-modal-dialog";

type Field = HTMLInputElement | HTMLTextAreaElement;
type DraftChecks = Map<Field, () => boolean>;
const NoteFields = createContext<DraftChecks | null>(null);
type OpenDialog = () => void;
const BeforeNoteAction = createContext<(open: OpenDialog) => OpenDialog>(open => open);
const AfterNoteAction = createContext<() => void>(() => {});

// Some actions replace the editors without a route change. Guard opening
// their existing dialogs, before any mutation or post-save navigation.
export function useBeforeNoteAction() {
  return useContext(BeforeNoteAction);
}

// Call on acknowledgement, before changing the route. Cancelling a dialog
// or receiving a failed save never consumes the reviewed drafts.
export function useAfterNoteAction() {
  return useContext(AfterNoteAction);
}

function warnOnUnload(event: BeforeUnloadEvent) {
  event.preventDefault();
  event.returnValue = true;
}

// One router blocker per work surface, regardless of how many cells are open.
// The editors own the drafts. Never copy their contents into navigation state.
export function useNoteDraft(field: RefObject<Field | null>, dirty: boolean, canRestore?: () => boolean) {
  const fields = useContext(NoteFields);
  const check = useRef(canRestore);
  useLayoutEffect(() => { check.current = canRestore; });
  useLayoutEffect(() => {
    const input = field.current;
    if (!fields || !input || !dirty) return;
    fields.set(input, () => check.current?.() === true);
    if (fields.size === 1) window.addEventListener("beforeunload", warnOnUnload);
    return () => {
      fields.delete(input);
      if (fields.size === 0) window.removeEventListener("beforeunload", warnOnUnload);
    };
  }, [fields, field, dirty]);
}

export function NoteDraftGuard({ children, processing = false }: { children: ReactNode; processing?: boolean }) {
  const { enabled } = useDraftPreference();
  const [fields] = useState<DraftChecks>(() => new Map());
  const canKeep = () => fields.size > 0 && [...fields.values()].every(check => check());
  const reviewed = useRef(new Set<HTMLFormElement>());
  const dirtyForms = () => new Set(Array.from(fields.keys(), input => input.form).filter((form): form is HTMLFormElement => !!form));
  const clearForms = useCallback((forms: Set<HTMLFormElement>) => {
    for (const form of forms) {
      if (!form.isConnected) continue;
      form.reset();
      // React will unregister on the next commit. A successful action may
      // navigate in this same tick, so release only those editors now.
      for (const field of fields.keys()) if (field.form === form) fields.delete(field);
    }
    if (!fields.size) window.removeEventListener("beforeunload", warnOnUnload);
  }, [fields]);
  const finish = useCallback(() => {
    clearForms(reviewed.current);
    reviewed.current.clear();
  }, [clearForms]);
  const [pendingAction, setPendingAction] = useState<OpenDialog | null>(null);
  const beforeAction = useCallback((open: OpenDialog) => () => {
    reviewed.current.clear();
    if (fields.size) setPendingAction(() => open);
    else open();
  }, [fields]);
  const shouldBlock = useCallback<BlockerFunction>(({ currentLocation, nextLocation }) => {
    if (!fields.size) return false;
    if (currentLocation.pathname !== nextLocation.pathname) return true;
    if (!processing) return false;
    // Changing the visible columns or run remounts the grid. A reference
    // focus, hash or scroll change leaves the same editors in place.
    const current = new URLSearchParams(currentLocation.search);
    const next = new URLSearchParams(nextLocation.search);
    return current.get("run") !== next.get("run") || (current.get("with") || "") !== (next.get("with") || "");
  }, [fields, processing]);
  const blocker = useBlocker(shouldBlock);
  const resume = useRef<Field | null>(null);
  useEffect(() => {
    if (blocker.state !== "unblocked" || pendingAction) return;
    const field = resume.current;
    resume.current = null;
    if (!field?.isConnected || !fields.has(field) || field.disabled || field.closest("[inert]")) return;
    field.focus({ preventScroll: true });
    field.scrollIntoView?.({ block: "center", inline: "nearest" });
  }, [blocker.state, fields, pendingAction]);
  return <NoteFields.Provider value={fields}>
    <BeforeNoteAction.Provider value={beforeAction}>
      <AfterNoteAction.Provider value={finish}>
        <DeviceDrafts.Provider value={enabled}>{children}</DeviceDrafts.Provider>
      </AfterNoteAction.Provider>
    </BeforeNoteAction.Provider>
    {(blocker.state === "blocked" || pendingAction) && <LeaveNotesDialog
      leaving={blocker.state === "blocked"}
      report={[...fields.keys()].some(field => field.hasAttribute("data-experiment-report"))}
      preparing={[...fields.keys()].some(field => field.disabled)}
      canKeep={canKeep}
      onKeep={() => { setPendingAction(null); if (blocker.state === "blocked") blocker.proceed(); }}
      onStay={() => {
        resume.current = [...fields.keys()].at(-1) ?? null;
        setPendingAction(null);
        if (blocker.state === "blocked") blocker.reset();
      }}
      onDiscard={() => {
        setPendingAction(null);
        if (blocker.state === "blocked") {
          clearForms(dirtyForms());
          return blocker.proceed();
        }
        reviewed.current = dirtyForms();
        pendingAction?.();
      }}
    />}
  </NoteFields.Provider>;
}

function LeaveNotesDialog({ leaving, report, preparing, canKeep: checkCopies, onKeep, onStay, onDiscard }: {
  leaving: boolean; report: boolean; preparing: boolean; canKeep: () => boolean; onKeep: () => void; onStay: () => void; onDiscard: () => void;
}) {
  const id = useId();
  const [changed, setChanged] = useState(false);
  const canKeep = leaving && !changed && checkCopies();
  function keep() {
    // Another tab can update or remove a device draft while this dialog is open.
    if (!checkCopies()) {
      setChanged(true);
      stay.current?.focus();
      return;
    }
    onKeep();
  }
  const dialogRef = useRef<HTMLElement>(null);
  const stay = useRef<HTMLButtonElement>(null);
  useModalDialog({ dialogRef, initialFocusRef: stay, onClose: onStay, inertBackground: true });
  return createPortal(<div className="confirm-dialog-backdrop" role="presentation"
    onMouseDown={event => { if (event.target === event.currentTarget) onStay(); }}>
    <section ref={dialogRef} className="confirm-dialog note-draft-dialog" role="alertdialog"
      aria-modal="true" aria-labelledby={id} aria-describedby={id + "-description"}>
      <h2 id={id}>{report ? "Leave with unsaved report edits?" : preparing ? "Preparing a note" : leaving ? "Leave with unsaved notes?" : "Review with unsaved notes?"}</h2>
      <p id={id + "-description"}>{report ? "Leaving discards your report edits and any unsent notes or attachments. Download the report first to keep your changes."
        : preparing ? "Wait for note preparation to finish, then try again."
        : !leaving ? "You can review the action and cancel without losing your notes. Completing it will discard all unsent notes and attachments in this view."
        : canKeep ? "Keep the text in this browser to restore later, or discard all unsent notes in this view."
        : "Leaving will discard unsent text, links and attachments in this view."}</p>
      {changed && <p role="alert">A saved draft changed. Keep editing and check the text in this tab.</p>}
      <div className="form-actions">
        <button type="button" className="button" ref={stay} onClick={onStay}>Keep editing</button>
        {leaving && !preparing && canKeep && <button type="button" className="button primary" onClick={keep}>Keep drafts and leave</button>}
        {!preparing && <button type="button" className={leaving ? "button danger" : "button primary"} onClick={onDiscard}>
          {leaving ? "Discard and leave" : "Review action"}
        </button>}
      </div>
    </section>
  </div>, document.body);
}
