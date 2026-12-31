import { useMemo, useState } from "react";
import { compareRuns } from "../lib/processing-review";
import type { StepLocation } from "../lib/processing-memory";
import type { RunGridColumn } from "../lib/runGrid";
import { ProcessingDialog } from "./ProcessingDialog";

const pageSize = 20;

export function RunComparison({ columns: available, onReveal, onClose }: {
  columns: RunGridColumn[];
  onReveal: (point: StepLocation) => void;
  onClose: () => void;
}) {
  const [selected, setSelected] = useState(() => new Set(available.map(c => c.sample.id)));
  const columns = useMemo(() => available.filter(c => selected.has(c.sample.id)), [available, selected]);
  const single = columns.length === 1;
  const rows = useMemo(() => compareRuns(columns), [columns]);
  const [onlyChanges, setOnlyChanges] = useState(false);
  const [query, setQuery] = useState("");
  const [limit, setLimit] = useState(pageSize);
  const needle = query.trim().toLowerCase();
  const filtered = rows.filter(row => (!onlyChanges || row.different) && (!needle || row.values.some(field =>
    field.values.some(v => v && (v.value.toLowerCase().includes(needle) || v.plan?.toLowerCase().includes(needle))))));
  const changed = rows.filter(row => row.different).length;
  function choose(ids: Set<string>) {
    setSelected(ids);
    setOnlyChanges(false);
    setLimit(pageSize);
  }
  return <ProcessingDialog title={available.length === 1 ? "Plan and execution" : "Compare samples"} onClose={onClose}
    description={available.length === 1 ? "Review recorded values against the plan. Add another sample to compare runs."
      : "Compare saved steps, or choose one sample to review its plan. Changes here leave common actions untouched."}>
    {available.length > 1 && <details className="compare-samples">
      <summary>Choose samples · {columns.length} of {available.length}</summary>
      <div className="compare-choices">
        {available.map(({sample}) => <label key={sample.id}>
          <input type="checkbox" checked={selected.has(sample.id)} disabled={single && selected.has(sample.id)}
            onChange={event => {
              const next = new Set(selected);
              if (event.target.checked) next.add(sample.id); else next.delete(sample.id);
              choose(next);
            }} />
          <span><strong>{sample.code}</strong> · {sample.title}</span>
        </label>)}
      </div>
      <button type="button" className="text-button" onClick={() => choose(new Set(available.map(c => c.sample.id)))}>All samples</button>
      <button type="button" className="text-button" onClick={() => choose(new Set([available[0].sample.id]))}>Primary only</button>
    </details>}
    <div className="review-filters">
      <input type="search" aria-label="Search comparison" value={query} placeholder="Search steps, values or notes…"
        onChange={e => { setQuery(e.target.value); setLimit(pageSize); }} />
      <label><input type="checkbox" checked={onlyChanges} onChange={e => {
        setOnlyChanges(e.target.checked); setLimit(pageSize);
      }} />{single ? "Plan changes only" : "Differences only"} ({changed})</label>
    </div>
    <p className="review-context" role="status">{filtered.length} of {rows.length} rows
      {!single && " · Only shared step identities are paired. Unmatched steps appear separately."}
      {" "}Images and attachments are compared by count.</p>
    {!filtered.length && <p className="review-empty">{!rows.length ? "No current steps in these runs."
      : needle ? "No matching steps. Try a different search." : "No differences in the compared fields."}</p>}
    {filtered.slice(0, limit).map((row, index) => <details className="comparison-step" key={row.key} open={index < 3}>
      <summary>
        <span>{row.title}</span>
        {row.missing ? <strong>Unpaired</strong> : row.unplanned ? <strong>Additional step</strong>
          : row.different ? <strong>{single ? "Plan change" : "Differences"}</strong> : <small>{single ? "As planned" : "Same fields"}</small>}
      </summary>
      <div className={"comparison-table" + (columns.length <= 2 ? " comparison-pair" : "")} tabIndex={0} role="region" aria-label={"Values for " + row.title}>
        <table>
          <caption className="visually-hidden">{row.title}</caption>
          <thead><tr><th scope="col">Field</th>{single && <th scope="col">Plan</th>}
            {columns.map(({sample, run}, i) => {
              const step = row.steps[i];
              return <th scope="col" key={sample.id}>
                <strong title={sample.code}>{sample.code}</strong>
                <small>{run ? "Run " + run.sequenceNo + " · plan r" + run.planRevisionNumber : "No matching run"}</small>
                {step ? <button type="button" className="text-button" onClick={() => onReveal({ sampleId: sample.id, stepId: step.id })}
                  aria-label={"Open step · " + step.title + " for " + sample.code}>Open step <span aria-hidden="true">→</span></button> : run && <small>Step not paired</small>}
              </th>;
            })}
          </tr></thead>
          <tbody>{row.values.filter(field => !onlyChanges || field.different || row.unplanned || field.label === "Status").map(field => <tr key={field.label} className={field.different ? "field-diff" : undefined}>
            <th scope="row">{field.label}{field.different && <small>Difference</small>}</th>
            {single && <td>{field.values[0]?.plan || "—"}</td>}
            {field.values.map((value, i) => <td key={columns[i].sample.id}>
              {value?.value || "—"}
              {!single && value?.plan != null && (value.modified || field.values.some(v => v && v.plan !== value.plan)) &&
                <small>Plan · {value.plan || "—"}</small>}
            </td>)}
          </tr>)}</tbody>
        </table>
      </div>
    </details>)}
    {filtered.length > limit && <button className="button" type="button" onClick={() => setLimit(limit + pageSize)}>Show more steps</button>}
  </ProcessingDialog>;
}
