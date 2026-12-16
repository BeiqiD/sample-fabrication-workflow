import { createContext, useContext, useLayoutEffect, type RefObject } from "react";

// Only a mounted editor can offer a draft destination. The model never
// provides a selector, route, record ID, event handler or save capability.
export interface DraftTarget {
  id: string;
  label: string;
  insert: (text: string) => boolean;
}
export const AssistantDraft = createContext<RefObject<DraftTarget | null> | null>(null);

export function DraftDestination(target: DraftTarget) {
  const owner = useContext(AssistantDraft);
  useLayoutEffect(() => {
    if (!owner) return;
    owner.current = target;
    return () => { if (owner.current === target) owner.current = null; };
  }, [owner, target]);
  return null;
}
