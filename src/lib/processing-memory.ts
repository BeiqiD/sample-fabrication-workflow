import type { ApplicationOwner } from "./authentication-client";
import { checkpointKey } from "./browser-checkpoints";
import type { RunGridColumn, RunGridRow } from "./runGrid";

const maxAge = 7 * 86400000;
const key = "last-processing-view-v1";
export const MAX_VISIBLE_SAMPLES = 8;

export interface StepLocation {
  sampleId: string;
  stepId: string;
}
export interface WorkspaceBookmark {
  at: number;
  columns: { id: string; run: string | null }[];
  point: StepLocation | null;
}

const id = (value: unknown): value is string => typeof value === "string" && /^[a-zA-Z0-9_-]{1,160}$/.test(value);
function isBookmark(value: WorkspaceBookmark | null): value is WorkspaceBookmark {
  return !!value && Number.isSafeInteger(value.at) && value.at > Date.now() - maxAge && value.at <= Date.now()
    && Array.isArray(value.columns) && value.columns.length > 0 && value.columns.length <= MAX_VISIBLE_SAMPLES
    && value.columns.every(c => id(c?.id) && (c.run === null || id(c.run)))
    && id(value.columns[0].run) && new Set(value.columns.map(c => c.id)).size === value.columns.length
    && (value.point === null || (id(value.point?.stepId) && value.columns.some(c => c.run && c.id === value.point?.sampleId)));
}

export function readBookmark(owner: ApplicationOwner): WorkspaceBookmark | null {
  if (!owner.subject || !owner.isCurrent()) return null;
  try {
    const name = checkpointKey(key, owner);
    const raw = localStorage.getItem(name);
    if (!raw) return null;
    const value = raw.length <= 6000 && JSON.parse(raw);
    if (isBookmark(value)) return value;
    localStorage.removeItem(name);
  } catch { /* No durable storage or unreadable local data. */ }
  return null;
}

export function forgetBookmark(owner: ApplicationOwner, expected: WorkspaceBookmark) {
  if (owner.subject && owner.isCurrent() && readBookmark(owner)?.at === expected.at) {
    localStorage.removeItem(checkpointKey(key, owner));
  }
}

// Only opaque IDs and time. Never restore form values, checked targets,
// transient URL actions, search text, access material or stale sample data.
export function bookmarkPath(view: WorkspaceBookmark) {
  const [primary, ...others] = view.columns;
  const query = new URLSearchParams({run: primary.run!});
  if (others.length) query.set("with", others.map(c => c.id).join(","));
  return "/processing/" + primary.id + "?" + query;
}

export function stepPath(sampleId: string, run: string, step: string) {
  return "/processing/" + encodeURIComponent(sampleId) + "?" + new URLSearchParams({ run, step });
}

export function matchesView(view: WorkspaceBookmark, columns: RunGridColumn[]) {
  return view.columns.length === columns.length && view.columns.every(({id, run}, index) =>
    id === columns[index].sample.id && run === (columns[index].run?.id ?? null));
}

export function locateCell(columns: RunGridColumn[], rows: RunGridRow[], point: StepLocation | null) {
  if (!point) return null;
  const index = columns.findIndex(c => c.sample.id === point.sampleId);
  if (index < 0) return null;
  const row = rows.find(r => r.steps[index]?.id === point.stepId);
  return row ? { row, index } : null;
}

export function rememberWorkspace(owner: ApplicationOwner, columns: RunGridColumn[], point: StepLocation | null) {
  if (!owner.subject || !owner.isCurrent() || columns[0]?.run?.status !== "active") return;
  const view = { at: Date.now(), columns: columns.map(c => ({id:c.sample.id, run:c.run?.id ?? null})), point };
  if (!isBookmark(view)) return;
  try {
    localStorage.setItem(checkpointKey(key, owner), JSON.stringify(view));
  } catch { /* Workspace navigation still works without a bookmark. */ }
}
