import { Component, lazy, Suspense, useEffect, useRef, useState, type ReactNode } from "react";
import { createPortal } from "react-dom";
import { usesLocalAuthentication } from "../lib/authentication-client";
import { AssistantDraft, type DraftTarget } from "../lib/assistant-draft";

const AssistantPopup = lazy(() => import("./AssistantPopup"));

// Loading a stale chunk must leave the underlying form and its drafts intact.
class AssistantBoundary extends Component<{ children: ReactNode; close: () => void }, { failed: boolean }> {
  state = { failed: false };
  static getDerivedStateFromError() { return { failed: true }; }
  render() {
    if (!this.state.failed) return this.props.children;
    return <div className="assistant-loading" role="alert">
      Assistant unavailable. Save your work before reloading.{" "}
      <button type="button" className="text-button" onClick={this.props.close}>Close</button>
    </div>;
  }
}

// Mounted inside the sign-in boundary. Ending a session also destroys the
// popup, its pending request, in-memory credentials and selected excerpts.
export function AssistantHost({ children, anchor }: { children: ReactNode; anchor: HTMLElement | null }) {
  const target = useRef<DraftTarget | null>(null);
  const toggle = useRef<HTMLButtonElement>(null);
  const [mode, setMode] = useState<"closed" | "open" | "minimized">("closed");
  useEffect(() => {
    const clear = () => setMode("closed");
    window.addEventListener("pagehide", clear);
    return () => window.removeEventListener("pagehide", clear);
  }, []);
  if (usesLocalAuthentication()) return children;
  function dismiss(clear: boolean, restore = true) {
    setMode(clear ? "closed" : "minimized");
    if (restore) toggle.current?.focus({ preventScroll: true });
  }
  return <AssistantDraft.Provider value={target}>
    {children}
    {anchor && createPortal(<button className="assistant-toggle" type="button" ref={toggle}
      title={mode === "minimized" ? "Resume AI assistant" : "AI assistant"} aria-label="AI assistant"
      aria-expanded={mode === "open"} aria-haspopup="dialog" aria-controls={mode === "open" ? "assistant-dialog" : undefined}
      data-minimized={mode === "minimized" || undefined} onClick={() => setMode(mode === "open" ? "minimized" : "open")}>
      <svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinejoin="round" aria-hidden="true">
        <path d="M7 4h10a4 4 0 0 1 4 4v7a4 4 0 0 1-4 4h-6l-6 3 .6-3.3A4 4 0 0 1 3 15V8a4 4 0 0 1 4-4Z" />
        <path d="M8 10h8m-8 4h5" strokeLinecap="round" />
      </svg>
      <span>AI</span>
    </button>, anchor)}
    {mode !== "closed" && createPortal(<AssistantBoundary close={() => dismiss(true)}>
      <Suspense fallback={mode === "open" && <div className="assistant-loading" role="status">Opening assistant…</div>}>
        <AssistantPopup open={mode === "open"} dismiss={dismiss} />
      </Suspense>
    </AssistantBoundary>, document.body)}
  </AssistantDraft.Provider>;
}
