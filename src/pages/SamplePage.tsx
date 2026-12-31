import { Fragment, type FormEvent, useCallback, useEffect, useLayoutEffect, useRef, useState } from "react";
import { Link, useNavigate, useParams, useSearchParams } from "react-router-dom";
import { SAMPLE_STATUSES, SAMPLE_STATUS_LABELS, type SampleDetail, type SampleEvent, type SampleRun, type SampleStatus } from "../../shared/types";
import { useSampleDirectoryReturn } from "../lib/sample-directory-navigation";
import { DraftOptions } from "../components/NoteRecovery";
import { ActionIcon } from "../components/ActionIcon";
import { CommentAttachmentList } from "../components/CommentAttachmentList";
import { CommentBody } from "../components/CommentBody";
import { CommentComposer, CommentSubmissionRecovery } from "../components/CommentComposer";
import { ConfirmDeleteDialog } from "../components/ConfirmDeleteDialog";
import { DiagramGallery } from "../components/MultiSampleRunGrid";
import { useAfterNoteAction, useBeforeNoteAction } from "../components/NoteDraftGuard";
import { SampleReferenceSourceFocus } from "../components/ReferenceSourceFocus";
import { SampleStateThumbnail } from "../components/SampleStateThumbnail";
import { SampleTimeline } from "../components/SampleTimeline";
import { SplitSampleDialog } from "../components/SplitSampleDialog";
import { StandaloneMetrologyDialog } from "../components/StandaloneMetrologyDialog";
import { StatusPill } from "../components/StatusPill";
import { api } from "../lib/api";
import { currentStructurePresentation } from "../lib/currentStructure";
import { ReportButton } from "../components/ExperimentReport";
import { ReadStatus } from "../components/ReadStatus";
import { SAMPLE_HISTORY_PREVIEW_COUNT } from "../lib/sampleHistory";
import { collectSampleNotes } from "../lib/sampleNotes";
import { selectSamplePageRuns } from "../lib/sample-run-selection";
import { commentImageUrl, fileAssetMediaUrls, sampleEventAssetUrl } from "../lib/asset-media";
import "../sample-identity-form.css";

const SAMPLE_NOTES_PREVIEW_COUNT = 3;

function runProgress(run: SampleRun) {
  const currentSteps = run.steps.filter((step) => step.planStatus === "current");
  const completed = currentSteps.filter((step) => step.status === "done" || step.status === "skipped").length;
  return { completed, total: currentSteps.length };
}

function runStatusLabel(status: SampleRun["status"]) {
  if (status === "complete") return "Completed";
  if (status === "cancelled") return "Cancelled";
  if (status === "superseded") return "Superseded";
  return "Active";
}

function runStructureFrames(run: SampleRun) {
  const frames: Array<{ key: string; label: string; imageUrls: string[]; stateHash: string | null }> = [];
  const initialImages = fileAssetMediaUrls(run.initialStateImageKeys, run.initialStateImages);
  if (initialImages.length) {
    frames.push({ key: `${run.id}:initial`, label: "Initial substrate", imageUrls: initialImages, stateHash: run.initialStateHash });
  }
  for (const step of run.steps) {
    if (step.status !== "done" || !step.actualizedAt) continue;
    const executionImages = fileAssetMediaUrls(step.executionImageKeys, step.executionImages);
    const imageUrls = executionImages.length ? executionImages : fileAssetMediaUrls(step.plannedImageKeys, step.plannedImages);
    if (!imageUrls.length) continue;
    const previous = frames[frames.length - 1];
    if (step.expectedStateHash && previous?.stateHash === step.expectedStateHash && !executionImages.length) continue;
    frames.push({ key: step.id, label: step.title, imageUrls, stateHash: step.expectedStateHash });
  }
  if (frames.length === 1 && frames[0].key.endsWith(":initial")) {
    frames[0].label = run.status === "active" ? "Initial / latest recorded structure" : "Initial / final structure";
  } else if (frames.length) {
    frames[frames.length - 1].label = run.status === "active" ? "Latest recorded structure" : "Final structure";
  }
  return frames;
}

export function SamplePage() {
  const beforeNoteAction = useBeforeNoteAction();
  const finishNoteAction = useAfterNoteAction();
  const { sampleId = "" } = useParams();
  const directory = useSampleDirectoryReturn("/samples", sampleId);
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const requestedFocus = searchParams.get("focus");
  const [sample, setSample] = useState<SampleDetail | null>(null);
  const [error, setError] = useState("");
  const [readError, setReadError] = useState("");
  const [loading, setLoading] = useState(true);
  const [detailsExpanded, setDetailsExpanded] = useState(() => (
    typeof window === "undefined" || !window.matchMedia?.("(max-width: 720px)").matches
  ));
  const [editingDetails, setEditingDetails] = useState(false);
  const [updatingDetails, setUpdatingDetails] = useState(false);
  const [recordToDelete, setRecordToDelete] = useState<SampleEvent | null>(null);
  const [recordDeleteError, setRecordDeleteError] = useState("");
  const [deletingRecord, setDeletingRecord] = useState(false);
  const [assetToDelete, setAssetToDelete] = useState<SampleEvent | null>(null);
  const [assetDeleteError, setAssetDeleteError] = useState("");
  const [deletingAsset, setDeletingAsset] = useState(false);
  const [submissionToDelete, setSubmissionToDelete] = useState<{ id: string; body: string } | null>(null);
  const [submissionDeleteError, setSubmissionDeleteError] = useState("");
  const [deletingSubmission, setDeletingSubmission] = useState(false);
  const [splitting, setSplitting] = useState(false);
  const [confirmingSampleDeletion, setConfirmingSampleDeletion] = useState(false);
  const [sampleDeleteConfirmation, setSampleDeleteConfirmation] = useState("");
  const [sampleDeleteError, setSampleDeleteError] = useState("");
  const [deletingSample, setDeletingSample] = useState(false);
  const [showMetrologyPicker, setShowMetrologyPicker] = useState(false);
  const [showAllNotes, setShowAllNotes] = useState(false);
  const notesListRef = useRef<HTMLDivElement>(null);
  const pendingNotesViewportTopRef = useRef<number | null>(null);

  const sourceIdRef = useRef(sampleId);
  sourceIdRef.current = sampleId;
  const loadSequence = useRef(0);
  const load = useCallback(async () => {
    if (sourceIdRef.current !== sampleId) return;
    const sequence = ++loadSequence.current;
    setLoading(true);
    setReadError("");
    try {
      const result = await api.getSample(sampleId);
      if (sourceIdRef.current !== sampleId || sequence !== loadSequence.current) return;
      setSample(result);
      setError("");
    } catch (error) {
      if (sourceIdRef.current !== sampleId || sequence !== loadSequence.current) return;
      setReadError((error as Error).message);
      throw error;
    } finally {
      if (sourceIdRef.current === sampleId && sequence === loadSequence.current) setLoading(false);
    }
  }, [sampleId]);

  useEffect(() => {
    setShowAllNotes(false);
    setSample(null);
    setError("");
    void load().catch(() => undefined);
    return () => { loadSequence.current += 1; };
  }, [load]);

  useEffect(() => {
    const mobile = window.matchMedia?.("(max-width: 720px)");
    if (!mobile) return;
    const revealDesktopDetails = () => {
      if (!mobile.matches) setDetailsExpanded(true);
    };
    revealDesktopDetails();
    mobile.addEventListener?.("change", revealDesktopDetails);
    return () => mobile.removeEventListener?.("change", revealDesktopDetails);
  }, []);

  useLayoutEffect(() => {
    const previousTop = pendingNotesViewportTopRef.current;
    if (!showAllNotes || previousTop === null) return;
    pendingNotesViewportTopRef.current = null;

    const nextTop = notesListRef.current?.getBoundingClientRect().top;
    if (nextTop === undefined) return;

    const viewportShift = nextTop - previousTop;
    if (Math.abs(viewportShift) > 0.5) window.scrollBy(0, viewportShift);
  }, [showAllNotes]);

  async function refreshNotes() {
    setShowAllNotes(false);
    await load();
  }

  function expandNotes() {
    pendingNotesViewportTopRef.current = notesListRef.current?.getBoundingClientRect().top ?? null;
    setShowAllNotes(true);
  }

  async function deleteRecord() {
    if (!sample || !recordToDelete) return;
    setDeletingRecord(true); setRecordDeleteError("");
    try {
      await api.deleteSampleRecord(sample.id, recordToDelete.id);
      setRecordToDelete(null);
      await load();
    } catch (error) { setRecordDeleteError((error as Error).message); }
    finally { setDeletingRecord(false); }
  }

  async function deleteAsset() {
    if (!sample || !assetToDelete) return;
    setDeletingAsset(true); setAssetDeleteError("");
    try {
      await api.deleteEventAsset(sample.id, assetToDelete.id);
      setAssetToDelete(null);
      await load();
    } catch (error) { setAssetDeleteError((error as Error).message); }
    finally { setDeletingAsset(false); }
  }

  async function deleteSubmission() {
    if (!submissionToDelete) return;
    setDeletingSubmission(true);
    setSubmissionDeleteError("");
    try {
      await api.deleteCommentSubmission(submissionToDelete.id);
      setSubmissionToDelete(null);
      await load();
    } catch (error) { setSubmissionDeleteError((error as Error).message); }
    finally { setDeletingSubmission(false); }
  }

  async function updateDetails(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!sample || updatingDetails) return;
    const form = new FormData(event.currentTarget);
    setUpdatingDetails(true); setError("");
    try {
      await api.updateSample(sampleId, {
        title: String(form.get("title")),
        description: String(form.get("description")),
        status: String(form.get("status")) as SampleStatus,
        location: String(form.get("location")),
        pinned: form.get("pinned") === "on",
        expectedUpdatedAt: sample.updatedAt,
      });
      setEditingDetails(false);
      await load();
    } catch (error) { setError((error as Error).message); }
    finally { setUpdatingDetails(false); }
  }

  async function deleteSample() {
    if (!sample || editingDetails || updatingDetails || deletingSample || sampleDeleteConfirmation !== sample.code) return;
    setDeletingSample(true); setSampleDeleteError("");
    try {
      await api.deleteSample(sample.id, {
        confirmationCode: sampleDeleteConfirmation,
        expectedUpdatedAt: sample.updatedAt,
      });
      finishNoteAction();
      navigate(directory.backLink.to, { replace: true });
    } catch (error) { setSampleDeleteError((error as Error).message); }
    finally { setDeletingSample(false); }
  }

  if (!sample) return <div className="page">
    <Link className="back-link" {...directory.backLink}>← {directory.label}</Link>
    <ReadStatus loading={loading} error={readError} loadingMessage="Loading sample…" errorTitle="Sample could not be loaded" retryLabel="Retry sample" onRetry={() => void load().catch(() => undefined)} />
  </div>;
  const {
    activeProcessRun,
    activeMetrologyRun,
    latestProcessRun,
    processRunCount,
  } = selectSamplePageRuns(sample.runs);
  const notes = collectSampleNotes(sample);
  const recentEvents = sample.events.slice(0, SAMPLE_HISTORY_PREVIEW_COUNT);
  const processActionLabel = activeProcessRun
    ? "Continue processing"
    : processRunCount
      ? "Start new process"
      : "Start first process";
  const processActionPath = `/processing/${sample.id}${activeProcessRun
    ? `?run=${encodeURIComponent(activeProcessRun.id)}`
    : "?action=start"}`;
  const metrologyActionLabel = activeMetrologyRun ? "Continue metrology" : "Start metrology";
  const currentStructure = currentStructurePresentation(sample);

  return <div className="page sample-overview-page">
    <Link className="back-link" {...directory.backLink}>← {directory.label}</Link>
    <div className="sample-header">
      <div className="sample-header-copy">
        <h1>{sample.title}</h1>
        <dl className="sample-identity-summary">
          <div><dt>Sample code</dt><dd>{sample.code}</dd></div>
          <div><dt>Location</dt><dd>{sample.location || "—"}</dd></div>
        </dl>
      </div>
      <div className="header-actions sample-header-actions">
        <StatusPill status={sample.status} />
        <div className="sample-header-action-buttons">
          <Link
            className="button primary responsive-icon-button"
            to={processActionPath}
            state={directory.origin}
            aria-label={processActionLabel}
            title={processActionLabel}
          >
            <ActionIcon name="process" />
            <span className="responsive-action-label">{processActionLabel}</span>
          </Link>
          {activeMetrologyRun
            ? <Link
              className="button responsive-icon-button"
              state={directory.origin} to={`/processing/${sample.id}?run=${encodeURIComponent(activeMetrologyRun.id)}`}
              aria-label={metrologyActionLabel}
              title={metrologyActionLabel}
            >
              <ActionIcon name="metrology" />
              <span className="responsive-action-label">{metrologyActionLabel}</span>
            </Link>
            : <button
              type="button"
              className="button responsive-icon-button"
              aria-label={metrologyActionLabel}
              title={metrologyActionLabel}
              onClick={beforeNoteAction(() => setShowMetrologyPicker(true))}
            >
              <ActionIcon name="metrology" />
              <span className="responsive-action-label">{metrologyActionLabel}</span>
            </button>}
          <button
            type="button"
            className="button responsive-icon-button sample-header-secondary-action"
            aria-label="Split sample"
            title="Split sample"
            onClick={() => setSplitting(true)}
          >
            <ActionIcon name="split" />
            <span className="responsive-action-label">Split sample</span>
          </button>
        </div>
      </div>
    </div>

    <ReadStatus loading={loading} error={readError} loadingMessage="Refreshing sample…" errorTitle="Sample could not be refreshed" retryLabel="Retry sample" onRetry={() => void load().catch(() => undefined)} />
    {error && <p className="error-banner" role="alert">{error}</p>}
    <section className="sample-priority-grid">
      <article className="card sample-current-structure">
          <div className="card-copy">
            <h2 className="card-title">Current structure</h2>
            <p className="card-value">{currentStructure.title}</p>
            <p className="card-meta">{currentStructure.detail}</p>
            {latestProcessRun && <Link className="text-button structure-source-link" state={directory.origin} to={`/processing/${sample.id}?run=${encodeURIComponent(latestProcessRun.id)}`}>Open source run</Link>}
          </div>
          <SampleStateThumbnail sample={sample} />
      </article>

      <div className="sample-notes-slot">
      <section className="card sample-notes-card" id="sample-notes">
        <div className="section-heading sample-notes-heading">
          <div><h2>Notes &amp; observations</h2><p>Important comments, observations, and exceptions from this sample and its processing runs.</p></div>
          <span className="section-count">{notes.length}</span>
        </div>
        <div className="sample-note-composer">
          <p className="card-label">Add a note or observation</p>
          <CommentComposer
            label="Add a note or observation"
            assistantDraft={{ label: sample.code + " · sample note" }}
            sourceKey={`sample:${sample.id}`}
            submitLabel="Add note"
            context={{ kind: "sample", sampleId: sample.id, expectedUpdatedAt: sample.updatedAt }}
            onSubmitted={refreshNotes}
          />
          <CommentSubmissionRecovery key={sample.id} localSourceKey={`sample:${sample.id}`} submissions={(sample.comments ?? []).filter((comment) => comment.status !== "ready" && comment.status !== "cancelled")} onSubmitted={refreshNotes} />
          <DraftOptions />
          <small>Choose Add note to save it to this sample.</small>
        </div>
        {notes.length ? <div ref={notesListRef} className={`sample-notes-list ${showAllNotes ? "is-expanded" : "is-collapsed"}`} id="sample-notes-list">{notes.map((note, index) => <Fragment key={note.id}>
          {!showAllNotes && index === SAMPLE_NOTES_PREVIEW_COUNT && <button
            type="button"
            className="sample-notes-toggle"
            aria-controls="sample-notes-list"
            aria-expanded="false"
            onClick={expandNotes}
          >
            {`Show all ${notes.length} notes`}
          </button>}
          <article className={`sample-note sample-note-${note.kind}${index >= SAMPLE_NOTES_PREVIEW_COUNT ? " sample-note-preview-overflow" : ""}`}>
          <div className="sample-note-heading">
            <div>
              <div className="sample-note-label"><p className="card-label">{note.label}</p><span className="sample-note-reference-badge">Referenced</span></div>
              <p className="sample-note-context">{note.context}</p>
            </div>
            <time dateTime={note.createdAt}>{new Date(note.createdAt).toLocaleString()}</time>
          </div>
          <div className="sample-note-content">
            {note.status !== "ready" && <strong className={`comment-upload-state status-${note.status}`}>{note.status === "failed" ? "Upload incomplete" : "Uploading…"}</strong>}
            {note.status === "ready" ? <CommentBody source={note.body} /> : <p>{note.body}</p>}
            {note.images.some((image) => image.status === "ready" && commentImageUrl(image)) && <div className="sample-note-images"><DiagramGallery
              keys={[]}
              urls={note.images.flatMap((image) => { const url = image.status === "ready" ? commentImageUrl(image) : null; return url ? [url] : []; })}
              label={`${note.label} photo`}
              kind="photo"
            /></div>}
            <CommentAttachmentList attachments={note.attachments} images={note.submissionId ? note.images : undefined} submissionId={note.status === "ready" ? note.submissionId : undefined} onChanged={load} common={note.label === "Common process comment"} density="comfortable" className="sample-note-attachments" />
          </div>
          <div className="sample-note-footer">
            <span className="sample-note-author">{note.actorEmail || (note.kind === "execution_detail" || note.kind === "execution_image" || note.kind === "deviation" || note.kind === "blocked_step" ? "Recorded process evidence" : "Unknown user")}</span>
            <div className="sample-note-actions">
              {note.runId && <Link className="text-button" state={directory.origin} to={`/processing/${sample.id}?run=${encodeURIComponent(note.runId)}`}>Open in processing</Link>}
              {note.sampleEvent && sampleEventAssetUrl(note.sampleEvent) && <button type="button" className="text-button" onClick={() => { setAssetDeleteError(""); setAssetToDelete(note.sampleEvent); }}>Delete image</button>}
              {note.sampleEvent && <button type="button" className="text-button danger-text-button" onClick={() => { setRecordDeleteError(""); setRecordToDelete(note.sampleEvent); }}>Delete note</button>}
              {note.submissionId && <button type="button" className="text-button danger-text-button" onClick={() => { setSubmissionDeleteError(""); setSubmissionToDelete({ id: note.submissionId!, body: note.body }); }}>Move Comment to trash</button>}
            </div>
          </div>
          </article>
        </Fragment>)}
          {showAllNotes && notes.length > SAMPLE_NOTES_PREVIEW_COUNT && <button
            type="button"
            className="sample-notes-toggle"
            aria-controls="sample-notes-list"
            aria-expanded="true"
            onClick={() => setShowAllNotes(false)}
          >
            {`Show recent ${SAMPLE_NOTES_PREVIEW_COUNT}`}
          </button>}
        </div> : <div className="notes-empty"><p>No notes or exceptions have been recorded yet.</p><span>Normal processing activity remains available in the Timeline.</span></div>}
        <SampleReferenceSourceFocus focusValue={requestedFocus} sample={sample} />
      </section>
      </div>

      <aside className={`card facts sample-details-card${editingDetails ? " is-editing" : ""}`} aria-labelledby="sample-details-title">
        <button
          type="button"
          className="sample-details-toggle"
          aria-expanded={detailsExpanded}
          aria-controls="sample-details-panel"
          disabled={editingDetails || updatingDetails}
          title={editingDetails ? "Finish editing before hiding sample details" : undefined}
          onClick={() => setDetailsExpanded((value) => !value)}
        >
          <span>{detailsExpanded ? "Hide full sample details" : "Show full sample details"}</span>
          <ActionIcon name="chevron-down" />
        </button>
        <div id="sample-details-panel" hidden={!detailsExpanded}>
          <div className="card-title-row"><h2 className="card-title" id="sample-details-title">Sample details</h2><button type="button" className="text-button" disabled={updatingDetails} onClick={() => setEditingDetails((value) => !value)}>{editingDetails ? "Cancel" : "Edit"}</button></div>
          <div className="sample-details-mode-stack">
            <div className={`sample-details-view${editingDetails ? " is-hidden" : ""}`} aria-hidden={editingDetails}>
              <dl>
                <dt>Sample code</dt><dd>{sample.code}</dd>
                <dt>Sample name</dt><dd>{sample.title}</dd>
                <dt>Status</dt><dd>{SAMPLE_STATUS_LABELS[sample.status]}</dd>
                <dt>Location</dt><dd className="sample-location-value">{sample.location || "—"}</dd>
                <dt>Description</dt><dd className="sample-description-value">{sample.description || "No description"}</dd>
                <dt>Pinned</dt><dd>{sample.pinned ? "Yes" : "No"}</dd>
                <dt>Parent</dt><dd>{sample.parent ? <Link to={`/samples/${sample.parent.id}`}>{sample.parent.code}</Link> : "—"}</dd>
                <dt>Children</dt><dd>{sample.children.length ? sample.children.map((child) => <Link key={child.id} to={`/samples/${child.id}`}>{child.code}</Link>) : "—"}</dd>
                <dt>Created</dt><dd>{new Date(sample.createdAt).toLocaleString()}</dd>
              </dl>
            </div>
            {editingDetails && <form className="detail-form sample-identity-form sample-details-edit-form" onSubmit={updateDetails} aria-busy={updatingDetails}>
              <label>Sample code<input value={sample.code} readOnly aria-readonly="true" title="Sample code is a permanent identifier" /></label>
              <label>Sample name<input name="title" defaultValue={sample.title} required maxLength={200} disabled={updatingDetails} /></label>
              <label>Status<select name="status" defaultValue={sample.status} disabled={updatingDetails}>{SAMPLE_STATUSES.map((status) => <option value={status} key={status}>{SAMPLE_STATUS_LABELS[status]}</option>)}</select></label>
              <label>Location<input name="location" defaultValue={sample.location || ""} disabled={updatingDetails} placeholder="Box, lab, or tool" /></label>
              <label className="sample-details-description-field">Description<textarea name="description" defaultValue={sample.description || ""} maxLength={10_000} rows={4} disabled={updatingDetails} placeholder="Purpose, structure, or other sample context" /></label>
              <label className="checkbox-label"><input name="pinned" type="checkbox" defaultChecked={sample.pinned} disabled={updatingDetails} />Pinned</label>
              <button className="button primary wide" disabled={updatingDetails}>{updatingDetails ? "Saving…" : "Save changes"}</button>
            </form>}
          </div>
        </div>
      </aside>
    </section>

    <section className="sample-secondary-grid">
      <section className="sample-runs-section">
        <div className="section-heading sample-report-heading">
          <div><h2>Process runs</h2><p>The ordered processing history for this sample.</p></div>
          <span className="section-count">{sample.runs.length}</span>
          {(sample.runs.length > 0 || notes.some(note => note.kind === "sample_record")) &&
            <ReportButton columns={[{ sample, run: sample.runs.find(r => r.id === activeProcessRun?.id) ?? sample.runs[0] ?? null }]}
              sampleNotes={notes.filter(note => note.kind === "sample_record" && note.status === "ready")} />}
        </div>
        {sample.runs.length ? <div className="sample-run-list">{sample.runs.map((run) => {
          const progress = runProgress(run);
          const frames = runStructureFrames(run);
          return <details className="card sample-run-card" key={run.id}>
            <summary className="sample-run-summary">
              <div>
                <div className="sample-run-title-row"><h3 className="sample-run-name">Run {run.sequenceNo} · {run.templateName} <span>v{run.templateVersion}</span></h3><span className={`run-status run-status-${run.status}`}>{runStatusLabel(run.status)}</span></div>
                <p className="card-meta">Plan revision {run.planRevisionNumber} · {run.initialStateHash ? "initial substrate recorded" : "initial substrate unavailable"}</p>
              </div>
              <div className="sample-run-progress"><strong>{progress.completed} / {progress.total}</strong><span>steps complete</span></div>
              <time>{new Date(run.completedAt || run.createdAt).toLocaleString()}</time>
              <Link className="button" onClick={(event) => event.stopPropagation()} state={directory.origin} to={`/processing/${sample.id}?run=${encodeURIComponent(run.id)}`}>{run.status === "active" ? "Continue" : "View run"}</Link>
            </summary>
            <div className="run-structure-history">
              {frames.length ? frames.map((frame, index) => <div className="run-structure-frame" key={frame.key}>
                {index > 0 && <span className="run-structure-arrow" aria-hidden="true">→</span>}
                <div><small>{frame.label}</small><div className="run-structure-images">{frame.imageUrls.map((url) => <img loading="lazy" src={url} alt={`${frame.label} for run ${run.sequenceNo}`} key={url} />)}</div></div>
              </div>) : <p className="muted">This run has no recorded structure diagrams.</p>}
            </div>
          </details>;
        })}</div> : <div className="card empty-run-message"><h3 className="card-title">No process runs</h3><p>Open Processing to choose a process template and start the first run.</p></div>}
      </section>

      <section className="sample-recent-timeline">
        <div className="section-heading">
          <div><h2>Recent timeline</h2><p>The latest audit events, including normal activity.</p></div>
          <span className="section-count">{sample.events.length}</span>
        </div>
        <div className="card recent-timeline-card">
          <SampleTimeline events={recentEvents} compact />
          <Link className="button wide" state={directory.origin} to={`/samples/${sample.id}/timeline`}>View full timeline</Link>
        </div>
      </section>
    </section>
    <section className="sample-danger-zone sample-delete-section" aria-labelledby="sample-delete-title">
      <div><h2 id="sample-delete-title">Delete sample</h2><small>Remove this sample and its processing history.</small></div>
      <button type="button" className="button danger" disabled={editingDetails || updatingDetails || deletingSample}
        onClick={beforeNoteAction(() => {
          setSampleDeleteConfirmation("");
          setSampleDeleteError("");
          setConfirmingSampleDeletion(true);
        })}>Delete sample</button>
    </section>
    {recordToDelete && <ConfirmDeleteDialog title="Delete this sample note?" description="The note will disappear from Notes & observations, while the Timeline will retain a deletion audit entry." summary={recordToDelete.body?.trim() || (sampleEventAssetUrl(recordToDelete) ? "Photo observation" : "Empty note")} deleting={deletingRecord} error={recordDeleteError} eyebrow="Delete note" confirmLabel="Delete note" onCancel={() => { setRecordToDelete(null); setRecordDeleteError(""); }} onConfirm={() => void deleteRecord()} />}
    {assetToDelete && <ConfirmDeleteDialog title="Delete this image attachment?" description="The image will be detached from the record. The Timeline will retain a text-only audit entry showing that an image was removed." summary={assetToDelete.body?.trim() || "Image attachment"} deleting={deletingAsset} error={assetDeleteError} eyebrow="Delete image" confirmLabel="Delete image" onCancel={() => { setAssetToDelete(null); setAssetDeleteError(""); }} onConfirm={() => void deleteAsset()} />}
    {submissionToDelete && <ConfirmDeleteDialog title="Move this Comment to trash?" description="The Comment and its attachments will be hidden from their targets and retained in Trash for 30 days. The Timeline retains a deletion audit entry." appendIrreversibleWarning={false} summary={submissionToDelete.body || "Files attached"} deleting={deletingSubmission} error={submissionDeleteError} eyebrow="Move Comment to trash" confirmLabel="Move Comment to trash" onCancel={() => { setSubmissionToDelete(null); setSubmissionDeleteError(""); }} onConfirm={() => void deleteSubmission()} />}
    {confirmingSampleDeletion && <ConfirmDeleteDialog
      title={`Delete ${sample.code}?`}
      description={`The sample and all of its processing history will be permanently deleted.${sample.children.length ? " Child samples will remain, but their parent link will be removed." : ""}`}
      summary={`${sample.runs.length} processing run${sample.runs.length === 1 ? "" : "s"}\n${sample.runs.reduce((total, run) => total + run.steps.length, 0)} processing steps\n${sample.events.length} timeline entries\n${sample.stateVerifications.length} state verifications\n${sample.children.length} child sample${sample.children.length === 1 ? "" : "s"} kept`}
      deleting={deletingSample}
      error={sampleDeleteError}
      eyebrow="Delete sample"
      confirmLabel="Permanently delete"
      confirmation={{ label: `Type ${sample.code} to confirm`, target: sample.code, value: sampleDeleteConfirmation, onChange: setSampleDeleteConfirmation }}
      onCancel={() => { setConfirmingSampleDeletion(false); setSampleDeleteConfirmation(""); setSampleDeleteError(""); }}
      onConfirm={() => void deleteSample()}
    />}
    {showMetrologyPicker && <StandaloneMetrologyDialog
      sampleId={sample.id}
      onClose={() => setShowMetrologyPicker(false)}
      onStarted={(runId) => {
        finishNoteAction();
        navigate(`/processing/${sample.id}?run=${encodeURIComponent(runId)}`, { state: directory.origin });
      }}
    />}
    {splitting && <SplitSampleDialog sample={sample} onCancel={() => setSplitting(false)} onComplete={async () => { setSplitting(false); await load(); }} />}
  </div>;
}
