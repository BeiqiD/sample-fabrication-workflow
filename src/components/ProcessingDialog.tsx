import { useId, useRef, type ReactNode } from "react";
import { createPortal } from "react-dom";
import { useModalDialog } from "../lib/use-modal-dialog";
import { DialogCloseIcon } from "./DialogCloseIcon";
import "../processing-review.css";

export function ProcessingDialog({ title, description, onClose, children }: {
  title: string;
  description: string;
  onClose: () => void;
  children: ReactNode;
}) {
  const dialogRef = useRef<HTMLDivElement>(null);
  const initialFocusRef = useRef<HTMLButtonElement>(null);
  const id = useId();
  const { requestClose } = useModalDialog({ dialogRef, initialFocusRef, onClose, inertBackground: true });
  return createPortal(<div className="processing-overlay" data-assistant-private>
    <div ref={dialogRef} className="processing-dialog" role="dialog" aria-modal="true"
      aria-labelledby={id} aria-describedby={id + "-summary"}>
      <div className="processing-dialog-top">
        <div><h2 id={id}>{title}</h2><p id={id + "-summary"}>{description}</p></div>
        <button ref={initialFocusRef} type="button" className="button" aria-label="Close" onClick={requestClose}><DialogCloseIcon /></button>
      </div>
      <div className="processing-dialog-body">{children}</div>
    </div>
  </div>, document.body);
}
