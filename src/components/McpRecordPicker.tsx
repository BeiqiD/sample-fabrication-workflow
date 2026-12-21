import { useEffect, useRef, useState } from "react";
import type { SampleDetail, SampleListResponse } from "../../shared/types";
import { api } from "../lib/api";
import type { Grant, Permission } from "../lib/mcp-records";

export interface Selection extends Grant {
  localLabel: string;
  active: boolean;
}

export function McpRecordPicker({ grants, onChange }: { grants: Selection[]; onChange(next: Selection[]): void }) {
  const [query, setQuery] = useState("");
  const [results, setResults] = useState<SampleListResponse>();
  const [sample, setSample] = useState<SampleDetail>();
  const [record, setRecord] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const request = useRef<AbortController | null>(null);
  useEffect(() => () => request.current?.abort(), []);
  function reset() {
    request.current?.abort();
    setBusy(false);
    setError("");
    setResults(undefined);
    setSample(undefined);
    setRecord("");
  }
  async function load(page: number, sampleId?: string) {
    request.current?.abort();
    const current = request.current = new AbortController();
    const { signal } = current;
    setBusy(true);
    setSample(undefined);
    setRecord("");
    setError("");
    try {
      if (sampleId) {
        const detail = await api.getSample(sampleId, signal);
        if (!signal.aborted && detail.id === sampleId) setSample(detail);
      } else {
        const list = await api.listSamples({ query, page, pageSize: 5, signal });
        if (!signal.aborted) setResults(list);
      }
    } catch {
      if (!signal.aborted) setError("Could not load records. Check access and try again.");
    } finally { if (!signal.aborted) setBusy(false); }
  }

  const run = sample?.runs.find(r => "run:" + r.id === record);
  const canAdd = sample && (record === "sample" || run) && grants.length < 12 &&
    !grants.some(g => g.sampleId === sample.id && g.runId === run?.id);
  function add() {
    if (!canAdd || !sample) return;
    const label = run ? "Run " + run.sequenceNo + " · " + run.templateName + " v" + run.templateVersion : sample.code + " · " + sample.title;
    onChange([...grants, { permissions: [], sampleId: sample.id, runId: run?.id, label,
      localLabel: run ? sample.code + " · " + label : label, active: !run || run.status === "active" }]);
    setRecord("");
  }
  const pagination = results?.pagination;
  return <div className="mcp-stack">
    <form className="mcp-row" onSubmit={e => { e.preventDefault(); void load(1); }}>
      <label className="mcp-input">Find a sample
        <input type="search" placeholder="Sample code or name" maxLength={200} value={query} onChange={e => {
          reset();
          setQuery(e.target.value);
        }} />
      </label>
      <button className="button" type="submit" disabled={busy}>Search</button>
    </form>
    {error && <p role="alert">{error}</p>}
    {busy && <p role="status">Loading records…</p>}
    {results && !sample && !busy && <>
      {results.samples.length === 0 ? <p role="status">No matching samples.</p> :
        <ul className="mcp-results">{results.samples.map(s => <li key={s.id}>
          <button type="button" onClick={() => void load(1, s.id)}>
            <strong>{s.code}</strong> · {s.title} <span aria-hidden="true">→</span>
          </button></li>)}</ul>}
      {pagination && pagination.totalPages > 1 && <div className="mcp-row">
        <button className="text-button" disabled={pagination.page <= 1} onClick={() => void load(pagination.page - 1)}>Previous</button>
        <span>Page {pagination.page} of {pagination.totalPages}</span>
        <button className="text-button" disabled={pagination.page >= pagination.totalPages}
          onClick={() => void load(pagination.page + 1)}>Next</button>
      </div>}
    </>}
    {sample && <div className="mcp-stack">
      <div className="mcp-between"><strong>{sample.code} · {sample.title}</strong>
        <button type="button" className="text-button" onClick={() => { setSample(undefined); setRecord(""); }}>Back to results</button></div>
      <div className="mcp-row">
        <label className="mcp-input">Record to share
          <select value={record} onChange={e => setRecord(e.target.value)}>
            <option value="">Choose a sample or one run</option>
            <option value="sample">Sample details only</option>
            {sample.runs.map(r => <option key={r.id} value={"run:" + r.id}>
              Run {r.sequenceNo} · {r.templateName} v{r.templateVersion} · {r.status}
            </option>)}
          </select>
        </label>
        <button type="button" className="button" disabled={!canAdd} onClick={add}>Add record</button>
      </div>
      {record && !canAdd && <p role="status">{grants.length === 12 ? "Up to 12 records per session." : "This record is already selected."}</p>}
    </div>}
    {grants.map((grant, index) => {
      const options: [Permission, string][] = [["notes", grant.runId ? "Read individual comments and execution notes" : "Read sample notes"]];
      if (grant.active) options.push(["append", grant.runId ? "Add individual comments" : "Add sample notes"],
        ["edit", grant.runId ? "Edit step fields" : "Edit name, description and location"],
        ["status", grant.runId ? "Propose step status" : "Propose sample status"]);
      return <fieldset className="mcp-grant" key={index}>
        <legend>{index + 1}. {grant.localLabel}</legend>
        <p className="muted">{grant.runId
          ? "Shares this run and current step fields, including parameters and deviations. Excludes other runs and sample details."
          : "Shares code, name, description, location and status. Excludes all runs."}</p>
        {!grant.active && <p className="muted">Inactive runs are read-only.</p>}
        <div className="mcp-options">{options.map(([key, label]) =>
          <label key={key}><input type="checkbox" checked={grant.permissions.includes(key)} onChange={e => {
            const permissions = e.target.checked ? [...grant.permissions, key] : grant.permissions.filter(p => p !== key);
            onChange(grants.map((g, i) => i === index ? { ...g, permissions } : g));
          }} />{label}</label>)}</div>
        {grant.runId && grant.permissions.includes("edit") && grant.permissions.includes("notes") &&
          <p className="muted">Step edits include execution notes. Saved individual comments cannot be edited.</p>}
        <button className="text-button" type="button" onClick={() => onChange(grants.filter((_, i) => i !== index))}>Remove</button>
      </fieldset>;
    })}
  </div>;
}
