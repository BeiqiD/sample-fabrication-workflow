import { useEffect, useRef, useState } from "react";
import { Link, useSearchParams } from "react-router-dom";
import { ProcessingTasksPage } from "./ProcessingTasksPage";
import type { PaginationMeta, SampleListFacets, SampleRun, SampleSummary } from "../../shared/types";
import { EmptyState } from "../components/EmptyState";
import { ContinueProcessing } from "../components/ContinueProcessing";
import { DraftOptions } from "../components/NoteRecovery";
import { ActionIcon } from "../components/ActionIcon";
import { PageHeading } from "../components/PageHeading";
import { SearchField } from "../components/SearchField";
import { PaginationControls } from "../components/PaginationControls";
import { ReadStatus } from "../components/ReadStatus";
import { SampleStateThumbnail } from "../components/SampleStateThumbnail";
import { api } from "../lib/api";
import { useSampleDirectorySearch } from "../lib/use-sample-directory-search";
import { useSampleDirectoryLinks } from "../lib/sample-directory-navigation";
import { pageFromSearchParam, setPageParam } from "../lib/pagination";
import { preferredScrollBehavior } from "../lib/preferred-scroll-behavior";

type ProcessingFilter = "active" | "complete" | "cancelled" | "all";

const filters: Array<{ value: ProcessingFilter; label: string }> = [
  { value: "active", label: "Active" },
  { value: "complete", label: "Completed" },
  { value: "cancelled", label: "Cancelled" },
  { value: "all", label: "All" },
];
const EMPTY_PAGINATION: PaginationMeta = { page: 1, pageSize: 50, total: 0, totalPages: 1 };

function isProcessingFilter(value: string | null): value is ProcessingFilter {
  return value === "active" || value === "complete" || value === "cancelled" || value === "all";
}

function runStatusLabel(status: SampleRun["status"] | null) {
  if (!status) return "Ready to start";
  if (status === "complete") return "Completed";
  if (status === "cancelled") return "Cancelled";
  if (status === "superseded") return "Superseded";
  return "Active";
}

function nextActionLabel(sample: Pick<SampleSummary, "latestRunStatus" | "currentStepTitle">) {
  if (!sample.latestRunStatus) return "Open to start the first process";
  if (sample.latestRunStatus === "complete") return "View completed results";
  if (sample.latestRunStatus === "cancelled" || sample.latestRunStatus === "superseded") return "Review history or choose a new process";
  return sample.currentStepTitle ? `Next · ${sample.currentStepTitle}` : "Review active process";
}

export function ProcessingPage() {
  const [searchParams] = useSearchParams();
  return searchParams.get("view") === "tasks" ? <ProcessingTasksPage /> : <ProcessingDirectory />;
}

function ProcessingDirectory() {
  const { searchParams, setSearchParams, requestedQuery, field, clearSearch } = useSampleDirectorySearch();
  const requestedFilter = searchParams.get("status");
  const filter: ProcessingFilter = isProcessingFilter(requestedFilter) ? requestedFilter : "active";
  const requestedPage = pageFromSearchParam(searchParams.get("page"));
  const readKey = JSON.stringify([filter, requestedPage, requestedQuery]);
  const [samples, setSamples] = useState<SampleSummary[]>([]);
  const [pagination, setPagination] = useState<PaginationMeta>(EMPTY_PAGINATION);
  const [counts, setCounts] = useState<SampleListFacets>();
  const allFilter = useRef<HTMLButtonElement>(null);
  const [readState, setReadState] = useState({ key: readKey, loading: true, error: "" });
  const [retry, setRetry] = useState(0);
  const loading = readState.key !== readKey || readState.loading;
  const error = readState.key === readKey ? readState.error : "";
  const hasResults = !loading && !error;
  const directory = useSampleDirectoryLinks("/processing", hasResults);

  useEffect(() => {
    const controller = new AbortController();
    setReadState({ key: readKey, loading: true, error: "" });
    api.listSamples({
      query: requestedQuery,
      page: requestedPage,
      pageSize: 50,
      view: "processing",
      status: filter,
      signal: controller.signal,
    }).then((result) => {
      if (controller.signal.aborted) return;
      if (requestedPage > result.pagination.totalPages) {
        setSearchParams((current) => setPageParam(current, "page", result.pagination.totalPages), { replace: true });
        return;
      }
      setSamples(result.samples);
      setPagination(result.pagination);
      setCounts(result.facets);
      setReadState({ key: readKey, loading: false, error: "" });
    }).catch((error: Error) => {
      if (!controller.signal.aborted && error.name !== "AbortError") {
        setReadState({ key: readKey, loading: false, error: error.message });
      }
    });
    return () => controller.abort();
  }, [filter, requestedPage, requestedQuery, readKey, retry, setSearchParams]);

  function selectFilter(nextFilter: ProcessingFilter) {
    const next = new URLSearchParams(searchParams);
    if (nextFilter === "active") next.delete("status"); else next.set("status", nextFilter);
    next.delete("page");
    setSearchParams(next, { replace: true });
  }

  function changePage(page: number) {
    setSearchParams(setPageParam(searchParams, "page", page));
    window.scrollTo({ top: 0, behavior: preferredScrollBehavior() });
  }

  const taskParams = new URLSearchParams(searchParams);
  taskParams.set("view", "tasks");
  const firstSample = hasResults && !samples.length && !requestedQuery && counts?.all === 0;
  const newSample = <Link className="button primary core-toolbar-action core-toolbar-icon" to="/samples/new" state={directory.origin} aria-label="New sample" title="New sample">
    <ActionIcon name="plus" /><span className="core-action-label">New sample</span>
  </Link>;

  function emptyResults() {
    const title = filter === "active" ? "No active processing" : filter === "all" ? "No process runs"
      : `No ${filter === "complete" ? "completed" : filter} process runs`;
    if (firstSample) return <EmptyState title={filter === "active" ? "Start with a sample" : title} actions={newSample}>
      Create a sample to start a process and track each step.
    </EmptyState>;

    if (filter !== "all" && counts && counts.all > 0) {
      const status = filters.find(({ value }) => value === filter)?.label;
      return <EmptyState title={requestedQuery ? `No matches in ${status}` : title} actions={
        <button type="button" className="button core-toolbar-action" onClick={() => {
          selectFilter("all");
          allFilter.current?.focus();
        }}>{requestedQuery ? "Show all matches" : "Show all statuses"}</button>
      }>
        {requestedQuery
          ? `${counts.all} ${counts.all === 1 ? "sample matches" : "samples match"} your search across all statuses.`
          : `${counts.all} ${counts.all === 1 ? "sample is" : "samples are"} available under All.`}
      </EmptyState>;
    }
    return requestedQuery ? <EmptyState title="No matching samples" actions={
      <button type="button" className="button core-toolbar-action" onClick={clearSearch}>Clear search</button>
    }>Try a different sample code, name, process template, or location.</EmptyState>
      : <EmptyState title={title}>Choose another status to inspect other runs.</EmptyState>;
  }

  return <div className="page processing-page">
    <PageHeading title="Processing" description="Start a process, continue a run, or review past results." actions={!firstSample && <>
      {newSample}
      <Link className="button core-toolbar-action core-toolbar-icon" to="/samples" aria-label="All samples" title="All samples"><ActionIcon name="open" /><span className="core-action-label">All samples</span></Link>
    </>} />
    <ContinueProcessing origin={directory.origin} samples={hasResults ? samples : []} />
    <div className="processing-shortcuts">
      <DraftOptions />
      <Link className="button compact-button" to={{pathname:"/processing", search:taskParams.toString()}}>
        <ActionIcon name="actions" />Task overview
      </Link>
    </div>
    <div className="processing-controls">
      <div className="segmented-control" role="group" aria-label="Filter processing runs">
        {filters.map(({ value, label }) => <button type="button" ref={value === "all" ? allFilter : undefined} className={filter === value ? "selected" : ""} aria-pressed={filter === value} key={value} onClick={() => selectFilter(value)}>{label}<span>{hasResults && counts ? counts[value] : "—"}</span></button>)}
      </div>
      <SearchField className="compact-search" {...field} placeholder="Search processing…" />
    </div>
    <ReadStatus loading={loading} error={error} loadingMessage="Loading processing…" errorTitle="Could not load processing" onRetry={() => setRetry((value) => value + 1)} />
    <p className="visually-hidden" role="status" aria-atomic="true">
      {hasResults && (pagination.total === 1 ? "1 sample" : `${pagination.total} samples`)}
      {hasResults && !pagination.total && filter !== "all" && !!counts?.all && ` · ${counts.all} under All`}
    </p>
    {hasResults && (samples.length ? <div className="processing-list">
      {samples.map((sample) => <Link to={`/processing/${sample.id}`} {...directory.rowProps(sample.id)} className="processing-row" key={sample.id}>
        <SampleStateThumbnail sample={sample} />
        <div className="processing-sample">
          <strong className="sample-code">{sample.code}</strong>
          <span className="directory-sample-name" title={sample.title}>{sample.title}</span>
          <small className="directory-location" title={sample.location || undefined}>{sample.location || "No location"}</small>
        </div>
        <div className="processing-workflow"><small>Process template</small><strong>{sample.latestWorkflowName ? `${sample.latestWorkflowName}${sample.latestWorkflowVersion != null ? ` · v${sample.latestWorkflowVersion}` : ""}` : "No process run yet"}</strong><span>{nextActionLabel(sample)}</span></div>
        <div className="processing-row-side"><span className={`run-status run-status-${sample.latestRunStatus || "ready"}`}>{runStatusLabel(sample.latestRunStatus)}</span><time dateTime={sample.updatedAt}>{new Date(sample.updatedAt).toLocaleDateString()}</time></div>
      </Link>)}
    </div> : emptyResults())}
    {hasResults && <PaginationControls pagination={pagination} label="Processing pages" onPageChange={changePage} />}
  </div>;
}
