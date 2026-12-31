import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { PROCESSING_TASK_STATUSES, type ProcessingTaskPage } from "../../shared/types";
import { ActionIcon } from "../components/ActionIcon";
import { EmptyState } from "../components/EmptyState";
import { PageHeading } from "../components/PageHeading";
import { PaginationControls } from "../components/PaginationControls";
import { ReadStatus } from "../components/ReadStatus";
import { SearchField } from "../components/SearchField";
import { TaskContent, TaskFilters, type TaskFilter } from "../components/ProcessingTasks";
import { api } from "../lib/api";
import { pageFromSearchParam, setPageParam } from "../lib/pagination";
import { preferredScrollBehavior } from "../lib/preferred-scroll-behavior";
import { stepPath } from "../lib/processing-memory";
import { useSampleDirectoryLinks } from "../lib/sample-directory-navigation";
import { useSampleDirectorySearch } from "../lib/use-sample-directory-search";

export function ProcessingTasksPage() {
  const { searchParams, setSearchParams, requestedQuery, field, clearSearch } = useSampleDirectorySearch("taskQ", "taskPage");
  const status = PROCESSING_TASK_STATUSES.find(s => s === searchParams.get("taskStatus")) ?? "all";
  const page = pageFromSearchParam(searchParams.get("taskPage"));
  const [retry, setRetry] = useState(0);
  const key = JSON.stringify([status, page, requestedQuery, retry]);
  const [response, setResponse] = useState<{ key: string; data?: ProcessingTaskPage; error?: string }>();
  const current = response?.key === key ? response : null;
  const data = current?.data;
  const directory = useSampleDirectoryLinks("/processing", !!data);
  const listQuery = new URLSearchParams(searchParams);
  for (const name of ["view", "taskQ", "taskPage", "taskStatus"]) listQuery.delete(name);

  useEffect(() => {
    const controller = new AbortController();
    api.processingTasks({ query:requestedQuery, status, page, signal:controller.signal }).then(result => {
      if (controller.signal.aborted) return;
      if (page > result.pagination.totalPages) {
        setSearchParams(previous => setPageParam(previous, "taskPage", result.pagination.totalPages), { replace:true });
        return;
      }
      setResponse({ key, data:result });
    }).catch(problem => {
      if (!controller.signal.aborted) setResponse({ key, error: problem instanceof Error ? problem.message : "Request failed" });
    });
    return () => controller.abort();
  }, [status, page, requestedQuery, key, setSearchParams]);

  function changeFilter(nextStatus: TaskFilter) {
    const next = new URLSearchParams(searchParams);
    if (nextStatus === "all") next.delete("taskStatus"); else next.set("taskStatus", nextStatus);
    next.delete("taskPage");
    setSearchParams(next, { replace:true });
  }
  function changePage(next: number) {
    setSearchParams(setPageParam(searchParams, "taskPage", next));
    window.scrollTo({ top:0, behavior:preferredScrollBehavior() });
  }
  const refresh = () => setRetry(value => value + 1);
  const count = data?.pagination.total;
  return <div className="page processing-page processing-tasks-page">
    <Link className="back-link" to={{pathname:"/processing", search:listQuery.toString()}}>← Processing</Link>
    <PageHeading title="Task overview" description="Open steps across all active process and metrology runs. Blocked steps appear first."
      actions={<button type="button" className="button core-toolbar-action core-toolbar-icon" onClick={refresh}
        disabled={!current} aria-label="Refresh tasks" title="Refresh tasks"><ActionIcon name="refresh" /><span className="core-action-label">Refresh</span></button>} />
    <div className="processing-controls">
      <TaskFilters value={status} counts={data?.counts} onChange={changeFilter} />
      <SearchField className="compact-search" {...field} label="Search tasks" maxLength={160} placeholder="Search sample, step or tool…" />
    </div>
    <ReadStatus loading={!current} error={current?.error} onRetry={refresh} loadingMessage="Loading tasks…" errorTitle="Could not load tasks" />
    <p className="visually-hidden" role="status">{count !== undefined && (count === 1 ? "1 task" : count + " tasks")}</p>
    {data && (data.tasks.length ? <>
      <div className="task-list">
        {data.tasks.map(task => <Link key={task.stepId} className="task-row" to={stepPath(task.sampleId, task.runId, task.stepId)}
          {...directory.rowProps(task.stepId)} state={{...directory.origin,taskId:task.stepId}}><TaskContent task={task} /></Link>)}
      </div>
      <PaginationControls label="Task pages" pagination={data.pagination} onPageChange={changePage} />
    </> : <EmptyState title={requestedQuery || status !== "all" ? "No matching tasks" : "No open tasks"}
      actions={<>
        {requestedQuery && <button className="button" type="button" onClick={clearSearch}>Clear search</button>}
        {status !== "all" && <button className="button" type="button" onClick={() => changeFilter("all")}>Show all open steps</button>}
      </>}>
      {requestedQuery || status !== "all" ? "Try another filter or a different search." : "No pending, in-progress or blocked steps in active runs."}
    </EmptyState>)}
  </div>;
}
