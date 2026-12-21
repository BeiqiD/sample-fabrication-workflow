import { isSampleRecordEvent } from "../../shared/sample-records";
import { isSampleStatus, type SampleDetail, type SampleRun, type RunStep } from "../../shared/types";
import { validToolCall } from "../../integrations/mcp/tool-spec.ts";

export type Permission = "notes" | "append" | "edit" | "status";
export interface Grant {
  sampleId: string;
  runId?: string;
  label: string;
  permissions: Permission[];
}
export type Access = Grant & { target: string };
export type Arguments = Record<string, string | number>;
export type Difference = { field: string; before: string; after: string };
export interface Proposal {
  path: string;
  method: "POST" | "PATCH";
  body: object;
  changes: Difference[];
  destination: string;
}
export class Refusal extends Error {}
export class RevisionConflict extends Refusal {
  constructor() { super("The record changed or is unavailable. Read the latest version first."); }
}
function deny(): never { throw new Refusal("This target or operation is outside the current grant."); }

export function checkPermission(grant: Grant, name: string, args: Arguments) {
  if (!validToolCall(name, args)) return deny();
  if (name === "read_record") return;
  if (Boolean(grant.runId) !== Object.hasOwn(args, "stepId")) return deny();
  switch (name) {
    case "read_notes": if (grant.permissions.includes("notes")) return; break;
    case "append_note": if (grant.permissions.includes("append")) return; break;
    case "edit_sample": if (!grant.runId && grant.permissions.includes("edit")) return; break;
    case "edit_step": if (grant.runId && grant.permissions.includes("edit")
      && (!Object.hasOwn(args, "notes") || grant.permissions.includes("notes"))) return; break;
    case "change_status": if (grant.permissions.includes("status")) return; break;
  }
  deny();
}

export function samplePath(grant: Grant) {
  return "/api/samples/" + segment(grant.sampleId);
}
function segment(id: string) {
  if (typeof id !== "string" || !id || id === "." || id === ".." || /[/\\\0]/.test(id)) return deny();
  return encodeURIComponent(id);
}
function resolveRun(sample: SampleDetail, grant: Grant) {
  if (sample.id !== grant.sampleId) return deny();
  if (grant.runId === undefined) return;
  const run = sample.runs.find(r => r.id === grant.runId);
  if (!run) return deny();
  return run;
}
function currentStep(run: SampleRun, stepId: unknown) {
  return run.steps.find(s => s.planStatus === "current" && s.id === stepId) ?? deny();
}
function stepFields(step: RunStep) {
  return { title: step.title, toolName: step.toolName ?? "", parametersText: step.parametersText ?? "",
    commentsText: step.commentsText ?? "", deviationNote: step.deviationNote ?? "", notes: step.notes ?? "", status: step.status };
}
function page<T>(entries: T[], offset: number, size: number) {
  return { entries: entries.slice(offset, offset + size), nextOffset: entries.length > offset + size ? offset + size : null };
}
function sampleNotes(sample: SampleDetail) {
  const ready = (sample.comments ?? []).filter(c => c.contextKind === "sample" && c.status === "ready" && c.body.trim())
    .map(c => ({ body: c.body, createdAt: c.createdAt }));
  for (const event of sample.events) {
    if (event.sampleId !== sample.id || !event.body?.trim() || !isSampleRecordEvent(event.kind, event.metadata)
      || event.metadata.runId !== undefined || event.metadata.stepId !== undefined) continue;
    ready.push({ body: event.body, createdAt: event.createdAt });
  }
  return ready;
}

// Only construct explicit text projections. Never serialize the full API detail,
// operation groups, actors, File locators, audit metadata or related identities.
export function readRecord(sample: SampleDetail, grant: Grant, name: string, args: Arguments) {
  checkPermission(grant, name, args);
  const run = resolveRun(sample, grant), offset = Number(args.offset ?? 0);
  if (name === "read_notes") {
    const notes = run ? currentStep(run, args.stepId).comments
      .filter(c => c.scope === "individual" && c.body?.trim() && (c.status === "ready" || !c.submissionId && c.status === undefined))
      .map(c => ({ body: c.body, createdAt: c.createdAt })) : sampleNotes(sample);
    notes.sort((a, b) => b.createdAt.localeCompare(a.createdAt));
    return page(notes, offset, 5);
  }
  if (name !== "read_record") return deny();
  if (!run) return { kind: "sample", code: sample.code, title: sample.title, description: sample.description,
    location: sample.location, status: sample.status, revision: sample.updatedAt };
  const steps = page(run.steps.filter(s => s.planStatus === "current"), offset, 3);
  return { kind: "run", name: run.templateName, version: run.templateVersion, sequence: run.sequenceNo, status: run.status,
    steps: steps.entries.map(s => {
      const { notes, ...fields } = stepFields(s);
      return { stepId: s.id, position: s.position, ...fields,
        ...(grant.permissions.includes("notes") ? { notes } : {}), revision: s.updatedAt };
    }),
    nextOffset: steps.nextOffset };
}

const stepStatuses = ["pending", "in_progress", "done", "skipped", "blocked"];
const sampleLabels = { title: "Sample name", description: "Description", location: "Location" };
const stepLabels = { title: "Step name", toolName: "Tool", parametersText: "Parameters", commentsText: "Instructions",
  deviationNote: "Deviation", notes: "Execution notes" };

export function propose(sample: SampleDetail, grant: Grant, name: string, args: Arguments): Proposal {
  checkPermission(grant, name, args);
  const run = resolveRun(sample, grant);
  if (run && run.status !== "active") throw new Refusal("This run is no longer active.");
  const step = run && currentStep(run, args.stepId);
  const expectedUpdatedAt = (step ?? sample).updatedAt;
  if (expectedUpdatedAt !== args.revision) throw new RevisionConflict();
  const path = samplePath(grant);
  const destination = sample.code + (run && step ? " · Run " + run.sequenceNo + " · " + step.title : " · " + sample.title);
  if (name === "append_note") {
    const body = String(args.body).trim();
    if (body.includes("![") || /<img\b/i.test(body)) throw new Refusal("Append plain note text without embedded images.");
    const changes = [{ field: "New note", before: "", after: body }];
    return run && step
      ? { destination, changes, path: "/api/run-step-comments", method: "POST", body: { scope: "individual", body,
        targets: [{ sampleId: sample.id, runId: run.id, stepId: step.id, expectedUpdatedAt }] } }
      : { destination, changes, path: path + "/records", method: "POST", body: { body, status: sample.status,
        location: sample.location ?? "", pinned: sample.pinned, expectedUpdatedAt } };
  }
  if (!["edit_step", "edit_sample", "change_status"].includes(name)) return deny();
  const fields: Record<string, string> = step ? stepFields(step)
    : { title: sample.title, location: sample.location ?? "", description: sample.description ?? "", status: sample.status };
  const labels = name === "change_status" ? { status: "Status" } : step ? stepLabels : sampleLabels;
  const patch: Record<string, string> = {};
  const changes: Difference[] = [];
  for (const [key, label] of Object.entries(labels)) {
    if (!Object.hasOwn(args, key)) continue;
    const after = String(args[key]).trim();
    if (key === "title" && !after) throw new Refusal("A name is required.");
    if (key === "status" && !(step ? stepStatuses.includes(after) : isSampleStatus(after))) return deny();
    if (step && !after && ((key === "toolName" && step.plannedToolName) || (key === "parametersText" && step.plannedParametersText)
      || (key === "commentsText" && step.plannedCommentsText))) throw new Refusal("Use the step editor to reset a planned field.");
    if (after === fields[key]) continue;
    changes.push({ field: label, before: fields[key], after });
    patch[key] = after;
  }
  if (!changes.length) throw new Refusal("No changes to save.");
  return run && step ? { destination, changes, method: "PATCH",
    path: path + "/runs/" + segment(run.id) + "/steps/" + segment(step.id),
    body: { ...fields, ...patch, expectedUpdatedAt } }
    : { destination, changes, method: "PATCH", path, body: { ...patch, expectedUpdatedAt } };
}

/** Verify only the intended change locally. A receipt never entitles the
 * caller to read other notes or the metadata used to match this write. */
export function savedAsRequested(sample: SampleDetail, grant: Grant, name: string, args: Arguments, receipt: Record<string, unknown>) {
  const run = resolveRun(sample, grant);
  const step = run && currentStep(run, args.stepId);
  if (name === "append_note") {
    const body = String(args.body).trim();
    if (step) return typeof receipt.operationGroupId === "string" && step.comments.some(c =>
      c.scope === "individual" && c.operationGroupId === receipt.operationGroupId && c.body === body);
    return typeof receipt.updatedAt === "string" && sample.events.some(e => e.sampleId === sample.id && e.createdAt === receipt.updatedAt
      && e.metadata.action === "sample_record" && !e.metadata.deletedAt && e.body === body);
  }
  const fields: Record<string, string> = step ? stepFields(step)
    : { title: sample.title, location: sample.location ?? "", description: sample.description ?? "", status: sample.status };
  return (step ?? sample).updatedAt !== args.revision && Object.entries(args).every(([key, value]) =>
    key === "target" || key === "stepId" || key === "revision" || fields[key] === String(value).trim());
}
