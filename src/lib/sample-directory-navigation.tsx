import { createContext, useContext, useLayoutEffect, useRef, useState, type MouseEvent, type ReactNode, type RefObject } from "react";
import { useLocation } from "react-router-dom";

type DirectoryPath = "/samples" | "/processing";
type DirectoryOrigin = { sampleDirectory: DirectoryPath; search: string };
type LastRows = Partial<Record<DirectoryPath, { key: string; id: string }>>;
const LastRowsContext = createContext<RefObject<LastRows> | null>(null);

// Browser Back restores the old entry, so it cannot receive the detail
// link's return state. Remember at most one selection per directory within
// the signed-in shell. No record data or search text is cached here.
export function SampleDirectoryHistory({ children }: { children: ReactNode }) {
  const rows = useRef<LastRows>({});
  return <LastRowsContext.Provider value={rows}>{children}</LastRowsContext.Provider>;
}

// Keep the list context in this navigation entry. Copied detail URLs and
// direct visits should still work without a previous directory.
export function useSampleDirectoryLinks(sampleDirectory: DirectoryPath, ready: boolean) {
  const { key, search, state } = useLocation();
  const rows = useContext(LastRowsContext);
  const [previous] = useState(() => rows?.current[sampleDirectory]);
  const origin: DirectoryOrigin = { sampleDirectory, search };
  const restoreId = previous?.key === key ? previous.id
    : typeof state?.restoreSampleId === "string" ? state.restoreSampleId : null;
  const row = useRef<HTMLAnchorElement>(null);
  const handled = useRef<string | null>(null);

  useLayoutEffect(() => {
    if (!ready || !restoreId || handled.current === key) return;
    handled.current = key;
    // The record may have moved out of the results, or the user may already
    // be interacting with a control while waiting for the fresh read.
    if (!row.current || document.activeElement !== document.body) return;
    row.current.focus({ preventScroll: true });
    row.current.scrollIntoView?.({ block: "center", behavior: "instant" });
  }, [key, ready, restoreId]);

  return {
    origin,
    restoring: !!restoreId,
    rowProps: (id: string) => ({
      state: origin,
      ref: restoreId === id ? row : undefined,
      onClick(event: MouseEvent<HTMLAnchorElement>) {
        if (event.defaultPrevented || event.button !== 0 || event.ctrlKey || event.altKey || event.metaKey || event.shiftKey) return;
        if (rows) rows.current[sampleDirectory] = { key, id };
      },
    }),
  };
}

export function useSampleDirectoryReturn(fallback: DirectoryPath, sampleId?: string) {
  const { state } = useLocation();
  const origin: DirectoryOrigin | undefined =
    (state?.sampleDirectory === "/samples" || state?.sampleDirectory === "/processing")
    && typeof state.search === "string" && (state.search === "" || state.search.startsWith("?"))
    && !state.search.includes("#") ? { sampleDirectory: state.sampleDirectory, search: state.search } : undefined;
  const pathname = origin?.sampleDirectory ?? fallback;
  const to = { pathname, search: origin?.search ?? "" };
  const tasks = pathname === "/processing" && new URLSearchParams(to.search).get("view") === "tasks";
  const restoreSampleId = tasks && typeof state?.taskId === "string" ? state.taskId : sampleId;

  return {
    origin,
    label: tasks ? "Task overview" : pathname === "/processing" ? "Processing" : "Samples",
    backLink: { to, state: origin && restoreSampleId ? { restoreSampleId } : undefined },
  };
}
