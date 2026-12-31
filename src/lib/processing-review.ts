import type { RunStep, SampleRun, StepStatus } from "../../shared/types";
import type { RunGridColumn } from "./runGrid";

export const stepLabel: Record<StepStatus, string> = {
  blocked: "Blocked", in_progress: "In progress", pending: "Pending", done: "Done", skipped: "Skipped",
};

export function currentSteps(run: SampleRun | null): RunStep[] {
  return run ? run.steps.filter(step => step.planStatus === "current").sort((a, b) => a.position - b.position) : [];
}

export function savedComments(step: RunStep) {
  return step.comments.filter(comment => !comment.status || comment.status === "ready");
}

export function checkLabel(step: RunStep) {
  const check = step.stateVerification;
  if (!check) return "";
  return (check.status === "stale" ? "Stale · " : "") + (check.result === "matched" ? "Matched" : "Mismatch")
    + (check.note ? " · " + check.note : "");
}

// An ad hoc insertion or a repeated measurement may happen to be in the
// same row as a different operation. Never pair them by title or position.
function templateKey(run: SampleRun, step: RunStep) {
  if (step.origin !== "template") return null;
  const family = [run.recipeFamilyId, run.runKind, step.entryKind];
  if (step.logicalStepKey) return JSON.stringify([...family, "logical", step.logicalStepKey]);
  if (step.templateStepId && run.templateVersionId) {
    return JSON.stringify([...family, "version", run.templateVersionId, step.templateStepId]);
  }
  return null;
}

interface FieldSpec {
  label: string;
  read: (s: RunStep) => string | null;
  plan?: (s: RunStep) => string | null;
}

const fields: FieldSpec[] = [
  { label: "Status", read: s => stepLabel[s.status] },
  { label: "Section", read: s => s.sectionName },
  { label: "Step", read: s => s.title, plan: s => s.plannedTitle },
  { label: "Tool", read: s => s.toolName, plan: s => s.plannedToolName },
  { label: "Parameters", read: s => s.parametersText, plan: s => s.plannedParametersText },
  { label: "Instructions / results", read: s => s.commentsText, plan: s => s.plannedCommentsText },
  { label: "Notes", read: s => s.notes },
  { label: "Deviation", read: s => s.deviationNote },
  { label: "State check", read: checkLabel },
  { label: "Comments", read: s => savedComments(s).map(c => {
    const images = c.images?.filter(i => i.status === "ready").length || (!c.submissionId && (c.assetKey || c.assetUrl) ? 1 : 0);
    const attachments = c.attachments?.filter(a => a.status === "ready").length ?? 0;
    return [c.scope === "common" ? "Common" : "Individual", c.body,
      images ? images + " photo(s)" : "", attachments ? attachments + " attachment(s)" : ""].filter(Boolean).join(" · ");
  }).join("\n") },
  { label: "Plan diagrams", read: s => String(s.plannedImageKeys.length + (s.plannedImages?.length ?? 0) || "") },
  { label: "Run diagrams", read: s => String(s.executionImageKeys.length + (s.executionImages?.length ?? 0) || "") },
];

function comparisonFields(steps: Array<RunStep | null>) {
  const single = steps.length === 1;
  return fields.flatMap(field => {
    const values = steps.map(step => {
      if (!step) return null;
      const value = field.read(step)?.trim() ?? "";
      const plan = field.plan && step.origin === "template" ? field.plan(step)?.trim() ?? "" : null;
      return { value, plan, modified: (plan !== null && plan !== value) || (field.label === "Deviation" && !!value) };
    });
    if (!values.some(v => v && (v.value || v.plan))) return [];
    const different = values.some(v => v?.modified) || (!single && values.some(v =>
      v?.value !== values[0]?.value || v?.plan !== values[0]?.plan));
    return [{ label: field.label, different, values }];
  });
}

export function compareRuns(columns: RunGridColumn[]) {
  const ambiguous = new Set<string>();
  const inputs = columns.map(({ run }) => {
    const seen = new Set<string>();
    return currentSteps(run).map(step => {
      const key = templateKey(run!, step);
      if (key && seen.has(key)) ambiguous.add(key);
      if (key) seen.add(key);
      return { step, key };
    });
  });
  const groups = new Map<string, Array<RunStep | null>>();
  inputs.forEach((items, index) => items.forEach(({ step, key }) => {
    const stable = key && !ambiguous.has(key) ? key : JSON.stringify([index, step.id]);
    const group = groups.get(stable) ?? Array<RunStep | null>(columns.length).fill(null);
    group[index] = step;
    groups.set(stable, group);
  }));
  return Array.from(groups, ([key, steps]) => {
    const first = steps.find((s): s is RunStep => !!s)!;
    const missing = steps.includes(null);
    const unplanned = first.origin === "ad_hoc";
    const values = comparisonFields(steps);
    return { key, steps, title: first.title, missing, unplanned, values,
      different: missing || unplanned || values.some(v => v.different) };
  });
}
