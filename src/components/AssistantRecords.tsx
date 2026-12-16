import { useEffect, useState, type FormEvent } from "react";
import { useLocation } from "react-router-dom";
import { ASSISTANT_LIMITS } from "../../shared/contracts/assistant";
import { api } from "../lib/api";
import { projectApi } from "../lib/project-client";
import { projectExcerpts, sampleExcerpts, type Excerpt } from "../lib/assistant-sources";

type Kind = "project" | "sample";
type Source = { id: string; title: string; kind: Kind };

function defaultSource(path: string): Source | null {
  const route = /^\/(projects|samples|processing)\/([a-zA-Z0-9][\w.~_-]*)(?:\/timeline)?\/?$/.exec(path);
  return route && route[2] !== "new" ? { kind: route[1] === "projects" ? "project" : "sample", id: route[2], title: "Current record" } : null;
}

export function AssistantRecords({ attached, onAdd, onBack }: {
  attached: Excerpt[];
  onAdd: (items: Excerpt[]) => void;
  onBack: () => void;
}) {
  const location = useLocation();
  const [source, setSource] = useState(() => defaultSource(location.pathname));
  const [kind, setKind] = useState<Kind>(source?.kind ?? "project");
  const [query, setQuery] = useState("");
  const [request, setRequest] = useState({ query: "", page: 1 });
  const [list, setList] = useState<Source[]>([]);
  const [pages, setPages] = useState(1);
  const [entries, setEntries] = useState<Excerpt[]>([]);
  const [selected, setSelected] = useState<string[]>([]);
  const [error, setError] = useState(false);
  const [loading, setLoading] = useState(true);
  const [attempt, setAttempt] = useState(0);
  useEffect(() => {
    const controller = new AbortController();
    const signal = controller.signal;
    setLoading(true); setError(false); setEntries([]); setList([]); setSelected([]);
    async function load() {
      if (source) {
        const rows = source.kind === "project"
          ? projectExcerpts(await projectApi.read(source.id, signal))
          : sampleExcerpts(await api.getSample(source.id, signal));
        if (!signal.aborted) setEntries(rows);
      } else if (kind === "project") {
        const projects = (await projectApi.list(signal)).projects.filter(project =>
          !project.deletedAt && project.title.toLowerCase().includes(request.query.toLowerCase()));
        if (signal.aborted) return;
        const start = (request.page - 1) * 20;
        setList(projects.slice(start, start + 20).map(({ id, title }) => ({ id, title, kind })));
        setPages(Math.ceil(projects.length / 20));
      } else {
        const { samples, pagination } = await api.listSamples({ query: request.query, page: request.page, pageSize: 20, signal });
        if (signal.aborted) return;
        setList(samples.map(({ id, title, code }) => ({ id, title: code + " · " + title, kind })));
        setPages(pagination.totalPages);
      }
    }
    void load().catch(() => { if (!signal.aborted) setError(true); })
      .finally(() => { if (!signal.aborted) setLoading(false); });
    return () => controller.abort();
  }, [source, kind, request, attempt]);

  function switchKind(next: Kind) {
    setKind(next); setSource(null); setQuery(""); setRequest({ query: "", page: 1 });
  }
  function search(e: FormEvent) {
    e.preventDefault();
    setRequest({ query: query.trim(), page: 1 });
  }
  const attachedKeys = new Set(attached.map(entry => entry.key));
  const available = entries.filter(entry => !attachedKeys.has(entry.key));
  const chosen = available.filter(entry => selected.includes(entry.key));
  const count = attached.length + chosen.length;
  const used = [...attached, ...chosen].reduce((n, entry) => n + entry.text.length, 0);
  const full = count > ASSISTANT_LIMITS.records || used > ASSISTANT_LIMITS.context;
  const allFit = attached.length + available.length <= ASSISTANT_LIMITS.records
    && [...attached, ...available].reduce((n, entry) => n + entry.text.length, 0) <= ASSISTANT_LIMITS.context;
  return <section className="assistant-records" aria-label="Select records">
    <div className="assistant-row">
      <button type="button" className="text-button" onClick={onBack}>← Back to chat</button>
      {source && <button type="button" className="text-button" onClick={() => setSource(null)}>Change source</button>}
    </div>
    {!source && <>
      <div className="assistant-row">
        <button type="button" className="button compact-button" aria-pressed={kind === "project"} onClick={() => switchKind("project")}>Projects</button>
        <button type="button" className="button compact-button" aria-pressed={kind === "sample"} onClick={() => switchKind("sample")}>Samples</button>
      </div>
      <form className="assistant-search" onSubmit={search}>
        <input type="search" aria-label="Search records" placeholder={kind === "project" ? "Project title" : "Sample code or name"}
          value={query} onChange={e => setQuery(e.target.value)} />
        <button className="button compact-button">Search</button>
      </form>
    </>}
    {loading ? <p role="status">Loading records…</p> : error ? <div role="alert">Could not read these records.
      {" "}<button type="button" className="text-button" onClick={() => setAttempt(n => n + 1)}>Retry</button>
    </div> : source ? <>
      <strong>{source.title}</strong>
      <p>{entries.length ? "Choose the text to include. File contents stay out of the chat." : "No saved text available for this record."}</p>
      <div className="assistant-pick-list">
        {entries.map(entry => {
          const included = attachedKeys.has(entry.key);
          return <div key={entry.key}>
            <label className="assistant-check"><input type="checkbox" checked={included || selected.includes(entry.key)} disabled={included}
              onChange={() => setSelected(previous => previous.includes(entry.key)
                ? previous.filter(key => key !== entry.key) : [...previous, entry.key])} />
              {entry.label}{included ? " · attached" : ""}</label>
            <details><summary>Preview · {entry.text.length} characters</summary><p className="assistant-text">{entry.text}</p></details>
          </div>;
        })}
      </div>
      {entries.length > 0 && <div className="assistant-pick-actions">
        <p role={full ? "alert" : "status"}>{full && "Select fewer excerpts. "}
          {count} / {ASSISTANT_LIMITS.records} excerpts · {used.toLocaleString()} / {ASSISTANT_LIMITS.context.toLocaleString()} characters
        </p>
        <div className="assistant-row">
          <button type="button" className="button primary" disabled={!chosen.length || full} onClick={() => onAdd(chosen)}>Attach selected ({chosen.length})</button>
          {allFit && available.length > 1 && chosen.length < available.length
            ? <button type="button" className="text-button" onClick={() => setSelected(available.map(entry => entry.key))}>Select all</button>
            : chosen.length > 0 && <button type="button" className="text-button" onClick={() => setSelected([])}>Clear selection</button>}
        </div>
      </div>}
    </> : <>
      {!list.length && <p>No matching records.</p>}
      {list.map(item => <button type="button" className="assistant-source-link" key={item.id} onClick={() => setSource(item)}>{item.title}</button>)}
      {pages > 1 && <div className="assistant-row">
        <button className="button compact-button" type="button" disabled={request.page <= 1} onClick={() => setRequest({ ...request, page: request.page - 1 })}>Previous</button>
        {request.page} / {pages}
        <button className="button compact-button" type="button" disabled={request.page >= pages} onClick={() => setRequest({ ...request, page: request.page + 1 })}>Next</button>
      </div>}
    </>}
  </section>;
}
