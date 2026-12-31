import { useMemo, useState } from "react";
import { PROCESSING_TASK_STATUSES, type ProcessingTask, type ProcessingTaskPage, type ProcessingTaskStatus } from "../../shared/types";
import type { StepLocation } from "../lib/processing-memory";
import { currentSteps, stepLabel } from "../lib/processing-review";
import type { RunGridColumn } from "../lib/runGrid";
import { ProcessingDialog } from "./ProcessingDialog";
import { StepStatusIcon } from "./StepStatusIcon";
import "../processing-tasks.css";

export type TaskFilter = ProcessingTaskStatus | "all";

export function TaskFilters({ value, counts, onChange }: {
  value: TaskFilter;
  counts?: ProcessingTaskPage["counts"];
  onChange: (value: TaskFilter) => void;
}) {
  return <div className="segmented-control task-filters" role="group" aria-label="Filter open tasks">
    {(["all", ...PROCESSING_TASK_STATUSES] as const).map(status =>
      <button type="button" key={status} className={value === status ? "selected" : ""}
        aria-pressed={value === status} onClick={() => onChange(status)}>
        {status === "all" ? "All open" : stepLabel[status]}
        <span>{counts ? status === "all" ? counts.blocked + counts.in_progress + counts.pending : counts[status] : "—"}</span>
      </button>)}
  </div>;
}

export function TaskContent({ task }: { task: ProcessingTask }) {
  return <>
    <span className={"task-status task-" + task.status}><StepStatusIcon status={task.status} />{stepLabel[task.status]}</span>
    <span className="task-sample"><strong>{task.sampleCode}</strong><small>{task.sampleTitle}</small></span>
    <span className="task-step">
      <strong>{task.title}</strong>
      <small>{task.entryKind === "metrology" && "Metrology · "}{task.runName} · run {task.sequenceNo}{task.toolName && " · " + task.toolName}</small>
    </span>
    <time dateTime={task.updatedAt} title={new Date(task.updatedAt).toLocaleString()}><span>Updated </span>{new Date(task.updatedAt).toLocaleDateString()}</time>
    <span className="task-arrow" aria-hidden="true">→</span>
  </>;
}

function workspaceTasks(columns: RunGridColumn[]) {
  const tasks: ProcessingTask[] = [];
  for (const {sample,run} of columns) {
    if (run?.status !== "active") continue;
    for (const step of currentSteps(run)) {
      if (step.status === "done" || step.status === "skipped") continue;
      tasks.push({ sampleId:sample.id, sampleCode:sample.code, sampleTitle:sample.title,
        runId:run.id, runName:run.templateName, sequenceNo:run.sequenceNo, stepId:step.id,
        title:step.title, toolName:step.toolName, status:step.status, entryKind:step.entryKind, updatedAt:step.updatedAt });
    }
  }
  return tasks.sort((a,b) => PROCESSING_TASK_STATUSES.indexOf(a.status) - PROCESSING_TASK_STATUSES.indexOf(b.status));
}

export function WorkspaceTasks({ columns, onClose, onReveal }: {
  columns: RunGridColumn[];
  onClose: () => void;
  onReveal: (target: StepLocation) => void;
}) {
  const tasks = useMemo(() => workspaceTasks(columns), [columns]);
  const [status, setStatus] = useState<TaskFilter>("all");
  const [query, setQuery] = useState("");
  const [limit, setLimit] = useState(25);
  const tokens = query.toLowerCase().split(/\s+/).filter(Boolean);
  const matching = tasks.filter(task => {
    const text = [task.sampleCode, task.sampleTitle, task.runName, task.title, task.toolName].join(" ").toLowerCase();
    return tokens.every(token => text.includes(token));
  });
  const counts = { blocked:0, in_progress:0, pending:0 };
  for (const task of matching) counts[task.status]++;
  const visible = matching.filter(task => status === "all" || task.status === status);
  return <ProcessingDialog title="Workspace tasks" onClose={onClose}
    description="Open steps in the active runs displayed here. Select a task to go to its record. Find all runs in Processing → Task overview.">
    <div className="processing-controls">
      <TaskFilters value={status} counts={counts} onChange={next => { setStatus(next); setLimit(25); }} />
      <input type="search" aria-label="Search workspace tasks" placeholder="Search sample, step or tool…" value={query}
        onChange={e => { setQuery(e.target.value); setLimit(25); }} />
    </div>
    <p className="review-context" role="status">{visible.length} {visible.length === 1 ? "task" : "tasks"} in this view</p>
    <div className="task-list">
      {visible.slice(0,limit).map(task => <button key={task.stepId} type="button" className="task-row"
        onClick={() => onReveal({sampleId:task.sampleId, stepId:task.stepId})}><TaskContent task={task} /></button>)}
    </div>
    {!visible.length && <p className="review-empty">{tasks.length ? "No matching tasks. Try All open or a different search." : "No open steps in these runs."}</p>}
    {visible.length > limit && <button type="button" className="button" onClick={() => setLimit(limit + 25)}>Show more tasks</button>}
  </ProcessingDialog>;
}
