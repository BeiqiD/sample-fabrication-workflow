import { createContext, useCallback, useContext, useEffect, useId, useLayoutEffect, useRef, useState,
  type ReactNode, type RefObject } from "react";
import { createPortal } from "react-dom";
import { useBlocker, type BlockerFunction } from "react-router-dom";
import { useModalDialog } from "../lib/use-modal-dialog";

type Field = HTMLInputElement | HTMLTextAreaElement;
const NoteFields = createContext<Set<Field> | null>(null);
type OpenDialog = () => void;
const BeforeNoteAction = createContext<(open: OpenDialog) => OpenDialog>(open => open);

// Some actions replace the editors without a route change. Guard opening
// their existing dialogs, before any mutation or post-save navigation.
export function useBeforeNoteAction() {
  return useContext(BeforeNoteAction);
}

function warnOnUnload(event: BeforeUnloadEvent) {
  event.preventDefault();
  event.returnValue = true;
}

// One router blocker per work surface, regardless of how many cells are open.
// The editors own the drafts. Never copy their contents into navigation state.
export function useNoteDraft(field: RefObject<Field | null>, dirty: boolean) {
  const fields = useContext(NoteFields);
  useLayoutEffect(() => {
    const input = field.current;
    if (!fields || !input || !dirty) return;
    fields.add(input);
    if (fields.size === 1) window.addEventListener("beforeunload", warnOnUnload);
    return () => {
      fields.delete(input);
      if (fields.size === 0) window.removeEventListener("beforeunload", warnOnUnload);
    };
  }, [fields, field, dirty]);
}

export function NoteDraftGuard({ children, processing = false }: { children: ReactNode; processing?: boolean }) {
  const [fields] = useState(() => new Set<Field>());
  const [pendingAction, setPendingAction] = useState<OpenDialog | null>(null);
  const beforeAction = useCallback((open: OpenDialog) => () => {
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
    <BeforeNoteAction.Provider value={beforeAction}>{children}</BeforeNoteAction.Provider>
    {(blocker.state === "blocked" || pendingAction) && <LeaveNotesDialog
      leaving={blocker.state === "blocked"}
      preparing={[...fields].some(field => field.disabled)}
      onStay={() => {
        resume.current = [...fields].at(-1) ?? null;
        setPendingAction(null);
        if (blocker.state === "blocked") blocker.reset();
      }}
      onDiscard={() => {
        setPendingAction(null);
        if (blocker.state === "blocked") return blocker.proceed();
        // A body and a half-entered link can belong to the same composer.
        for (const form of new Set([...fields].map(field => field.form))) form?.reset();
        pendingAction?.();
      }}
    />}
  </NoteFields.Provider>;
}

function LeaveNotesDialog({ leaving, preparing, onStay, onDiscard }: {
  leaving: boolean; preparing: boolean; onStay: () => void; onDiscard: () => void;
}) {
  const id = useId();
  const dialogRef = useRef<HTMLElement>(null);
  const stay = useRef<HTMLButtonElement>(null);
  useModalDialog({ dialogRef, initialFocusRef: stay, onClose: onStay, inertBackground: true });
  return createPortal(<div className="confirm-dialog-backdrop" role="presentation"
    onMouseDown={event => { if (event.target === event.currentTarget) onStay(); }}>
    <section ref={dialogRef} className="confirm-dialog note-draft-dialog" role="alertdialog"
      aria-modal="true" aria-labelledby={id} aria-describedby={id + "-description"}>
      <h2 id={id}>{preparing ? "Preparing a note" : leaving ? "Leave with unsaved notes?" : "Discard unsaved notes?"}</h2>
      <p id={id + "-description"}>{preparing
        ? "Wait for note preparation to finish, then try again."
        : (leaving ? "Leaving" : "Continuing") + " will discard unsent text, links and attachments in this view."}</p>
      <div className="form-actions">
        <button type="button" className="button" ref={stay} onClick={onStay}>Keep editing</button>
        {!preparing && <button type="button" className="button danger" onClick={onDiscard}>
          {leaving ? "Discard and leave" : "Discard and continue"}
        </button>}
      </div>
    </section>
  </div>, document.body);
}
