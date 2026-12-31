import { useEffect, useRef, useState } from "react";
import type { RunGridColumn } from "../lib/runGrid";
import type { SampleNote } from "../lib/sampleNotes";
import { captureApplicationOwner } from "../lib/authentication-client";
import { createExperimentReport, reportTextLimit, type ReportDraft } from "../lib/experiment-report";
import { imageLimit, loadReportImages } from "../lib/report-images";
import { formatReport, reportFile } from "../lib/report-export";
import { ActionIcon } from "./ActionIcon";
import { ConfirmDeleteDialog } from "./ConfirmDeleteDialog";
import { useNoteDraft } from "./NoteDraftGuard";
import { ProcessingDialog } from "./ProcessingDialog";
import "../experiment-report.css";

type Source = { columns: RunGridColumn[]; sampleNotes?: SampleNote[] };

export function ReportButton(props: Source) {
  // Keep the selection tied to the displayed snapshot, even if a background
  // refresh finishes while the report is being prepared or edited.
  const [source, setSource] = useState<Source | null>(null);
  return <>
    <button type="button" className="button compact-button report-button" aria-haspopup="dialog" onClick={() => setSource(props)}>
      <ActionIcon name="report" />Report
    </button>
    {source && <ExperimentReport {...source} close={() => setSource(null)} />}
  </>;
}

function ExperimentReport({ columns, sampleNotes = [], close }: Source & { close: () => void }) {
  const [owner] = useState(captureApplicationOwner);
  const [selected, setSelected] = useState(() => new Set(columns.flatMap(c => c.run ? [c.run.id] : [])));
  const [includeNotes, setIncludeNotes] = useState(sampleNotes.length > 0);
  const [plans, setPlans] = useState(true);
  const [comments, setComments] = useState(true);
  const [images, setImages] = useState(false);
  const [draft, setDraft] = useState<ReportDraft | null>(null);
  const [text, setText] = useState("");
  const [preview, setPreview] = useState("");
  const [warning, setWarning] = useState<"close" | "restart" | null>(null);
  const [error, setError] = useState("");
  const [status, setStatus] = useState("");
  const [saved, setSaved] = useState("");
  const [busy, setBusy] = useState(false);
  const controller = useRef<AbortController | null>(null);
  const editor = useRef<HTMLTextAreaElement>(null);
  const setup = useRef<HTMLDivElement>(null);
  const dirty = !!draft && text !== draft.text && text !== saved;
  useNoteDraft(editor, dirty);
  useEffect(() => () => controller.current?.abort(), []);
  useEffect(() => {
    if (draft && !preview) editor.current?.focus({ preventScroll: true });
    const scroller = (editor.current ?? setup.current)?.closest(".processing-dialog-body");
    if (scroller) scroller.scrollTop = 0;
  }, [draft, preview]);

  const sources = columns.map(({sample}, index) => ({
    sample, runs: sample.runs.filter(run => selected.has(run.id)).sort((a,b) => a.sequenceNo - b.sequenceNo),
    sampleNotes: includeNotes && index === 0 ? sampleNotes : [],
  })).filter(source => source.runs.length || source.sampleNotes.length);
  const missingImages = draft?.figures.filter(f => !f.data).length ?? 0;
  const firstCode = sources[0]?.sample.code ?? "experiment";
  const fileName = firstCode.replace(/[^a-zA-Z0-9_-]/g, "_").slice(0, 40) + "-report";

  function finish(choice: "close" | "restart") {
    controller.current?.abort();
    if (choice === "close") return close();
    setWarning(null);
    setDraft(null);
    setPreview("");
    setError("");
    setSaved("");
    setText("");
    setStatus("");
    setBusy(false);
  }
  function exit(choice: "close" | "restart") {
    if (dirty) setWarning(choice);
    else finish(choice);
  }
  async function prepare() {
    if (!sources.length || busy) return;
    const operation = new AbortController();
    controller.current = operation;
    setBusy(true);
    setError("");
    setStatus("Preparing report…");
    try {
      owner.assertCurrent();
      const result = createExperimentReport(sources, { plans, comments, images });
      result.figures = await loadReportImages(result.figures, owner, operation.signal, (done, total) =>
        setStatus("Loading images · " + done + " of " + total));
      operation.signal.throwIfAborted();
      owner.assertCurrent();
      setDraft(result);
      setText(result.text);
    } catch (problem) {
      if (!operation.signal.aborted) setError(problem instanceof Error ? problem.message : "Could not prepare a report.");
    } finally {
      if (controller.current === operation) {
        setBusy(false);
        setStatus("");
      }
    }
  }
  async function download(format: "html" | "markdown") {
    if (busy || !draft || !text.trim()) return;
    const operation = new AbortController();
    controller.current = operation;
    setError("");
    setStatus("Preparing download…");
    setBusy(true);
    try {
      owner.assertCurrent();
      const { blob, extension } = await reportFile(format, { text, figures: draft.figures });
      operation.signal.throwIfAborted();
      owner.assertCurrent();
      const url = URL.createObjectURL(blob);
      const link = document.createElement("a");
      link.download = fileName + "." + extension;
      link.href = url;
      try { link.click(); } finally { window.setTimeout(() => URL.revokeObjectURL(url), 30_000); }
      setStatus("Download requested · " + link.download);
      setSaved(text);
    } catch {
      if (!operation.signal.aborted) {
        setError("Download failed. Check your sign-in or try again with fewer images.");
        setStatus("");
      }
    } finally {
      if (!operation.signal.aborted) setBusy(false);
    }
  }
  return <ProcessingDialog title="Experiment report" onClose={() => exit("close")}
    description={draft ? "Edits stay here until you download the report. Your lab records stay unchanged."
      : "Choose any runs from these samples. Only saved records are included. This report is prepared in your browser."}>
    {!draft ? <div className="report-setup" ref={setup}>
      <div className="report-toolbar">
        <strong>{selected.size} {selected.size === 1 ? "run" : "runs"} selected</strong>
        <button type="button" className="text-button" disabled={busy} onClick={() => setSelected(
          new Set(columns.flatMap(c => c.sample.runs.map(r => r.id))))}>Select all runs</button>
        <button type="button" className="text-button" disabled={busy} onClick={() => setSelected(new Set())}>Clear runs</button>
      </div>
      <div className="report-sources">
        {columns.map(({sample}) => <fieldset key={sample.id} disabled={busy}>
          <legend>{sample.code} · {sample.title}</legend>
          {sample.runs.map(run => <label key={run.id}>
            <input type="checkbox" checked={selected.has(run.id)} onChange={e => {
              const next = new Set(selected);
              if (e.target.checked) next.add(run.id); else next.delete(run.id);
              setSelected(next);
            }} />
            <span>Run {run.sequenceNo} · {run.templateName} <small>{run.runKind === "metrology" ? "Metrology" : "Process v" + run.templateVersion} · {run.status}</small></span>
          </label>)}
          {!sample.runs.length && <p className="review-context">No recorded runs.</p>}
        </fieldset>)}
      </div>
      <fieldset className="report-options" disabled={busy}>
        <legend>Include in the report</legend>
        {!!sampleNotes.length && <label><input type="checkbox" checked={includeNotes} onChange={e => setIncludeNotes(e.target.checked)} />Sample notes ({sampleNotes.length})</label>}
        <label><input type="checkbox" checked={plans} onChange={e => setPlans(e.target.checked)} />Plan details for changed steps and plan diagrams</label>
        <label><input type="checkbox" checked={comments} onChange={e => setComments(e.target.checked)} />Saved step comments</label>
        <label><input type="checkbox" checked={images} onChange={e => setImages(e.target.checked)} />Include diagrams and photos</label>
        <p className="review-context">Images use authenticated reads. Up to {imageLimit} PNG, JPEG, GIF or WebP figures, 4 MiB each and 16 MiB in total. External links and file attachments stay in the app.</p>
      </fieldset>
      <div className="report-toolbar">
        <button className="button primary" type="button" disabled={busy || !sources.length} onClick={() => void prepare()}>Prepare report</button>
        {busy && <button type="button" className="button" onClick={() => controller.current?.abort()}>Cancel preparation</button>}
      </div>
    </div> : <>
      <div className="report-toolbar">
        <button className="button" type="button" onClick={() => exit("restart")} disabled={busy}>Change selection</button>
        <button type="button" className="button" aria-pressed={!!preview} disabled={busy || !text.trim()}
          onClick={() => setPreview(preview ? "" : formatReport({ text, figures:draft.figures }).html)}>{preview ? "Edit report" : "Preview report"}</button>
        {draft.figures.length > 0 && <span>{draft.figures.length - missingImages} of {draft.figures.length} images ready</span>}
      </div>
      {missingImages > 0 && <p className="report-warning" role="status">Some images were unavailable or exceeded the limits. Their captions will be marked in the report.</p>}
      <form onSubmit={e => e.preventDefault()} onReset={() => setText(draft.text)}>
        <textarea ref={editor} aria-label="Report text" data-experiment-report hidden={!!preview} spellCheck={false}
          autoComplete="off" maxLength={reportTextLimit} readOnly={busy} value={text}
          onChange={e => { setText(e.target.value); setStatus(""); }} />
      </form>
      {preview && <iframe className="report-preview" title="Report preview" sandbox="" srcDoc={preview} />}
      <p className="review-context">{!preview && "Use # for headings and - for list entries. Move or remove figure markers to place images. "}
        HTML opens offline for printing or saving as PDF. Markdown with images downloads as a ZIP.</p>
      <div className="report-toolbar report-download">
        <button type="button" className="button primary" disabled={busy || !text.trim()} onClick={() => void download("html")}>Download HTML</button>
        <button type="button" className="button" disabled={busy || !text.trim()} onClick={() => void download("markdown")}>Download Markdown</button>
      </div>
    </>}
    {status && <p className="review-context" role="status">{status}</p>}
    {error && <p className="error-banner" role="alert">{error}</p>}
    {warning && <ConfirmDeleteDialog title="Discard report edits?" eyebrow="Unsaved report" description="Download a copy to keep your changes."
      summary="Your source records and notes will stay unchanged." appendIrreversibleWarning={false}
      deleting={false} error="" confirmLabel="Discard edits" onCancel={() => setWarning(null)} onConfirm={() => finish(warning)} />}
  </ProcessingDialog>;
}
