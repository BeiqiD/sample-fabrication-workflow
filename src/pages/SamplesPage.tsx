import { useEffect, useRef, useState } from "react";
import { Link } from "react-router-dom";
import {
  SAMPLE_STATUSES,
  SAMPLE_STATUS_LABELS,
  type PaginationMeta,
  type SampleDirectoryFilterOptions,
  type SampleDirectorySort,
  type SampleStatus,
  type SampleSummary,
} from "../../shared/types";
import { EmptyState } from "../components/EmptyState";
import { ActionIcon } from "../components/ActionIcon";
import { PageHeading } from "../components/PageHeading";
import { SearchField } from "../components/SearchField";
import { PaginationControls } from "../components/PaginationControls";
import { ReadStatus } from "../components/ReadStatus";
import { StatusPill } from "../components/StatusPill";
import { api } from "../lib/api";
import { shouldAutoFocusPageField } from "../lib/page-load-autofocus";
import { useSampleDirectorySearch } from "../lib/use-sample-directory-search";
import { useSampleDirectoryLinks } from "../lib/sample-directory-navigation";
import { pageFromSearchParam, setPageParam } from "../lib/pagination";
import { preferredScrollBehavior } from "../lib/preferred-scroll-behavior";
import {
  activeSampleDirectorySettingCount,
  applySampleDirectorySettings,
  clearAllSampleDirectorySettings,
  clearSampleDirectoryFilters,
  clearSampleDirectorySetting,
  defaultSampleDirectorySort,
  hasExplicitSampleDirectorySort,
  SAMPLE_DIRECTORY_SORT_OPTIONS,
  sampleDirectorySettings,
  type SampleDirectorySettings,
} from "../lib/sample-directory";

const EMPTY_PAGINATION: PaginationMeta = { page: 1, pageSize: 50, total: 0, totalPages: 1 };
const EMPTY_FILTER_OPTIONS: SampleDirectoryFilterOptions = { locations: [], parents: [], workflows: [] };

function workflowStateText(sample: SampleSummary) {
  if (!sample.latestWorkflowName) return "No process run yet";
  if (sample.latestRunStatus === "active") return sample.currentStepTitle ? `Current step · ${sample.currentStepTitle}` : "Active process run";
  if (sample.latestRunStatus === "complete") return "Process run completed";
  if (sample.latestRunStatus === "cancelled") return "Latest process run cancelled";
  return "Latest process run superseded";
}

function sortLabel(sort: SampleDirectorySort) {
  return SAMPLE_DIRECTORY_SORT_OPTIONS.find((option) => option.value === sort)?.label ?? sort;
}

export function SamplesPage() {
  const { searchParams, setSearchParams, requestedQuery, field, clearSearch } = useSampleDirectorySearch();
  const requestedPage = pageFromSearchParam(searchParams.get("page"));
  const settings = sampleDirectorySettings(searchParams);
  const explicitSort = hasExplicitSampleDirectorySort(searchParams);
  const activeSettingCount = activeSampleDirectorySettingCount(searchParams);
  const hasFilters = Boolean(settings.status || settings.location || settings.parent || settings.workflow);
  const [samples, setSamples] = useState<SampleSummary[]>([]);
  const [pagination, setPagination] = useState<PaginationMeta>(EMPTY_PAGINATION);
  const [filterOptions, setFilterOptions] = useState<SampleDirectoryFilterOptions>(EMPTY_FILTER_OPTIONS);
  const [filterOptionsError, setFilterOptionsError] = useState(false);
  const [filterOptionsLoading, setFilterOptionsLoading] = useState(true);
  const [filterOptionsRefresh, setFilterOptionsRefresh] = useState(0);
  const [filtersOpen, setFiltersOpen] = useState(false);
  const filterTrigger = useRef<HTMLButtonElement>(null);
  const [draft, setDraft] = useState<SampleDirectorySettings>(settings);
  const readKey = JSON.stringify([requestedQuery, requestedPage, settings]);
  const [readState, setReadState] = useState({ key: readKey, loading: true, error: "" });
  const loading = readState.key !== readKey || readState.loading;
  const error = readState.key === readKey ? readState.error : "";
  const [refresh, setRefresh] = useState(0);
  const directory = useSampleDirectoryLinks("/samples", !loading && !error);

  useEffect(() => {
    const controller = new AbortController();
    setFilterOptionsLoading(true);
    setFilterOptionsError(false);
    api.listSampleDirectoryOptions(controller.signal).then((result) => {
      if (controller.signal.aborted) return;
      setFilterOptions(result);
      setFilterOptionsError(false);
    }).catch((error: Error) => {
      if (!controller.signal.aborted && error.name !== "AbortError") setFilterOptionsError(true);
    }).finally(() => {
      if (!controller.signal.aborted) setFilterOptionsLoading(false);
    });
    return () => controller.abort();
  }, [filterOptionsRefresh]);

  useEffect(() => {
    const controller = new AbortController();
    setReadState({ key: readKey, loading: true, error: "" });
    api.listSamples({
      query: requestedQuery,
      page: requestedPage,
      pageSize: 50,
      sampleStatus: settings.status || undefined,
      location: settings.location,
      parent: settings.parent,
      workflow: settings.workflow,
      sort: settings.sort,
      signal: controller.signal,
    }).then((result) => {
      if (controller.signal.aborted) return;
      if (requestedPage > result.pagination.totalPages) {
        setSearchParams((current) => setPageParam(current, "page", result.pagination.totalPages), { replace: true });
        return;
      }
      setSamples(result.samples);
      setPagination(result.pagination);
      setReadState({ key: readKey, loading: false, error: "" });
    }).catch((error: Error) => {
      if (!controller.signal.aborted && error.name !== "AbortError") {
        setReadState({ key: readKey, loading: false, error: error.message });
      }
    });
    return () => controller.abort();
  }, [
    requestedPage,
    requestedQuery,
    readKey,
    refresh,
    setSearchParams,
    settings.location,
    settings.parent,
    settings.sort,
    settings.status,
    settings.workflow,
  ]);

  function changePage(page: number) {
    setSearchParams(setPageParam(searchParams, "page", page));
    window.scrollTo({ top: 0, behavior: preferredScrollBehavior() });
  }

  function toggleFilters() {
    if (!filtersOpen) setDraft(settings);
    setFiltersOpen((open) => !open);
  }

  function closeFilters() {
    setFiltersOpen(false);
    filterTrigger.current?.focus();
  }

  function applyFilters() {
    setSearchParams(applySampleDirectorySettings(searchParams, draft), { replace: true });
    closeFilters();
  }

  function removeSetting(key: "status" | "location" | "parent" | "process" | "sort") {
    setSearchParams(clearSampleDirectorySetting(searchParams, key), { replace: true });
    closeFilters();
  }

  function clearSettings() {
    setSearchParams(clearAllSampleDirectorySettings(searchParams), { replace: true });
    closeFilters();
  }

  function clearFilters() {
    setSearchParams(clearSampleDirectoryFilters(searchParams), { replace: true });
    closeFilters();
  }

  function resetDraft() {
    setDraft({
      status: "",
      location: "",
      parent: "",
      workflow: "",
      sort: defaultSampleDirectorySort(Boolean(requestedQuery.trim())),
    });
  }

  const activeChips: Array<{ key: "status" | "location" | "parent" | "process" | "sort"; label: string }> = [];
  if (settings.status) activeChips.push({ key: "status", label: `Status · ${SAMPLE_STATUS_LABELS[settings.status]}` });
  if (settings.location) activeChips.push({ key: "location", label: `Location · ${settings.location}` });
  if (settings.parent) activeChips.push({ key: "parent", label: `Parent · ${settings.parent}` });
  if (settings.workflow) activeChips.push({ key: "process", label: `Process · ${settings.workflow}` });
  if (explicitSort) activeChips.push({ key: "sort", label: sortLabel(settings.sort) });

  const firstSample = !loading && !error && !samples.length && !requestedQuery && !hasFilters;
  const newSample = <Link className="button primary core-toolbar-action core-toolbar-icon" to="/samples/new" state={directory.origin} aria-label="New sample" title="New sample">
    <ActionIcon name="plus" /><span className="core-action-label">New sample</span>
  </Link>;

  return <div className="page samples-page">
    <PageHeading title="Samples" description="Find a sample by code, name, process, or location." actions={!firstSample && newSample} />
    <SearchField className="sample-directory-search" autoFocus={shouldAutoFocusPageField() && !directory.restoring} {...field} placeholder="Search samples…" />
    <div className="sample-directory-toolbar">
      <p aria-live="polite" aria-atomic="true" aria-busy={loading}>{loading ? "Samples" : error ? "Results unavailable" : <><strong>{pagination.total}</strong> {pagination.total === 1 ? "sample" : "samples"}</>}</p>
      <button
        ref={filterTrigger}
        type="button"
        className={`button compact-button sample-filter-trigger${filtersOpen ? " selected" : ""}`}
        aria-expanded={filtersOpen}
        aria-controls="sample-filter-panel"
        onClick={toggleFilters}
      >
        Filter &amp; sort
        {activeSettingCount > 0 && <span className="sample-filter-count">{activeSettingCount}</span>}
        <span aria-hidden="true">▾</span>
      </button>
    </div>
    {filtersOpen && <form id="sample-filter-panel" className="card sample-filter-panel"
      onKeyDown={(event) => {
        if (event.key === "Escape" && !event.nativeEvent.isComposing && !event.defaultPrevented) {
          event.preventDefault();
          closeFilters();
        }
      }}
      onSubmit={(event) => { event.preventDefault(); applyFilters(); }}>
      <section>
        <div className="sample-filter-section-heading">
          <p className="card-label">Filter</p>
          <p className="card-meta">Narrow the current search without changing how matching works.</p>
        </div>
        <div className="sample-filter-grid">
          <label className="sample-filter-field">
            <span>Status</span>
            <select value={draft.status} onChange={(event) => setDraft((current) => ({ ...current, status: event.target.value as SampleStatus | "" }))}>
              <option value="">Any status</option>
              {SAMPLE_STATUSES.map((status) => <option value={status} key={status}>{SAMPLE_STATUS_LABELS[status]}</option>)}
            </select>
          </label>
          <label className="sample-filter-field">
            <span>Location</span>
            <input list="sample-location-options" value={draft.location} onChange={(event) => setDraft((current) => ({ ...current, location: event.target.value }))} placeholder="Any location" />
            <datalist id="sample-location-options">{filterOptions.locations.map((location) => <option value={location} key={location} />)}</datalist>
          </label>
          <label className="sample-filter-field">
            <span>Parent</span>
            <input list="sample-parent-options" value={draft.parent} onChange={(event) => setDraft((current) => ({ ...current, parent: event.target.value }))} placeholder="Any parent sample" />
            <datalist id="sample-parent-options">{filterOptions.parents.map((parent) => <option value={parent.code} key={parent.id}>{parent.title}</option>)}</datalist>
          </label>
          <label className="sample-filter-field">
            <span>Latest process</span>
            <input list="sample-process-options" value={draft.workflow} onChange={(event) => setDraft((current) => ({ ...current, workflow: event.target.value }))} placeholder="Any process" />
            <datalist id="sample-process-options">{filterOptions.workflows.map((workflow) => <option value={workflow} key={workflow} />)}</datalist>
          </label>
        </div>
        {filterOptionsLoading && <p className="card-meta" role="status">Loading filter suggestions…</p>}
        {filterOptionsError && <div className="sample-filter-options-error" role="status"><p>Suggestions are unavailable, but typed filters still work.</p><button type="button" className="text-button" onClick={() => setFilterOptionsRefresh((value) => value + 1)}>Retry suggestions</button></div>}
      </section>
      <section>
        <div className="sample-filter-section-heading">
          <p className="card-label">Sort</p>
          <p className="card-meta">Choose which matching samples should appear first.</p>
        </div>
        <label className="sample-filter-field sample-sort-field">
          <span>Sort by</span>
          <select value={draft.sort} onChange={(event) => setDraft((current) => ({ ...current, sort: event.target.value as SampleDirectorySort }))}>
            {SAMPLE_DIRECTORY_SORT_OPTIONS.filter((option) => requestedQuery.trim() || option.value !== "relevance").map((option) =>
              <option value={option.value} key={option.value}>{option.label}</option>)}
          </select>
        </label>
      </section>
      <div className="sample-filter-actions">
        <button type="button" className="text-button" onClick={resetDraft}>Reset</button>
        <button type="submit" className="button primary compact-button">Apply</button>
      </div>
    </form>}
    {activeChips.length > 0 && <div className="sample-filter-summary" role="group" aria-label="Active sample filters and sorting">
      <div>{activeChips.map((chip) => <button type="button" key={chip.key} onClick={() => removeSetting(chip.key)}
        aria-label={`Remove ${chip.label}`} title={chip.label}>
        <span className="sample-filter-value">{chip.label}</span><span aria-hidden="true">×</span>
      </button>)}</div>
      {activeChips.length > 1 && (samples.length > 0 || error) && <button type="button" className="text-button" onClick={clearSettings}>
        {explicitSort ? "Reset filters & sort" : "Reset filters"}
      </button>}
    </div>}
    <ReadStatus loading={loading} error={error} loadingMessage="Loading samples…" errorTitle="Samples could not be loaded" retryLabel="Retry samples" onRetry={() => setRefresh((value) => value + 1)} density="compact" />
    {!loading && !error && (samples.length ? <div className="sample-directory">
      <div className="sample-directory-head" aria-hidden="true"><span>Sample</span><span>Status / location</span><span>Latest process run</span><span>Updated</span></div>
      {samples.map((sample) => <Link to={`/samples/${sample.id}`} {...directory.rowProps(sample.id)} className="sample-directory-row" key={sample.id}>
        <div className="sample-directory-identity">
          <div className="sample-identity"><span className="sample-code">{sample.code}</span>{sample.pinned && <span className="sample-pinned">Pinned</span>}</div>
          <strong className="directory-sample-name" title={sample.title}>{sample.title}</strong>
          {sample.parentId && <small>Child sample</small>}
        </div>
        <div className="sample-directory-state">
          <StatusPill status={sample.status} />
          <span className="directory-location" title={sample.location || undefined}>{sample.location || "No location"}</span>
        </div>
        <div className="sample-directory-workflow">
          {sample.latestWorkflowName && <strong>{sample.latestWorkflowName}{sample.latestWorkflowVersion != null ? ` · v${sample.latestWorkflowVersion}` : ""}</strong>}
          <small>{workflowStateText(sample)}</small>
        </div>
        <time dateTime={sample.updatedAt}>{new Date(sample.updatedAt).toLocaleDateString()}</time>
      </Link>)}
    </div> : firstSample ? <EmptyState title="No samples yet" actions={newSample}>
      Create your first sample to track its location, notes, and processing history.
    </EmptyState> : <EmptyState title="No matching samples" actions={<>
      {hasFilters && <button className="button core-toolbar-action" type="button" onClick={clearFilters}>Clear filters</button>}
      {requestedQuery && <button className="button core-toolbar-action" type="button" onClick={clearSearch}>Clear search</button>}
    </>}>
      {hasFilters && requestedQuery ? "Clear the filters to search all samples, or keep the filters and try a different term."
        : hasFilters ? "Clear the filters to see all samples in the same order." : "Try a different sample code, name, process, or location."}
    </EmptyState>)}
    {!loading && !error && <PaginationControls pagination={pagination} label="Sample pages" disabled={loading} onPageChange={changePage} />}
  </div>;
}
