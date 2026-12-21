import { createContext, useCallback, useContext, useEffect, useId, useLayoutEffect, useRef, useState,
  type ReactNode, type RefObject } from "react";
import { createPortal } from "react-dom";
import { useBlocker, type BlockerFunction } from "react-router-dom";
import { useModalDialog } from "../lib/use-modal-dialog";

type Field = HTMLInputElement | HTMLTextAreaElement;
const NoteFields = createContext<Set<Field> | null>(null);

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
    if (blocker.state !== "unblocked") return;
    const field = resume.current;
    resume.current = null;
    if (!field?.isConnected || !fields.has(field) || field.disabled || field.closest("[inert]")) return;
    field.focus({ preventScroll: true });
    field.scrollIntoView?.({ block: "center", inline: "nearest" });
  }, [blocker.state, fields]);
  return <NoteFields.Provider value={fields}>
    {children}
    {blocker.state === "blocked" && <LeaveNotesDialog
      onStay={() => {
        resume.current = [...fields].at(-1) ?? null;
        blocker.reset();
      }}
      onLeave={blocker.proceed}
    />}
  </NoteFields.Provider>;
}

function LeaveNotesDialog({ onStay, onLeave }: { onStay: () => void; onLeave: () => void }) {
  const id = useId();
  const dialogRef = useRef<HTMLElement>(null);
  const stay = useRef<HTMLButtonElement>(null);
  useModalDialog({ dialogRef, initialFocusRef: stay, onClose: onStay, inertBackground: true });
  return createPortal(<div className="confirm-dialog-backdrop" role="presentation"
    onMouseDown={event => { if (event.target === event.currentTarget) onStay(); }}>
    <section ref={dialogRef} className="confirm-dialog note-draft-dialog" role="alertdialog"
      aria-modal="true" aria-labelledby={id} aria-describedby={id + "-description"}>
      <h2 id={id}>Leave with unsaved notes?</h2>
      <p id={id + "-description"}>Leaving will discard unsent text, links and attachments in this view.</p>
      <div className="form-actions">
        <button type="button" className="button" ref={stay} onClick={onStay}>Keep editing</button>
        <button type="button" className="button danger" onClick={onLeave}>Discard and leave</button>
      </div>
    </section>
  </div>, document.body);
}
