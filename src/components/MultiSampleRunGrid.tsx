import { nativeAssetUrl } from "../../shared/contracts/r2-upload";
import { Fragment, type FormEvent, type RefObject, useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import { createPortal } from "react-dom";
import type { FileAssetMediaRef, CommentSubmission, CreateCommentSubmissionInput, RunStep, RunStepAssetPresentationInput, RunStepComment, SampleRun, StepStatus } from "../../shared/types";
import { api, type MetrologyTemplateInput, type MetrologyTemplateSummary } from "../lib/api";
import { visibleAlphaBounds } from "../lib/diagramImage";
import { discardR2Upload, prepareR2UploadFile, R2UploadRequestError } from "../lib/r2-upload-client";
import { compressLayerStackImage } from "../lib/images";
import { useModalDialog } from "../lib/use-modal-dialog";
import { preferredScrollBehavior } from "../lib/preferred-scroll-behavior";
import {
  buildRunGrid,
  findCurrentRunGridRow,
  runGridSectionProgress,
  visibleRunGridSections,
  type RunGridColumn,
} from "../lib/runGrid";
import { runStepIsModified, runStepIsReadOnly } from "../lib/runSteps";
import { pendingRunStepActionTargets } from "../lib/runGridActions";
import { locateCell, type StepLocation } from "../lib/processing-memory";
import { SharedDraftHint } from "./NoteRecovery";
import { RunReviewTools } from "./RunReviewTools";
import { useWorkspacePosition } from "./ContinueProcessing";
import { CommentAttachmentList } from "./CommentAttachmentList";
import { AttachmentCard } from "./AttachmentCard";
import { safeAttachmentHref } from "../lib/attachment-presentation";
import { CommentBody } from "./CommentBody";
import { commentComposerSource } from "../lib/comment-submission-client";
import { canCloseCommonComment, commonCommentCanFinish } from "../lib/process-plan-comment-draft-guard";
import { CommentComposer, CommentSubmissionRecovery } from "./CommentComposer";
import { ConfirmDeleteDialog } from "./ConfirmDeleteDialog";
import { DialogCloseIcon } from "./DialogCloseIcon";
import { FileDropzone } from "./FileDropzone";
import { MetrologyTemplateForm } from "./MetrologyTemplateForm";
import { ProcessPlanCommentButton } from "./ProcessPlanCommentButton";
import { ProcessingActionIcon } from "./ProcessingActionIcon";
import { ActionIcon } from "./ActionIcon";
import { StateMismatchDialog } from "./StateMismatchDialog";
import { StepStatusIcon } from "./StepStatusIcon";

const STATUSES: StepStatus[] = ["pending", "in_progress", "done", "skipped", "blocked"];

type DrawerState =
  | { mode: "edit"; column: RunGridColumn; step: RunStep }
  | { mode: "add"; column: RunGridColumn; afterStepId?: string }
  | null;

type MetrologyDrawerState = { column: RunGridColumn; afterStepId?: string; returnFocusRef: RefObject<HTMLButtonElement | null> } | null;

type DeleteRequest =
  | { kind: "comment"; comment: RunStepComment; common: boolean }
  | { kind: "comment_asset"; comment: RunStepComment; common: boolean }
  | { kind: "execution_asset"; assetKey: string; assetId?: string; column: RunGridColumn; step: RunStep };

type RecipeDetailsState = { step: RunStep; number: number } | null;
type CommonCommentGroup = { comment: RunStepComment; codes: string[] };
type RunStepCommentContext = Extract<CreateCommentSubmissionInput["context"], { kind: "run_steps" }>;
type RefreshSamples = (affectedSampleIds?: readonly string[]) => Promise<void>;
type JumpButtonGeometry = { baseEligible: boolean; overlapsGrid: boolean };

const JUMP_SCROLL_DOWN_THRESHOLD = 30;
const JUMP_SCROLL_UP_THRESHOLD = 14;
const JUMP_HIGHLIGHT_DURATION = 1000;

function clamp(value: number, minimum: number, maximum: number) {
  return Math.min(maximum, Math.max(minimum, value));
}

function JumpToCurrentIcon() {
  return <svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" focusable="false">
    <circle cx="12" cy="12" r="3.25" />
    <path d="M12 2.5v3M12 18.5v3M2.5 12h3M18.5 12h3" />
  </svg>;
}

function waitForScrollToSettle(scroller: HTMLDivElement) {
  return new Promise<void>((resolve) => {
    const startedAt = performance.now();
    let lastWindowY = window.scrollY;
    let lastScrollerX = scroller.scrollLeft;
    let stableFrames = 0;
    let moved = false;

    function check(now: number) {
      const windowY = window.scrollY;
      const scrollerX = scroller.scrollLeft;
      const stable = Math.abs(windowY - lastWindowY) < .5 && Math.abs(scrollerX - lastScrollerX) < .5;
      if (stable) stableFrames += 1;
      else {
        moved = true;
        stableFrames = 0;
      }
      lastWindowY = windowY;
      lastScrollerX = scrollerX;

      if ((now - startedAt > 120 && stableFrames >= 4 && (moved || now - startedAt > 250)) || now - startedAt > 1600) {
        resolve();
        return;
      }
      window.requestAnimationFrame(check);
    }

    window.requestAnimationFrame(check);
  });
}

function target(column: RunGridColumn, step: RunStep) {
  if (!column.run) throw new Error("This sample has no matching run");
  return {
    sampleId: column.sample.id,
    runId: column.run.id,
    stepId: step.id,
    expectedUpdatedAt: step.updatedAt,
  };
}

function useMobileRunGrid() {
  const [mobile, setMobile] = useState(() => typeof window !== "undefined" && window.matchMedia("(max-width: 720px)").matches);
  useEffect(() => {
    const media = window.matchMedia("(max-width: 720px)");
    const sync = () => setMobile(media.matches);
    sync();
    media.addEventListener("change", sync);
    return () => media.removeEventListener("change", sync);
  }, []);
  return mobile;
}

type GalleryKind = "diagram" | "photo";
type GallerySize = "compact" | "wide";

type DiagramViewport = {
  naturalWidth: number;
  naturalHeight: number;
  viewBox: string;
};

const diagramViewportCache = new Map<string, DiagramViewport | null>();

function DiagramThumbnail({ src, alt, onError }: { src: string; alt: string; onError?: () => void }) {
  const cached = diagramViewportCache.get(src);
  const [viewport, setViewport] = useState<DiagramViewport | null | undefined>(cached);

  function measure(image: HTMLImageElement) {
    if (diagramViewportCache.has(src)) {
      setViewport(diagramViewportCache.get(src));
      return;
    }
    if (!image.naturalWidth || !image.naturalHeight) return;
    const scale = Math.min(1, 512 / Math.max(image.naturalWidth, image.naturalHeight));
    const width = Math.max(1, Math.round(image.naturalWidth * scale));
    const height = Math.max(1, Math.round(image.naturalHeight * scale));
    const canvas = document.createElement("canvas");
    canvas.width = width;
    canvas.height = height;
    const context = canvas.getContext("2d", { willReadFrequently: true });
    if (!context) return;

    try {
      context.drawImage(image, 0, 0, width, height);
      const bounds = visibleAlphaBounds(context.getImageData(0, 0, width, height).data, width, height);
      const fillsCanvas = bounds && bounds.width >= width * .96 && bounds.height >= height * .96;
      if (!bounds || fillsCanvas) {
        diagramViewportCache.set(src, null);
        setViewport(null);
        return;
      }

      const inverseScale = 1 / scale;
      const x = bounds.x * inverseScale;
      const y = bounds.y * inverseScale;
      const contentWidth = bounds.width * inverseScale;
      const contentHeight = bounds.height * inverseScale;
      const padding = Math.max(8, Math.max(contentWidth, contentHeight) * .03);
      const next = {
        naturalWidth: image.naturalWidth,
        naturalHeight: image.naturalHeight,
        viewBox: `${x - padding} ${y - padding} ${contentWidth + padding * 2} ${contentHeight + padding * 2}`,
      };
      diagramViewportCache.set(src, next);
      setViewport(next);
    } catch {
      diagramViewportCache.set(src, null);
      setViewport(null);
    }
  }

  return <>
    <img
      onError={onError}
      className={viewport ? "diagram-thumbnail-source measured" : "diagram-thumbnail-source"}
      src={src}
      alt={viewport ? "" : alt}
      aria-hidden={Boolean(viewport)}
      loading="lazy"
      onLoad={(event) => measure(event.currentTarget)}
    />
    {viewport && <svg className="diagram-thumbnail-svg" viewBox={viewport.viewBox} role="img" aria-label={alt}>
      <image href={src} width={viewport.naturalWidth} height={viewport.naturalHeight} />
    </svg>}
  </>;
}

export function DiagramGallery({ keys, images = [], urls = [], thumbnailUrls = {}, onDeleteNative, label, kind = "diagram", size = "compact", onDelete, className = "" }: {
  keys: string[];
  images?: FileAssetMediaRef[];
  urls?: string[];
  /** Existing server-projected thumbnails; this does not generate derivatives. */
  thumbnailUrls?: Readonly<Record<string, string>>;
  onDeleteNative?: (assetId: string) => void;
  label: string;
  kind?: GalleryKind;
  size?: GallerySize;
  onDelete?: (key: string) => void;
  className?: string;
}) {
  const entries = [...keys.filter(key => key && !/[\\\u0000-\u001f\u007f]/.test(key)).map(key => ({ id: key, url: `/api/assets/${key}`, native: false })),
    ...images.filter(image => image.url === nativeAssetUrl(image.assetId))
      .map(image => ({ id: image.assetId, url: image.url, native: true })),
    ...urls.filter(url => url.startsWith("/api/") && safeAttachmentHref(url))
      .map(url => ({ id: url, url, native: false }))];
  const entryOrder = entries.map(entry => entry.url).join("\n");
  const everOpened = useRef(false);
  const [activeUrl, setActiveUrl] = useState<string | null>(null);
  const activeIndex = activeUrl === null ? null : entries.findIndex(entry => entry.url === activeUrl);
  const activeEntry = activeIndex === null || activeIndex < 0 ? null : entries[activeIndex];
  const [failedUrls, setFailedUrls] = useState<Set<string>>(new Set());
  const [previewAttempt, setPreviewAttempt] = useState(0);
  const [zoom, setZoom] = useState(1);
  const [pan, setPan] = useState({ x: 0, y: 0 });
  const dialogRef = useRef<HTMLDivElement>(null);
  const closeButtonRef = useRef<HTMLButtonElement>(null);
  const galleryRef = useRef<HTMLDivElement>(null);
  const dragRef = useRef<{ pointerId: number; x: number; y: number; panX: number; panY: number } | null>(null);
  useModalDialog({ dialogRef, initialFocusRef: closeButtonRef, returnFocusRef: galleryRef, enabled: Boolean(activeEntry), onClose: () => setActiveUrl(null) });
  function setActiveIndex(index: number) { everOpened.current = true; setActiveUrl(entries[index]?.url ?? null); }
  function failed(url: string) { setFailedUrls(current => new Set(current).add(url)); }
  function retry(url: string) {
    setFailedUrls(current => { const next = new Set(current); next.delete(url); return next; });
    setPreviewAttempt(current => current + 1);
    closeButtonRef.current?.focus({ preventScroll: true });
  }
  function setImageZoom(nextZoom: number) {
    const limited = Math.min(5, Math.max(1, nextZoom));
    setZoom(limited);
    if (limited === 1) setPan({ x: 0, y: 0 });
  }
  useEffect(() => {
    if (activeUrl && !activeEntry) setActiveUrl(null);
  }, [activeUrl, activeEntry]);
  useEffect(() => {
    if (!activeEntry) return;
    function onKeyDown(event: KeyboardEvent) {
      if (event.defaultPrevented || event.isComposing || event.altKey || event.ctrlKey || event.metaKey
        || !dialogRef.current?.contains(document.activeElement)) return;
      if (event.key === "ArrowLeft") { event.preventDefault(); setActiveIndex(((activeIndex ?? 0) - 1 + entries.length) % entries.length); }
      if (event.key === "ArrowRight") { event.preventDefault(); setActiveIndex(((activeIndex ?? 0) + 1) % entries.length); }
      if (["+", "="].includes(event.key)) { event.preventDefault(); if (!failedUrls.has(activeUrl!)) setImageZoom(zoom + .25); }
      if (event.key === "-") { event.preventDefault(); if (!failedUrls.has(activeUrl!)) setImageZoom(zoom - .25); }
      if (event.key === "0") { event.preventDefault(); setZoom(1); setPan({ x: 0, y: 0 }); }
    }
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [activeUrl, activeIndex, entryOrder, zoom, failedUrls]);
  useEffect(() => { setZoom(1); setPan({ x: 0, y: 0 }); dragRef.current = null; }, [activeUrl]);
  if (!entries.length && !activeEntry && !everOpened.current) return null;
  const lightbox = !activeEntry || activeIndex === null ? null : createPortal(<div className={`image-lightbox ${kind}-lightbox`} role="presentation" onMouseDown={event => { if (event.target === event.currentTarget) setActiveUrl(null); }}>
    <div ref={dialogRef} className="image-lightbox-panel" role="dialog" aria-modal="true" aria-label={label}>
      <div className="image-lightbox-toolbar">
        <span className="image-lightbox-caption"><strong>{label}</strong><small>{activeIndex + 1} / {entries.length}</small></span>
        <div className="image-zoom-controls" aria-label="Image zoom controls">
          <button type="button" onClick={() => setImageZoom(zoom - .25)} disabled={zoom === 1 || failedUrls.has(activeEntry.url)} aria-label="Zoom out">−</button>
          <button type="button" className="zoom-level" onClick={() => setImageZoom(1)} aria-label="Reset image zoom">{Math.round(zoom * 100)}%</button>
          <button type="button" onClick={() => setImageZoom(zoom + .25)} disabled={zoom === 5 || failedUrls.has(activeEntry.url)} aria-label="Zoom in">+</button>
        </div>
        <a href={activeEntry.url} target="_blank" rel="noopener noreferrer">Open image</a>
        <button ref={closeButtonRef} type="button" className="lightbox-close" onClick={() => setActiveUrl(null)} aria-label="Close image viewer"><DialogCloseIcon /></button>
      </div>
      <div className={`image-lightbox-stage${zoom > 1 ? " zoomed" : ""}`}
        onWheel={event => { event.preventDefault(); if (!failedUrls.has(activeEntry.url)) setImageZoom(zoom + (event.deltaY < 0 ? .25 : -.25)); }}
        onDoubleClick={() => setImageZoom(zoom === 1 ? 2 : 1)}
        onPointerDown={event => {
          if (zoom === 1 || failedUrls.has(activeEntry.url)) return;
          event.currentTarget.setPointerCapture(event.pointerId);
          dragRef.current = { pointerId: event.pointerId, x: event.clientX, y: event.clientY, panX: pan.x, panY: pan.y };
        }}
        onPointerMove={event => { const drag = dragRef.current; if (drag && drag.pointerId === event.pointerId) setPan({ x: drag.panX + event.clientX - drag.x, y: drag.panY + event.clientY - drag.y }); }}
        onPointerUp={event => { if (dragRef.current?.pointerId === event.pointerId) dragRef.current = null; }}
        onPointerCancel={() => { dragRef.current = null; }}>
        {failedUrls.has(activeEntry.url) ? <AttachmentCard filename={label} description="The browser could not display this image. Its authorized image link remains available."
          href={activeEntry.url} actionLabel="Open image" external density="comfortable" status={{ kind: "failed", label: "Preview unavailable" }}
          actions={<button type="button" onClick={() => retry(activeEntry.url)}>Retry image preview</button>} />
          : <img key={`${activeEntry.url}:${previewAttempt}`} src={activeEntry.url} alt={`${label} ${activeIndex + 1}`} draggable={false}
            onError={() => failed(activeEntry.url)} style={{ transform: `translate3d(${pan.x}px, ${pan.y}px, 0) scale(${zoom})` }} />}
      </div>
      {entries.length > 1 && <><button type="button" className="lightbox-arrow previous" onClick={() => setActiveIndex((activeIndex - 1 + entries.length) % entries.length)} aria-label="Previous image">←</button><button type="button" className="lightbox-arrow next" onClick={() => setActiveIndex((activeIndex + 1) % entries.length)} aria-label="Next image">→</button></>}
    </div>
  </div>, document.body);
  return <>
    <div ref={galleryRef} tabIndex={-1} className={`grid-diagrams ${kind}-thumbnails ${size}-thumbnails ${className}`.trim()} role="list" aria-label={label}>{!entries.length && <span className="image-preview-unavailable">No images available</span>}{entries.map((entry, index) => {
      const key = entry.id, src = entry.url;
      const thumbnail = thumbnailUrls[src];
      const thumbnailSrc = thumbnail?.startsWith("/api/") && safeAttachmentHref(thumbnail) ? thumbnail : src;
      return <div className="grid-diagram-item" key={`${key}:${index}`} role="listitem"><button type="button" onClick={() => setActiveIndex(index)} aria-label={`Open ${label} ${index + 1} of ${entries.length}`}>
        {failedUrls.has(thumbnailSrc) ? <span className="image-preview-unavailable">Preview unavailable</span>
          : kind === "diagram" ? <DiagramThumbnail src={thumbnailSrc} alt={label} onError={() => failed(thumbnailSrc)} /> : <img key={previewAttempt} src={thumbnailSrc} alt={label} loading="lazy" onError={() => failed(thumbnailSrc)} />}
      </button>{(entry.native ? onDeleteNative : onDelete) && <button type="button" className="diagram-delete-button" title="Delete run attachment" onClick={() => entry.native ? onDeleteNative?.(key) : onDelete?.(key)} aria-label={`Delete ${label} ${index + 1}`}><ActionIcon name="delete" /></button>}</div>;
    })}</div>
    {lightbox}
  </>;
}

function RecipeDetailsSheet({ state, onClose }: { state: NonNullable<RecipeDetailsState>; onClose: () => void }) {
  const { step, number } = state;
  const hasPlannedCopy = Boolean(step.plannedParametersText || step.plannedCommentsText);
  const hasPlannedDiagrams = (step.plannedImageKeys.length > 0 || Boolean(step.plannedImages?.length));
  const dialogRef = useRef<HTMLElement>(null);
  const closeButtonRef = useRef<HTMLButtonElement>(null);
  useModalDialog({ dialogRef, initialFocusRef: closeButtonRef, onClose });

  return createPortal(<div className="recipe-details-backdrop" role="presentation" onMouseDown={(event) => { if (event.target === event.currentTarget) onClose(); }}>
    <section ref={dialogRef} className="recipe-details-sheet" role="dialog" aria-modal="true" aria-labelledby="recipe-details-title">
      <div className="recipe-details-handle" aria-hidden="true" />
      <div className="recipe-details-heading">
        <div><p className="dialog-kicker">Process step {number}</p><h2 id="recipe-details-title">{step.plannedTitle || step.title}</h2>{step.plannedToolName && <small>{step.plannedToolName}</small>}</div>
        <button ref={closeButtonRef} type="button" className="drawer-close" onClick={onClose} aria-label="Close process-step details"><DialogCloseIcon /></button>
      </div>
      <div className={`recipe-details-content${hasPlannedCopy && hasPlannedDiagrams ? " has-diagrams" : ""}`}>
        {hasPlannedCopy && <div className="recipe-details-copy">
          {step.plannedParametersText && <div className="recipe-field"><small>Parameters</small><p>{step.plannedParametersText}</p></div>}
          {step.plannedCommentsText && <div className="recipe-field"><small>Plan note</small><p>{step.plannedCommentsText}</p></div>}
        </div>}
        <DiagramGallery keys={step.plannedImageKeys} images={step.plannedImages} label={`Plan diagram for ${step.title}`} />
        {!hasPlannedCopy && !hasPlannedDiagrams && <p className="muted">No additional process-step details.</p>}
      </div>
    </section>
  </div>, document.body);
}

function CommentCard({ comment, meta, imageLabel, onDelete, onDeleteAsset, onChanged, common = false, density = "dense" }: {
  comment: RunStepComment;
  meta: string;
  imageLabel: string;
  onDelete?: () => void;
  onDeleteAsset?: () => void;
  onChanged?: () => Promise<void>;
  common?: boolean;
  density?: "comfortable" | "compact" | "dense";
}) {
  const imageKeys = (comment.images ?? []).filter(image => image.status === "ready").flatMap((image) => image.assetKey ? [image.assetKey] : []);
  const imageUrls = (comment.images ?? []).filter(image => image.status === "ready").flatMap(image => image.assetKey ? [] : image.assetUrl ? [image.assetUrl] : []);
  if (!comment.submissionId && !imageUrls.length && !imageKeys.length && comment.assetUrl) imageUrls.push(comment.assetUrl);
  const attachments = comment.attachments ?? [];
  const incomplete = comment.status && comment.status !== "ready";
  return <div className={`cell-comment${common ? " common-comment" : ""}`}>
    <div className="comment-card-content">
      <div className="comment-card-copy">
        {incomplete && <strong className={`comment-upload-state status-${comment.status}`}>{comment.status === "failed" ? "Upload incomplete" : "Uploading…"}</strong>}
        {comment.body && <CommentBody source={comment.body} />}
        <small>{meta}</small>
      </div>
      {(imageKeys.length > 0 || imageUrls.length > 0 || comment.assetKey) && <div className="comment-thumbnail-gallery"><DiagramGallery keys={imageKeys.length ? imageKeys : !comment.submissionId && comment.assetKey ? [comment.assetKey] : []} urls={imageUrls} label={imageLabel} kind="photo" onDelete={onDeleteAsset && !comment.submissionId ? () => onDeleteAsset() : undefined} /></div>}
    </div>
    <CommentAttachmentList attachments={attachments} images={comment.submissionId ? comment.images : undefined} submissionId={!incomplete ? comment.submissionId : undefined} onChanged={onChanged} common={common} density={density} />
    {onDelete && !incomplete && <button type="button" className="comment-delete-button" onClick={onDelete} aria-label={comment.submissionId ? "Move Comment to trash" : "Delete comment"}>{comment.submissionId ? "Trash" : "Delete"}</button>}
  </div>;
}

function recoverableFromComments(comments: RunStepComment[]) {
  const submissions = new Map<string, CommentSubmission>();
  for (const comment of comments) {
    if (!comment.submissionId || !comment.status || ["ready", "cancelled"].includes(comment.status)) continue;
    submissions.set(comment.submissionId, {
      id: comment.submissionId,
      contextKind: "run_steps",
      scope: comment.scope,
      body: comment.body,
      status: comment.status,
      error: null,
      images: comment.images ?? [],
      attachments: comment.attachments ?? [],
      actorEmail: comment.actorEmail,
      createdAt: comment.createdAt,
      updatedAt: comment.createdAt,
    });
  }
  return [...submissions.values()];
}

function CommentList({ comments, onDelete, onDeleteAsset, onChanged }: { comments: RunStepComment[]; onDelete?: (comment: RunStepComment) => void; onDeleteAsset?: (comment: RunStepComment) => void; onChanged?: () => Promise<void> }) {
  if (!comments.length) return null;
  return <div className="comment-history"><div className="cell-comments">{comments.map((comment) => <CommentCard
    key={comment.id}
    comment={comment}
    meta={`${comment.actorEmail || "Unknown user"} · ${new Date(comment.createdAt).toLocaleString()}`}
    imageLabel="Comment photo"
    onChanged={onChanged}
    onDelete={onDelete ? () => onDelete(comment) : undefined}
    onDeleteAsset={onDeleteAsset && (comment.assetKey || comment.assetUrl) ? () => onDeleteAsset(comment) : undefined}
  />)}</div></div>;
}

function ProcessPlanCommentDialog({
  sourceKey,
  editorSlot,
  stepName,
  commentContext,
  targets,
  comments,
  recovery,
  readOnly,
  onClose,
  onSubmitted,
  onAttachmentChanged,
  onDelete,
  onDeleteAsset,
}: {
  sourceKey: string;
  editorSlot: (node: HTMLDivElement | null) => void;
  stepName: string;
  commentContext: "process-plan" | "metrology";
  targets: RunStepCommentContext["targets"];
  comments: CommonCommentGroup[];
  recovery: CommentSubmission[];
  readOnly: boolean;
  onClose: () => void;
  onSubmitted: RefreshSamples;
  onAttachmentChanged: () => Promise<void>;
  onDelete: (comment: RunStepComment) => void;
  onDeleteAsset: (comment: RunStepComment) => void;
}) {
  const dialogRef = useRef<HTMLElement>(null);
  const closeButtonRef = useRef<HTMLButtonElement>(null);
  const metrology = commentContext === "metrology";
  const dialogLabel = metrology ? "Metrology comment" : "Process plan comment";
  const commentSubject = metrology ? "metrology record" : "process step";
  useModalDialog({ dialogRef, initialFocusRef: closeButtonRef, onClose });

  return createPortal(<div className="process-plan-comment-backdrop" role="presentation" onMouseDown={(event) => {
    if (event.target === event.currentTarget) onClose();
  }}>
    <section ref={dialogRef} className="process-plan-comment-dialog" role="dialog" aria-modal="true" aria-labelledby="process-plan-comment-title">
      <div className="process-plan-comment-handle" aria-hidden="true" />
      <div className="process-plan-comment-heading">
        <div>
          <p className="dialog-kicker">{dialogLabel}</p>
          <h2 id="process-plan-comment-title">{stepName}</h2>
          <small>{targets.length} checked sample{targets.length === 1 ? "" : "s"}</small>
        </div>
        <button ref={closeButtonRef} type="button" className="drawer-close" onClick={onClose} aria-label={`Close ${commentContext} comments`}><DialogCloseIcon /></button>
      </div>
      <div className="process-plan-comment-content">
        {!readOnly && <div className={targets.length ? undefined : "common-comment-no-targets"} ref={editorSlot} />}
        {!readOnly && targets.length === 0 && <p className="muted process-plan-comment-empty-selection">Check one or more samples in the grid to add a common comment.</p>}
        <CommentSubmissionRecovery localSourceKey={!readOnly && targets.length > 0 ? sourceKey : undefined} submissions={recovery} onSubmitted={onSubmitted} />
        <section className="process-plan-comment-history" aria-label={`Existing ${commentContext} comments`}>
          <div className="process-plan-comment-history-heading">
            <small>Execution comments</small>
            {comments.length > 0 && <span className="section-count">{comments.length}</span>}
          </div>
          {comments.length > 0
            ? <div className="cell-comments">{comments.map(({ comment, codes }) => <CommentCard
              key={comment.operationGroupId || comment.id}
              comment={comment}
              common
              density="compact"
              meta={`${codes.join(", ")} · ${comment.actorEmail || "Unknown user"} · ${new Date(comment.createdAt).toLocaleString()}`}
              imageLabel="Common comment photo"
              onChanged={readOnly ? undefined : onAttachmentChanged}
              onDelete={() => onDelete(comment)}
              onDeleteAsset={(comment.assetKey || comment.assetUrl) ? () => onDeleteAsset(comment) : undefined}
            />)}</div>
            : <p className="muted process-plan-comment-empty">No comments on this {commentSubject} yet.</p>}
        </section>
      </div>
    </section>
  </div>, document.body);
}

function ActualDifferences({ step }: { step: RunStep }) {
  if (step.entryKind === "metrology") {
    const details = [
      step.toolName || step.plannedToolName ? ["Tool", step.toolName || step.plannedToolName || "—"] : null,
      step.parametersText || step.plannedParametersText ? ["Parameters", step.parametersText || step.plannedParametersText || "—"] : null,
      step.commentsText || step.plannedCommentsText ? ["Template comment", step.commentsText || step.plannedCommentsText || "—"] : null,
    ].filter((entry): entry is string[] => Boolean(entry));
    return details.length ? <div className="actual-differences metrology-details">{details.map(([label, value]) => <p key={label}><span>{label}</span>{value}</p>)}</div> : null;
  }
  if (step.origin === "ad_hoc") return <div className="actual-differences">
    {step.toolName && <p><span>Tool</span>{step.toolName}</p>}
    {step.parametersText && <p><span>Parameters</span>{step.parametersText}</p>}
    {step.commentsText && <p><span>Instructions</span>{step.commentsText}</p>}
    {step.deviationNote && <p className="deviation-copy"><span>Reason</span>{step.deviationNote}</p>}
  </div>;
  if (!runStepIsModified(step)) return null;
  const changes = [
    step.title.trim() !== (step.plannedTitle || "").trim() ? ["Step", step.title] : null,
    (step.toolName || "").trim() !== (step.plannedToolName || "").trim() ? ["Tool", step.toolName || "—"] : null,
    (step.parametersText || "").trim() !== (step.plannedParametersText || "").trim() ? ["Parameters", step.parametersText || "—"] : null,
    (step.commentsText || "").trim() !== (step.plannedCommentsText || "").trim() ? ["What happened", step.commentsText || "—"] : null,
    step.deviationNote?.trim() ? ["Deviation", step.deviationNote] : null,
  ].filter((entry): entry is string[] => Boolean(entry));
  return <div className="actual-differences"><strong>Actual difference</strong>{changes.map(([label, value]) => <p key={label}><span>{label}</span>{value}</p>)}</div>;
}

function StepDrawer({ state, onClose, onSaved }: { state: Exclude<DrawerState, null>; onClose: () => void; onSaved: () => Promise<void> }) {
  const editing = state.mode === "edit";
  const step = editing ? state.step : null;
  const [title, setTitle] = useState(step?.title || "");
  const [status, setStatus] = useState<StepStatus>(step?.status || "pending");
  const [toolName, setToolName] = useState(step?.toolName || "");
  const [parametersText, setParametersText] = useState(step?.parametersText || "");
  const [commentsText, setCommentsText] = useState(step?.commentsText || "");
  const [deviationNote, setDeviationNote] = useState(step?.deviationNote || "");
  const [image, setImage] = useState<File | null>(null);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [uploadProblem, setUploadProblem] = useState(false);
  const dialogRef = useRef<HTMLElement>(null);
  const initialFieldRef = useRef<HTMLElement>(null);
  const metrology = step?.entryKind === "metrology";
  const isTemplateStep = step?.origin === "template" && !metrology;
  useModalDialog({ dialogRef, initialFocusRef: initialFieldRef, onClose, blocked: saving });

  async function save(event: FormEvent) {
    event.preventDefault();
    if (!state.column.run) return;
    if (!isTemplateStep && !title.trim()) { setError("Step name is required."); return; }
    setSaving(true); setError(""); setUploadProblem(false);
    try {
      let assetKey: string | undefined;
      let assetId: string | undefined;
      let assetMetadata: RunStepAssetPresentationInput | undefined;
      if (image) {
        const context = `run-step:${state.column.sample.id}:${state.column.run.id}:${editing ? state.step.id : `new:${state.afterStepId || "start"}`}`;
        const compressed = await prepareR2UploadFile(image, context, () => compressLayerStackImage(image));
        const uploaded = await api.uploadAsset(compressed, compressed.name, { context });
        if (uploaded.key === null) assetId = uploaded.id; else assetKey = uploaded.key;
        assetMetadata = {
          filename: compressed.name,
          mimeType: compressed.type || "application/octet-stream",
          byteSize: compressed.size,
        };
      }
      if (editing) {
        await api.updateRunStep(state.column.sample.id, state.column.run.id, state.step.id, {
          status,
          title: isTemplateStep ? state.step.title : title,
          toolName,
          parametersText,
          commentsText,
          deviationNote,
          notes: state.step.notes || "",
          expectedUpdatedAt: state.step.updatedAt,
          assetKey,
          assetId,
          assetMetadata,
        });
      } else {
        await api.createRunStep(state.column.sample.id, state.column.run.id, {
          afterStepId: state.afterStepId,
          title,
          toolName,
          parametersText,
          commentsText,
          deviationNote,
          assetKey,
          assetId,
          assetMetadata,
        });
      }
      await onSaved();
      onClose();
    } catch (error) { setError((error as Error).message); setUploadProblem(error instanceof R2UploadRequestError); }
    finally { setSaving(false); }
  }

  return <div className="step-drawer-backdrop" role="presentation" onMouseDown={(event) => { if (event.target === event.currentTarget && !saving) onClose(); }}>
    <aside ref={dialogRef} className="step-drawer" role="dialog" aria-modal="true" aria-labelledby="step-drawer-title">
      <div className="step-drawer-heading"><div><p className="dialog-kicker">{state.column.sample.code}</p><h2 id="step-drawer-title">{editing ? metrology ? "Edit metrology record" : "Correct execution" : "Add fabrication step"}</h2></div><button type="button" className="drawer-close" aria-label="Close" disabled={saving} onClick={onClose}><DialogCloseIcon /></button></div>
      <p className="muted">{editing ? metrology ? "Keep the result in comments and attachments; tool and parameters remain optional." : "Record what actually happened. The process plan stays unchanged." : "This fabrication step belongs only to this sample run."}</p>
      <form className="drawer-form" onSubmit={save}>
        {isTemplateStep ? <div className="locked-step-title"><small>Process step</small><strong>{step?.plannedTitle || step?.title}</strong></div> : <label>{metrology ? "Record title" : "Step name"}<input ref={(node) => { initialFieldRef.current = node; }} value={title} onChange={(event) => setTitle(event.target.value)} /></label>}
        {editing && <label>Status<select ref={isTemplateStep ? (node) => { initialFieldRef.current = node; } : undefined} value={status} onChange={(event) => setStatus(event.target.value as StepStatus)}>{STATUSES.map((value) => <option key={value} value={value}>{value.replace("_", " ")}</option>)}</select></label>}
        <label>{metrology ? "Tool" : "Actual tool"}<input value={toolName} onChange={(event) => setToolName(event.target.value)} placeholder={step?.plannedToolName || "Tool used"} /></label>
        <label>{metrology ? "Parameters" : "Actual parameters"}<textarea rows={4} value={parametersText} onChange={(event) => setParametersText(event.target.value)} placeholder={step?.plannedParametersText || "Time, temperature, settings…"} /></label>
        <label>{metrology ? "Result note" : "What happened"}<textarea rows={3} value={commentsText} onChange={(event) => setCommentsText(event.target.value)} placeholder={metrology ? "Optional result summary" : "Execution detail, not a plan edit"} /></label>
        {!metrology && <label>Reason for deviation<textarea rows={3} value={deviationNote} onChange={(event) => setDeviationNote(event.target.value)} /></label>}
        <FileDropzone compact accept="image/*" capture="environment" file={image} onFile={setImage} label={metrology ? "Add a result image" : "Add an execution image"} />
        {error && <p className="error-banner">{error}</p>}{uploadProblem && <div className="form-actions"><small>The previous upload may still finish. Discarding lets you choose a new upload.</small><button type="button" className="button" disabled={saving} onClick={() => { try { discardR2Upload("ordinary_image", `run-step:${state.column.sample.id}:${state.column.run?.id}:${editing ? state.step.id : `new:${state.afterStepId || "start"}`}`); setImage(null); setError(""); setUploadProblem(false); } catch (caught) { setError((caught as Error).message); } }}>Discard upload</button></div>}
        <div className="form-actions"><button type="button" className="button" disabled={saving} onClick={onClose}>Cancel</button><button className="button primary" disabled={saving}>{saving ? "Saving…" : editing ? "Save correction" : "Add step"}</button></div>
      </form>
    </aside>
  </div>;
}

function MetrologyPickerDrawer({ state, onClose, onSaved }: {
  state: NonNullable<MetrologyDrawerState>;
  onClose: () => void;
  onSaved: () => Promise<void>;
}) {
  const [query, setQuery] = useState("");
  const [readAttempt, setReadAttempt] = useState(0);
  const readKey = JSON.stringify([query, readAttempt]);
  const [templateRead, setTemplateRead] = useState<{
    key: string; templates: MetrologyTemplateSummary[]; loading: boolean; error: string;
  }>({ key: readKey, templates: [], loading: true, error: "" });
  const templates = templateRead.key === readKey ? templateRead.templates : [];
  const loading = templateRead.key !== readKey || templateRead.loading;
  const readError = templateRead.key === readKey ? templateRead.error : "";
  const [creating, setCreating] = useState(false);
  const [savingPhase, setSavingPhase] = useState<"create" | "add" | "refresh" | null>(null);
  const [savingId, setSavingId] = useState("");
  const [error, setError] = useState("");
  const sessionRef = useRef<object | null>(null);
  const operationRef = useRef<object | null>(null);
  const dialogRef = useRef<HTMLElement>(null);
  const searchRef = useRef<HTMLInputElement>(null);
  const returnToPickerRef = useRef(false);
  const saving = savingPhase !== null;
  function close() {
    if (!operationRef.current) onClose();
  }
  useModalDialog({ dialogRef, initialFocusRef: searchRef, returnFocusRef: state.returnFocusRef, onClose: close, blocked: saving });
  useEffect(() => {
    const session = {};
    sessionRef.current = session;
    return () => {
      sessionRef.current = null;
      operationRef.current = null;
    };
  }, []);
  useEffect(() => {
    const controller = new AbortController();
    setTemplateRead({ key: readKey, templates: [], loading: true, error: "" });
    const timeout = window.setTimeout(() => {
      api.listMetrologyTemplates({ query, pageSize: 50, signal: controller.signal }).then(({ templates }) => {
        if (!controller.signal.aborted) setTemplateRead({ key: readKey, templates, loading: false, error: "" });
      }).catch((error: Error) => {
        if (!controller.signal.aborted && error.name !== "AbortError") {
          setTemplateRead({ key: readKey, templates: [], loading: false, error: error.message });
        }
      }).finally(() => {
        if (!controller.signal.aborted) setTemplateRead((current) => current.key === readKey
          ? { ...current, loading: false } : current);
      });
    }, query.trim() ? 160 : 0);
    return () => {
      window.clearTimeout(timeout);
      controller.abort();
    };
  }, [query, readKey]);

  function begin(phase: "create" | "add", templateVersionId = "") {
    if (!sessionRef.current || operationRef.current || !state.column.run) return null;
    const operation = {
      session: sessionRef.current,
      sampleId: state.column.sample.id,
      runId: state.column.run.id,
      afterStepId: state.afterStepId,
      onSaved,
      onClose,
    };
    operationRef.current = operation;
    setSavingPhase(phase); setSavingId(templateVersionId); setError("");
    return operation;
  }

  type Operation = NonNullable<ReturnType<typeof begin>>;
  function current(operation: Operation) {
    return sessionRef.current === operation.session && operationRef.current === operation;
  }
  function finish(operation: Operation) {
    if (!current(operation)) return;
    operationRef.current = null;
    setSavingPhase(null); setSavingId("");
  }

  async function insert(operation: Operation, templateVersionId: string) {
    if (!current(operation)) return;
    setSavingPhase("add"); setSavingId(templateVersionId);
    try {
      await api.createMetrologyRunEntry(operation.sampleId, operation.runId, {
        templateVersionId,
        afterStepId: operation.afterStepId,
      });
      if (!current(operation)) return;
      setSavingPhase("refresh");
      await operation.onSaved();
      if (current(operation)) operation.onClose();
    } catch (error) {
      if (current(operation)) setError((error as Error).message);
    }
  }

  async function add(templateVersionId: string) {
    const operation = begin("add", templateVersionId);
    if (!operation) return;
    try { await insert(operation, templateVersionId); }
    finally { finish(operation); }
  }

  async function createAndAdd(input: MetrologyTemplateInput) {
    const operation = begin("create");
    if (!operation) return;
    try {
      const created = await api.createMetrologyTemplate(input);
      if (current(operation)) await insert(operation, created.id);
    } catch (error) {
      if (current(operation)) throw error;
    } finally { finish(operation); }
  }

  return <div className="step-drawer-backdrop" role="presentation" onMouseDown={(event) => { if (event.target === event.currentTarget && !saving) close(); }}>
    <aside ref={dialogRef} className="step-drawer metrology-picker-drawer" role="dialog" aria-modal="true" aria-labelledby="metrology-picker-title">
      <div className="step-drawer-heading"><div><p className="dialog-kicker">{state.column.sample.code}</p><h2 id="metrology-picker-title">Add metrology</h2></div><button type="button" className="drawer-close" aria-label="Close" disabled={saving} onClick={close}><DialogCloseIcon /></button></div>
      <p className="muted">Choose a saved record type, or create a new metrology template and add it here.</p>
      {creating ? <MetrologyTemplateForm embedded title="New metrology template" submitLabel="Save and add" onCancel={() => { if (operationRef.current) return; returnToPickerRef.current = true; setCreating(false); }} onSubmit={createAndAdd} /> : <>
        <label className="search-box metrology-template-search"><span>Search templates</span><input ref={(node) => {
          searchRef.current = node;
          if (!node || !returnToPickerRef.current) return;
          returnToPickerRef.current = false;
          // This picker owns only its explicit idle create-form return. A later
          // overlay or an unmounted session keeps its own focus destination.
          if (sessionRef.current && !operationRef.current && node.isConnected
            && (document.activeElement === document.body || dialogRef.current?.contains(document.activeElement))) {
            node.focus({ preventScroll: true });
          }
        }} aria-label="Search templates" disabled={saving} value={query} onChange={(event) => setQuery(event.target.value)} placeholder="SEM, AFM, XRD…" /></label>
        <div className="metrology-picker-list">
          {templates.map((template) => <button type="button" key={template.id} disabled={saving} onClick={() => void add(template.id)}>
            <span><strong>{template.name}</strong><small>{template.toolName || "No default tool"}{template.hasDefaultContent ? " · default content" : ""}</small></span>
            <span>{savingId === template.id ? "Adding…" : "Add"}</span>
          </button>)}
          {loading && !templates.length && <p className="muted">Loading metrology templates…</p>}
          {!loading && !templates.length && !readError && <p className="muted">No matching metrology templates.</p>}
        </div>
        {readError && <div><p className="error-banner" role="alert">{readError}</p><button type="button" className="button" disabled={saving} onClick={() => setReadAttempt((attempt) => attempt + 1)}>Retry templates</button></div>}
        <button type="button" className="button wide" disabled={saving} onClick={() => setCreating(true)}>Create new metrology template</button>
      </>}
      {error && <p className="error-banner">{error}</p>}
    </aside>
  </div>;
}

export function MultiSampleRunGrid({ columns, primaryRun, onSaved, onAttachmentChanged = onSaved, readOnly = false,
  resume = false, requestedStep, openStep }: {
  columns: RunGridColumn[];
  primaryRun: SampleRun;
  onSaved: RefreshSamples;
  onAttachmentChanged?: () => Promise<void>;
  readOnly?: boolean;
  resume?: boolean;
  requestedStep?: string;
  openStep?: (sampleId: string, runId: string, stepId: string) => void;
}) {
  const rows = useMemo(() => buildRunGrid(columns), [columns]);
  const sampleCodes = useMemo(() => new Map(columns.map(c => [c.sample.id, c.sample.code])), [columns]);
  const currentRow = useMemo(() => findCurrentRunGridRow(rows), [rows]);
  // Use the same first unfinished row as Jump to current. The named shortcut
  // always targets one specific sample, independent of batch checkboxes.
  const cursor = useMemo(() => {
    if (!currentRow || readOnly || primaryRun.status !== "active") return null;
    const index = currentRow.unfinishedColumnIndexes[0];
    const column = columns[index];
    const step = currentRow.row.steps[index];
    if (!step || column?.run?.status !== "active") return null;
    const steps = rows.map(row => row.steps[index]).filter(Boolean);
    return {
      code: column.sample.code, step, index,
      key: `${currentRow.row.key}:${column.sample.id}`,
      number: steps.indexOf(step) + 1, total: steps.length,
    };
  }, [columns, currentRow, primaryRun.status, readOnly, rows]);
  const currentRowSignature = currentRow ? `${currentRow.row.key}:${currentRow.unfinishedColumnIndexes.join(",")}` : "";
  const sectionByStart = useMemo(
    () => new Map(visibleRunGridSections(rows).map((section, index) => [
      section.startIndex,
      { ...section, number: index + 1 },
    ])),
    [rows],
  );
  const mobileRunGrid = useMobileRunGrid();
  const [selected, setSelected] = useState(() => new Set(resume || requestedStep ? [] : columns.filter((column) => column.run).map((column) => column.sample.id)));
  // Keep a single mounted editor as the grid crosses the phone breakpoint.
  // Changing the portal target would also discard files and pending uploads.
  const [commonEditor, setCommonEditor] = useState<{ row: string; host: HTMLDivElement } | null>(null);
  const placeCommonEditor = useCallback((slot: HTMLDivElement | null) => {
    if (!commonEditor) return;
    if (slot) slot.appendChild(commonEditor.host);
    else commonEditor.host.remove();
  }, [commonEditor]);
  function toggleCommonEditor(row: string) {
    if (commonEditor) {
      if (!canCloseCommonComment(commonEditor.host)) return;
      commonEditor.host.querySelector<HTMLFormElement>("form[data-unsent-note]")?.reset();
    }
    setCommonEditor(commonEditor?.row === row ? null : { row, host: document.createElement("div") });
  }
  const [drawer, setDrawer] = useState<DrawerState>(null);
  const [metrologyDrawer, setMetrologyDrawer] = useState<MetrologyDrawerState>(null);
  const [deleteRequest, setDeleteRequest] = useState<DeleteRequest | null>(null);
  const [deleteError, setDeleteError] = useState("");
  const [recipeDetails, setRecipeDetails] = useState<RecipeDetailsState>(null);
  const [pendingAction, setPendingAction] = useState<string | null>(null);
  const [error, setError] = useState("");
  const [scrollState, setScrollState] = useState({ overflow: false, left: false, right: false });
  const [showStickyNames, setShowStickyNames] = useState(false);
  const [jumpButtonGeometry, setJumpButtonGeometry] = useState<JumpButtonGeometry>({ baseEligible: false, overlapsGrid: false });
  const [jumpDirectionAllowed, setJumpDirectionAllowed] = useState(true);
  const [highlightedCellKey, setHighlightedCellKey] = useState<string | null>(null);
  const card = useRef<HTMLElement>(null);
  const scroller = useRef<HTMLDivElement>(null);
  const fullHeader = useRef<HTMLDivElement>(null);
  const stickySampleTrack = useRef<HTMLDivElement>(null);
  const jumpButtonAnchor = useRef<HTMLDivElement>(null);
  const restoreJumpFocus = useRef(false);
  const rowAnchors = useRef(new Map<string, HTMLElement>());
  const stepCellAnchors = useRef(new Map<string, HTMLElement>());
  const jumpBaseEligible = useRef(false);
  const jumpScrollDirection = useRef<{ direction: -1 | 0 | 1; distance: number }>({ direction: 0, distance: 0 });
  const lastWindowScrollY = useRef(typeof window === "undefined" ? 0 : window.scrollY);
  const programmaticJump = useRef(false);
  const jumpSequence = useRef(0);
  const highlightTimer = useRef<number | null>(null);
  const closeRecipeDetails = useCallback(() => setRecipeDetails(null), []);

  const setDirectionAllowed = useCallback((allowed: boolean) => {
    setJumpDirectionAllowed((current) => current === allowed ? current : allowed);
  }, []);

  const resetJumpScrollDirection = useCallback(() => {
    jumpScrollDirection.current = { direction: 0, distance: 0 };
  }, []);

  const jumpOverlapsGrid = useCallback(() => {
    const node = scroller.current;
    const buttonNode = jumpButtonAnchor.current;
    const gridNode = node?.querySelector<HTMLElement>(".run-grid");
    if (!node || !buttonNode || !gridNode) return false;

    const buttonRect = buttonNode.getBoundingClientRect();
    const scrollerRect = node.getBoundingClientRect();
    const gridRect = gridNode.getBoundingClientRect();
    const contentLeft = Math.max(0, scrollerRect.left, gridRect.left);
    const contentRight = Math.min(window.innerWidth, scrollerRect.right, gridRect.right);
    const contentTop = Math.max(0, scrollerRect.top, gridRect.top);
    const contentBottom = Math.min(window.innerHeight, scrollerRect.bottom, gridRect.bottom);
    const overlapWidth = Math.min(buttonRect.right, contentRight) - Math.max(buttonRect.left, contentLeft);
    const overlapHeight = Math.min(buttonRect.bottom, contentBottom) - Math.max(buttonRect.top, contentTop);
    return overlapWidth > 6 && overlapHeight > 6;
  }, []);

  const syncJumpButton = useCallback(() => {
    const node = scroller.current;
    const target = currentRow;
    const rowNode = target ? rowAnchors.current.get(target.row.key) : null;
    const topbar = document.querySelector<HTMLElement>(".topbar");
    const stickyNames = card.current?.querySelector<HTMLElement>(".run-grid-sticky-names");
    const modalOpen = Boolean(document.querySelector('[role="dialog"][aria-modal="true"], [role="alertdialog"][aria-modal="true"]'));
    const activeElement = document.activeElement;
    const mobileEditorActive = mobileRunGrid && activeElement instanceof HTMLElement
      && activeElement.matches('textarea, select, [contenteditable]:not([contenteditable="false"]), input:not([type="checkbox"]):not([type="radio"]):not([type="button"]):not([type="submit"]):not([type="reset"])');
    let baseEligible = false;

    if (node && target && rowNode && !modalOpen && !mobileEditorActive) {
      const scrollerRect = node.getBoundingClientRect();
      const rowRect = rowNode.getBoundingClientRect();
      const viewportTop = Math.max(0, topbar?.getBoundingClientRect().bottom || 0)
        + (showStickyNames ? stickyNames?.offsetHeight || 36 : 0);
      const gridIntersectsViewport = scrollerRect.bottom > viewportTop + 1 && scrollerRect.top < window.innerHeight - 1;
      const sampleViewportLeft = Math.max(0, scrollerRect.left, Math.min(rowRect.right, scrollerRect.right));
      const sampleViewportRight = Math.min(window.innerWidth, scrollerRect.right);
      const unfinishedCells = target.unfinishedColumnIndexes.flatMap((columnIndex) => {
        const cell = stepCellAnchors.current.get(`${target.row.key}:${columns[columnIndex]?.sample.id}`);
        return cell ? [cell] : [];
      });
      const horizontallyClear = sampleViewportRight > sampleViewportLeft
        && unfinishedCells.some((cell) => {
          const rect = cell.getBoundingClientRect();
          const center = rect.left + rect.width / 2;
          return center >= sampleViewportLeft && center <= sampleViewportRight;
        });
      const usableHeight = Math.max(0, window.innerHeight - viewportTop);
      const tallRow = rowRect.height >= usableHeight - 32;
      const maximumWindowScroll = Math.max(0, Math.max(document.documentElement.scrollHeight, document.body.scrollHeight) - window.innerHeight);
      const tallRowTarget = clamp(window.scrollY + rowRect.top - viewportTop - 16, 0, maximumWindowScroll);
      const verticallyClear = tallRow
        ? Math.abs(window.scrollY - tallRowTarget) <= 2
        : rowRect.top >= viewportTop - 1 && rowRect.bottom <= window.innerHeight + 1;
      baseEligible = gridIntersectsViewport && unfinishedCells.length > 0 && !(verticallyClear && horizontallyClear);
    }

    const overlapsGrid = baseEligible && jumpOverlapsGrid();
    const wasBaseEligible = jumpBaseEligible.current;
    jumpBaseEligible.current = baseEligible;
    if ((baseEligible && !wasBaseEligible) || !overlapsGrid || window.scrollY <= 8) {
      resetJumpScrollDirection();
      setDirectionAllowed(true);
    }
    setJumpButtonGeometry((current) => (
      current.baseEligible === baseEligible && current.overlapsGrid === overlapsGrid
        ? current
        : { baseEligible, overlapsGrid }
    ));
  }, [columns, currentRow, jumpOverlapsGrid, mobileRunGrid, resetJumpScrollDirection, setDirectionAllowed, showStickyNames]);

  useEffect(() => {
    jumpSequence.current += 1;
    programmaticJump.current = false;
    setDirectionAllowed(true);
    resetJumpScrollDirection();
    setHighlightedCellKey(null);
    if (highlightTimer.current !== null) window.clearTimeout(highlightTimer.current);
    highlightTimer.current = null;
  }, [currentRow?.row.key, resetJumpScrollDirection, setDirectionAllowed]);

  useEffect(() => {
    const node = scroller.current;
    if (!node) return;
    let animationFrame = 0;
    const scheduleSync = () => {
      if (animationFrame) return;
      animationFrame = window.requestAnimationFrame(() => {
        animationFrame = 0;
        syncJumpButton();
      });
    };
    const onWindowScroll = () => {
      const nextScrollY = window.scrollY;
      const delta = nextScrollY - lastWindowScrollY.current;
      lastWindowScrollY.current = nextScrollY;
      scheduleSync();
      if (programmaticJump.current || !jumpBaseEligible.current || Math.abs(delta) < .5) return;

      const overlapsGrid = jumpOverlapsGrid();
      if (!overlapsGrid || nextScrollY <= 8) {
        resetJumpScrollDirection();
        setDirectionAllowed(true);
        return;
      }
      const button = jumpButtonAnchor.current?.querySelector("button");
      const preciseHover = window.matchMedia("(hover: hover) and (pointer: fine)").matches
        && Boolean(jumpButtonAnchor.current?.matches(":hover"));
      const keyboardFocus = Boolean(button?.matches(":focus-visible"));
      const buttonEngaged = preciseHover || keyboardFocus;
      if (buttonEngaged) return;

      const direction: -1 | 1 = delta > 0 ? 1 : -1;
      const accumulated = jumpScrollDirection.current.direction === direction
        ? jumpScrollDirection.current.distance + Math.abs(delta)
        : Math.abs(delta);
      jumpScrollDirection.current = { direction, distance: accumulated };
      if (direction === 1 && accumulated >= JUMP_SCROLL_DOWN_THRESHOLD) setDirectionAllowed(false);
      if (direction === -1 && accumulated >= JUMP_SCROLL_UP_THRESHOLD) setDirectionAllowed(true);
    };
    const onFocusChange = () => window.requestAnimationFrame(scheduleSync);
    const resizeObserver = new ResizeObserver(scheduleSync);
    const mutationObserver = new MutationObserver(scheduleSync);
    const rowNode = currentRow ? rowAnchors.current.get(currentRow.row.key) : null;
    const gridNode = node.querySelector<HTMLElement>(".run-grid");
    [card.current, node, gridNode, rowNode, jumpButtonAnchor.current].forEach((element) => {
      if (element) resizeObserver.observe(element);
    });
    currentRow?.unfinishedColumnIndexes.forEach((columnIndex) => {
      const cell = stepCellAnchors.current.get(`${currentRow.row.key}:${columns[columnIndex]?.sample.id}`);
      if (cell) resizeObserver.observe(cell);
    });
    mutationObserver.observe(document.body, { childList: true, subtree: true });
    lastWindowScrollY.current = window.scrollY;
    window.addEventListener("scroll", onWindowScroll, { passive: true });
    window.addEventListener("resize", scheduleSync);
    window.visualViewport?.addEventListener("resize", scheduleSync);
    node.addEventListener("scroll", scheduleSync, { passive: true });
    document.addEventListener("focusin", onFocusChange);
    document.addEventListener("focusout", onFocusChange);
    scheduleSync();
    return () => {
      if (animationFrame) window.cancelAnimationFrame(animationFrame);
      resizeObserver.disconnect();
      mutationObserver.disconnect();
      window.removeEventListener("scroll", onWindowScroll);
      window.removeEventListener("resize", scheduleSync);
      window.visualViewport?.removeEventListener("resize", scheduleSync);
      node.removeEventListener("scroll", scheduleSync);
      document.removeEventListener("focusin", onFocusChange);
      document.removeEventListener("focusout", onFocusChange);
    };
  }, [columns, currentRow, currentRowSignature, jumpOverlapsGrid, resetJumpScrollDirection, setDirectionAllowed, syncJumpButton]);

  useEffect(() => () => {
    jumpSequence.current += 1;
    if (highlightTimer.current !== null) window.clearTimeout(highlightTimer.current);
  }, []);

  useEffect(() => {
    const currentNode = scroller.current;
    const currentCard = card.current;
    const currentHeader = fullHeader.current;
    if (!currentNode || !currentCard || !currentHeader) return;
    const node: HTMLDivElement = currentNode;
    const cardNode: HTMLElement = currentCard;
    const headerNode: HTMLDivElement = currentHeader;
    function syncScrollState() {
      const overflow = node.scrollWidth > node.clientWidth + 1;
      const next = {
        overflow,
        left: overflow && node.scrollLeft > 1,
        right: overflow && node.scrollLeft + node.clientWidth < node.scrollWidth - 1,
      };
      setScrollState((current) => current.overflow === next.overflow && current.left === next.left && current.right === next.right ? current : next);
      stickySampleTrack.current?.style.setProperty("transform", `translate3d(${-node.scrollLeft}px, 0, 0)`);
    }
    function syncLayout() {
      const recipeHeader = node.querySelector<HTMLElement>(".run-grid-header.recipe-column");
      const sampleHeader = node.querySelector<HTMLElement>(".sample-column-header");
      const topbar = document.querySelector<HTMLElement>(".topbar");
      if (recipeHeader) cardNode.style.setProperty("--sticky-recipe-width", `${recipeHeader.getBoundingClientRect().width}px`);
      if (sampleHeader) cardNode.style.setProperty("--sticky-sample-width", `${sampleHeader.getBoundingClientRect().width}px`);
      cardNode.style.setProperty("--run-grid-sticky-top", `${Math.ceil(topbar?.getBoundingClientRect().bottom || 0)}px`);
      syncScrollState();
    }
    function syncStickyNames() {
      const topbar = document.querySelector<HTMLElement>(".topbar");
      const stickyTop = Math.ceil(topbar?.getBoundingClientRect().bottom || 0);
      const headerBottom = headerNode.getBoundingClientRect().bottom;
      const cardBottom = cardNode.getBoundingClientRect().bottom;
      const next = headerBottom <= stickyTop + 36 && cardBottom > stickyTop + 36;
      const jumpAnchor = jumpButtonAnchor.current;
      if (jumpAnchor?.classList.contains("mobile-docked") && jumpAnchor.contains(document.activeElement)
        && Boolean(jumpAnchor.closest(".run-grid-sticky-names")) !== next) restoreJumpFocus.current = true;
      setShowStickyNames((current) => current === next ? current : next);
      cardNode.style.setProperty("--run-grid-sticky-top", `${stickyTop}px`);
    }
    let animationFrame = 0;
    function scheduleStickySync() {
      if (animationFrame) return;
      animationFrame = window.requestAnimationFrame(() => {
        animationFrame = 0;
        syncStickyNames();
      });
    }
    syncLayout();
    syncStickyNames();
    node.addEventListener("scroll", syncScrollState, { passive: true });
    window.addEventListener("scroll", scheduleStickySync, { passive: true });
    window.addEventListener("resize", syncLayout);
    window.addEventListener("resize", scheduleStickySync);
    return () => {
      if (animationFrame) window.cancelAnimationFrame(animationFrame);
      node.removeEventListener("scroll", syncScrollState);
      window.removeEventListener("scroll", scheduleStickySync);
      window.removeEventListener("resize", syncLayout);
      window.removeEventListener("resize", scheduleStickySync);
    };
  }, [columns.length]);

  const availableColumns = columns.filter((column) => column.run);
  const allSelected = availableColumns.length > 0 && availableColumns.every((column) => selected.has(column.sample.id));

  function toggleColumn(sampleId: string) {
    setSelected((current) => {
      const next = new Set(current);
      if (next.has(sampleId)) next.delete(sampleId); else next.add(sampleId);
      return next;
    });
  }

  function scrollColumns(direction: -1 | 1) {
    const node = scroller.current;
    const sampleHeader = node?.querySelector<HTMLElement>(".sample-column-header");
    if (!node || !sampleHeader) return;
    const columnWidth = sampleHeader.getBoundingClientRect().width;
    const nextColumn = Math.round(node.scrollLeft / columnWidth) + direction;
    node.scrollTo({ left: Math.max(0, nextColumn * columnWidth), behavior: preferredScrollBehavior() });
  }

  function revealStep(point: StepLocation) {
    if (locateCell(columns, rows, point)) {
      void jumpToCurrent("step", point);
      return;
    }
    // The grid follows the primary plan. A different revision may contain
    // extra steps that can only be displayed with that sample as primary.
    const run = columns.find(c => c.sample.id === point.sampleId)?.run;
    if (openStep && run?.steps.some(s => s.id === point.stepId && s.planStatus === "current")) {
      openStep(point.sampleId, run.id, point.stepId);
    } else setError("This step is unavailable in the current plan.");
  }

  const position = useWorkspacePosition(columns, rows, resume, requestedStep,
    cursor ? { sampleId: columns[cursor.index].sample.id, stepId: cursor.step.id } : null,
    point => void jumpToCurrent("step", point));

  async function jumpToCurrent(destination?: "step" | "note", point?: StepLocation) {
    const node = scroller.current;
    const exact = locateCell(columns, rows, point ?? null);
    const freshTarget = point ? exact && { row: exact.row, unfinishedColumnIndexes: [exact.index] } : findCurrentRunGridRow(rows);
    const rowNode = freshTarget ? rowAnchors.current.get(freshTarget.row.key) : null;
    if (!node || !freshTarget || !rowNode) return;

    const unfinishedCells = freshTarget.unfinishedColumnIndexes.flatMap((columnIndex) => {
      if (!point && destination && cursor?.index !== columnIndex) return [];
      const column = columns[columnIndex];
      const key = column ? `${freshTarget.row.key}:${column.sample.id}` : "";
      const cell = key ? stepCellAnchors.current.get(key) : null;
      return cell ? [{ cell, columnIndex, key }] : [];
    });
    if (!unfinishedCells.length) return;

    // Focus inside the user gesture so a mobile keyboard can open. Never
    // redirect focus after the scroll, when the user may have moved on.
    const targetCell = unfinishedCells[0].cell;
    const note = destination === "note" ? targetCell.querySelector<HTMLTextAreaElement>("textarea[data-individual-note]:enabled") : null;
    if (destination) (note ?? targetCell).focus({ preventScroll: true });

    const scrollerRect = node.getBoundingClientRect();
    const rowRect = rowNode.getBoundingClientRect();
    const sampleViewportLeft = Math.max(0, scrollerRect.left, Math.min(rowRect.right, scrollerRect.right));
    const sampleViewportRight = Math.min(window.innerWidth, scrollerRect.right);
    if (sampleViewportRight <= sampleViewportLeft) return;
    const sampleViewportCenter = (sampleViewportLeft + sampleViewportRight) / 2;
    const visibleCells = unfinishedCells.filter(({ cell }) => {
      const rect = cell.getBoundingClientRect();
      const center = rect.left + rect.width / 2;
      return center >= sampleViewportLeft && center <= sampleViewportRight;
    });
    const candidates = visibleCells.length ? visibleCells : unfinishedCells;
    let chosenCell = candidates[0];
    let chosenDistance = Number.POSITIVE_INFINITY;
    for (const candidate of candidates) {
      const rect = candidate.cell.getBoundingClientRect();
      const center = rect.left + rect.width / 2;
      const distance = visibleCells.length
        ? Math.abs(center - sampleViewportCenter)
        : center < sampleViewportLeft
          ? sampleViewportLeft - center
          : center > sampleViewportRight
            ? center - sampleViewportRight
            : 0;
      if (distance < chosenDistance) {
        chosenCell = candidate;
        chosenDistance = distance;
      }
    }

    const topbarBottom = Math.max(0, document.querySelector<HTMLElement>(".topbar")?.getBoundingClientRect().bottom || 0);
    const stickyNames = card.current?.querySelector<HTMLElement>(".run-grid-sticky-names");
    const stickyNamesHeight = stickyNames?.offsetHeight || 36;
    const documentHeight = Math.max(document.documentElement.scrollHeight, document.body.scrollHeight);
    const maximumWindowScroll = Math.max(0, documentHeight - window.innerHeight);
    const absoluteRowTop = window.scrollY + rowRect.top;
    const fullHeaderRect = fullHeader.current?.getBoundingClientRect();
    const cardRect = card.current?.getBoundingClientRect();
    const absoluteHeaderBottom = fullHeaderRect ? window.scrollY + fullHeaderRect.bottom : 0;
    const absoluteCardBottom = cardRect ? window.scrollY + cardRect.bottom : 0;

    function verticalTarget(stickyNamesVisible: boolean) {
      const usableTop = topbarBottom + (stickyNamesVisible ? stickyNamesHeight : 0);
      if (note) {
        const rect = note.getBoundingClientRect();
        return clamp(window.scrollY + rect.top + rect.height / 2 - (usableTop + window.innerHeight) / 2, 0, maximumWindowScroll);
      }
      const usableHeight = Math.max(0, window.innerHeight - usableTop);
      const tallRow = rowRect.height >= usableHeight - 32;
      const desired = tallRow
        ? absoluteRowTop - usableTop - 16
        : absoluteRowTop + rowRect.height / 2 - (usableTop + window.innerHeight) / 2;
      return clamp(desired, 0, maximumWindowScroll);
    }

    function stickyNamesWillShowAt(windowScrollY: number) {
      if (!fullHeaderRect || !cardRect) return false;
      return absoluteHeaderBottom - windowScrollY <= topbarBottom + stickyNamesHeight
        && absoluteCardBottom - windowScrollY > topbarBottom + stickyNamesHeight;
    }

    let windowTarget = verticalTarget(false);
    let predictedStickyNames = stickyNamesWillShowAt(windowTarget);
    windowTarget = verticalTarget(predictedStickyNames);
    const revisedStickyNames = stickyNamesWillShowAt(windowTarget);
    if (revisedStickyNames !== predictedStickyNames) {
      predictedStickyNames = revisedStickyNames;
      windowTarget = verticalTarget(predictedStickyNames);
    }

    const chosenRect = chosenCell.cell.getBoundingClientRect();
    const chosenCenter = chosenRect.left + chosenRect.width / 2;
    const shouldScrollHorizontally = visibleCells.length === 0 || Boolean(destination
      && (chosenRect.left < sampleViewportLeft || chosenRect.right > sampleViewportRight));
    const horizontalTarget = shouldScrollHorizontally
      ? clamp(node.scrollLeft + chosenCenter - sampleViewportCenter, 0, Math.max(0, node.scrollWidth - node.clientWidth))
      : node.scrollLeft;
    const reducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    const behavior: ScrollBehavior = reducedMotion ? "auto" : "smooth";
    const sequence = jumpSequence.current + 1;
    jumpSequence.current = sequence;
    programmaticJump.current = true;
    setHighlightedCellKey(null);
    if (highlightTimer.current !== null) window.clearTimeout(highlightTimer.current);
    highlightTimer.current = null;

    window.scrollTo({ top: windowTarget, behavior });
    if (shouldScrollHorizontally) node.scrollTo({ left: horizontalTarget, behavior });

    if (reducedMotion) {
      await new Promise<void>((resolve) => window.requestAnimationFrame(() => window.requestAnimationFrame(() => resolve())));
    } else {
      await waitForScrollToSettle(node);
    }
    if (jumpSequence.current !== sequence) return;

    programmaticJump.current = false;
    lastWindowScrollY.current = window.scrollY;
    resetJumpScrollDirection();
    setHighlightedCellKey(chosenCell.key);
    highlightTimer.current = window.setTimeout(() => {
      setHighlightedCellKey((current) => current === chosenCell.key ? null : current);
      highlightTimer.current = null;
    }, JUMP_HIGHLIGHT_DURATION);
    window.requestAnimationFrame(syncJumpButton);
  }

  async function confirmSteps(rowKey: string, entries: Array<{ column: RunGridColumn; step: RunStep }>) {
    const eligible = entries.filter(({ column, step }) => selected.has(column.sample.id) && ["pending", "in_progress"].includes(step.status));
    if (!eligible.length) return;
    setPendingAction(`confirm:${rowKey}`); setError("");
    try {
      const targets = eligible.map(({ column, step }) => target(column, step));
      const affectedSampleIds = [...new Set(targets.map(({ sampleId }) => sampleId))];
      await api.confirmRunSteps({ targets });
      await onSaved(affectedSampleIds);
    } catch (error) { setError((error as Error).message); }
    finally { setPendingAction(null); }
  }

  async function confirmDelete() {
    if (!deleteRequest) return;
    const actionKey = deleteRequest.kind === "execution_asset"
      ? `delete-asset:${deleteRequest.step.id}:${deleteRequest.assetId ?? deleteRequest.assetKey}`
      : `delete:${deleteRequest.comment.id}:${deleteRequest.kind}`;
    setPendingAction(actionKey); setDeleteError(""); setError("");
    try {
      if (deleteRequest.kind === "comment") {
        if (deleteRequest.comment.submissionId) await api.deleteCommentSubmission(deleteRequest.comment.submissionId);
        else await api.deleteRunStepComment(deleteRequest.comment.id);
      }
      else if (deleteRequest.kind === "comment_asset") await api.deleteRunStepCommentAsset(deleteRequest.comment.id);
      else await api.deleteRunStepAsset(deleteRequest.column.sample.id, deleteRequest.column.run!.id, deleteRequest.step.id, deleteRequest.assetId ? { assetId: deleteRequest.assetId } : deleteRequest.assetKey);
      setDeleteRequest(null);
      await onSaved();
    } catch (error) { setDeleteError((error as Error).message); }
    finally { setPendingAction(null); }
  }

  async function markDone(column: RunGridColumn, step: RunStep) {
    setPendingAction(`done:${step.id}`); setError("");
    try {
      await api.updateRunStep(column.sample.id, column.run!.id, step.id, {
        status: "done",
        title: step.title,
        toolName: step.toolName || "",
        parametersText: step.parametersText || "",
        commentsText: step.commentsText || "",
        deviationNote: step.deviationNote || "",
        notes: step.notes || "",
        expectedUpdatedAt: step.updatedAt,
      });
      await onSaved([column.sample.id]);
    } catch (error) { setError((error as Error).message); }
    finally { setPendingAction(null); }
  }

  async function verifyState(column: RunGridColumn, step: RunStep, result: "matched" | "mismatched", note = "") {
    if (!column.run) return;
    setPendingAction(`verify:${step.id}`); setError("");
    try {
      await api.verifyState(column.sample.id, column.run.id, step.id, {
        result, note, expectedUpdatedAt: step.updatedAt,
        completeStep: ["pending", "in_progress"].includes(step.status),
      });
    } catch (verificationError) {
      if (result === "matched") {
        setError((verificationError as Error).message);
        return;
      }
      throw verificationError;
    } finally {
      setPendingAction(null);
    }
    try {
      await onSaved([column.sample.id]);
    } catch (refreshError) {
      setError((refreshError as Error).message);
    }
  }

  function renderStepContent(column: RunGridColumn, step: RunStep) {
    return <StepCell
      column={column}
      step={step}
      assistantDraft={cursor?.step === step && columns[cursor.index] === column && !pendingAction && !drawer && !metrologyDrawer
        ? { label: cursor.code + " · " + step.title, reveal: () => void jumpToCurrent("note") }
        : undefined}
      pendingAction={pendingAction}
      onDone={() => void markDone(column, step)}
      onVerifyMatched={() => void verifyState(column, step, "matched")}
      onVerifyMismatch={(note) => verifyState(column, step, "mismatched", note)}
      commentContext={{ kind: "run_steps", scope: "individual", targets: [target(column, step)] }}
      onCommentSubmitted={onSaved}
      onAttachmentChanged={onAttachmentChanged}
      onDeleteComment={(comment) => { setDeleteError(""); setDeleteRequest({ kind: "comment", comment, common: false }); }}
      onDeleteCommentAsset={(comment) => { setDeleteError(""); setDeleteRequest({ kind: "comment_asset", comment, common: false }); }}
      onDeleteExecutionAsset={(selector) => { setDeleteError(""); setDeleteRequest({ kind: "execution_asset", assetKey: typeof selector === "string" ? selector : "", ...(typeof selector === "string" ? {} : selector), column, step }); }}
      onEdit={() => setDrawer({ mode: "edit", column, step })}
      onAddFabrication={() => setDrawer({ mode: "add", column, afterStepId: step.id })}
      onAddMetrology={(returnFocusRef) => setMetrologyDrawer({ column, afterStepId: step.id, returnFocusRef })}
      allowAdd={primaryRun.runKind === "process"}
      readOnly={runStepIsReadOnly(readOnly, primaryRun.status === "complete", step)}
    />;
  }

  const layoutClass = `sample-count-${Math.min(columns.length, 4)}`;
  const jumpButtonVisible = Boolean(currentRow && jumpButtonGeometry.baseEligible
    && (!jumpButtonGeometry.overlapsGrid || jumpDirectionAllowed));
  useLayoutEffect(() => {
    if (!restoreJumpFocus.current) return;
    if (!currentRow || (document.activeElement !== document.body && !jumpButtonAnchor.current?.contains(document.activeElement))) {
      restoreJumpFocus.current = false;
      return;
    }
    if (!jumpButtonVisible) return;
    restoreJumpFocus.current = false;
    jumpButtonAnchor.current?.querySelector("button")?.focus({ preventScroll: true });
  }, [mobileRunGrid, showStickyNames, jumpButtonVisible, currentRow]);
  const jumpButton = !currentRow ? null : (
    <div
      ref={jumpButtonAnchor}
      className={`jump-to-current-anchor${mobileRunGrid ? " mobile-docked" : ""}${jumpButtonVisible ? " is-visible" : ""}`}
      aria-hidden={!jumpButtonVisible}
    >
      <button
        type="button"
        title="Jump to current"
        aria-label="Jump to current"
        tabIndex={jumpButtonVisible ? 0 : -1}
        onClick={(event) => {
          if (event.detail > 0) event.currentTarget.blur();
          void jumpToCurrent();
        }}
      >
        <JumpToCurrentIcon />
      </button>
    </div>
  );
  return <>
  <article className={`run-grid-card ${layoutClass}`} ref={card}>
    <div className="run-grid-toolbar">
      <div className="run-grid-identity"><h3 className="card-title">{primaryRun.templateName}{primaryRun.runKind === "process" ? ` v${primaryRun.templateVersion}` : ""}</h3><p className="run-grid-run-meta">{primaryRun.runKind === "metrology" ? "Metrology" : `${primaryRun.templateType} · plan r${primaryRun.planRevisionNumber}`} · run {primaryRun.sequenceNo}</p></div>
      <div className="grid-scroll-buttons" aria-label="Sample columns">{scrollState.overflow && <button type="button" disabled={!scrollState.left} onClick={() => scrollColumns(-1)} aria-label="Scroll sample columns left">←</button>}<span>{columns.length} sample{columns.length === 1 ? "" : "s"}</span>{scrollState.overflow && <button type="button" disabled={!scrollState.right} onClick={() => scrollColumns(1)} aria-label="Scroll sample columns right">→</button>}</div>
      {position.message && <p className="workspace-resume-status" role="status">{position.message}</p>}
      {cursor ? <div className="current-run-step">
        <div role="status" aria-atomic="true">
          <small>Current step · {cursor.number} of {cursor.total} · {cursor.step.status.replace("_", " ")}</small>
          <div className="current-step-target">
            <strong title={cursor.step.title}>{cursor.step.title}</strong>
            <span>{cursor.code}</span>
          </div>
        </div>
        <div className="current-step-actions">
          <button type="button" className="button compact-button" onClick={() => void jumpToCurrent("step")}
            aria-label={`View step for ${cursor.code}`}>View step</button>
          <button type="button" className="button compact-button" onClick={() => void jumpToCurrent("note")}
            aria-label={`Write note for ${cursor.code}`} disabled={pendingAction !== null}>Write note</button>
        </div>
      </div> : !readOnly && primaryRun.status === "active" && !currentRow && rows.length > 0 &&
        <p className="current-run-step" role="status">No unfinished steps in this view.{primaryRun.runKind === "process" && " Use Run actions to finish the run."}</p>}
      <RunReviewTools columns={columns} reveal={revealStep} />
      <div className="run-grid-navigation-row">
        <details className="processing-grid-guidance"><summary>{primaryRun.runKind === "metrology" ? "Record and batch help" : "Plan and batch help"}</summary><div><p>{primaryRun.runKind === "metrology" ? "A standalone result record; it does not change the sample structure." : primaryRun.status === "active" ? "Plan on the left; actual execution stays in each sample column." : `${primaryRun.status} run · preserved in the sample chain`}</p><p>Common actions use checked samples</p>{cursor && <p>Write note opens the individual comment for the named sample. Press Ctrl or ⌘ + Enter to add it. Enter alone starts a new line.</p>}</div></details>
        <div className="mobile-jump-dock">{mobileRunGrid && !showStickyNames ? jumpButton : null}</div>
      </div>
    </div>
    {error && <p className="error-banner grid-error" role="alert">{error}</p>}
    <div className={`run-grid-sticky-names${showStickyNames ? " visible" : ""}`}>
      <div className="sticky-recipe-name" aria-hidden="true">{primaryRun.runKind === "metrology" ? "Metrology" : "Process plan"}</div>
      <div className="sticky-sample-viewport" aria-hidden="true">
        <div className="sticky-sample-track" ref={stickySampleTrack}>
          {columns.map((column) => <div className="sticky-sample-name" key={`sticky:${column.sample.id}`} title={`${column.sample.title} · ${column.sample.code}`}>{column.sample.title}</div>)}
        </div>
      </div>
      <div className="mobile-jump-dock">{mobileRunGrid && showStickyNames ? jumpButton : null}</div>
    </div>
    <div className="run-grid-scroll" ref={scroller}>
      <div className="run-grid" style={{ "--sample-columns": columns.length } as React.CSSProperties}>
        <div className="run-grid-header recipe-column" ref={fullHeader}>
          <strong>{primaryRun.runKind === "metrology" ? "Record type" : "Process plan"}</strong>
        </div>
        {columns.map((column) => <div className="run-grid-header sample-column-header" key={column.sample.id}>
          <label><input type="checkbox" checked={selected.has(column.sample.id)} disabled={!column.run || readOnly} onChange={() => toggleColumn(column.sample.id)} /><span><strong>{column.sample.title}</strong><small>{column.sample.code}</small></span></label>
          {!column.run && <em>No matching run</em>}
        </div>)}

        <div className="bulk-selector recipe-column">
          <label><input type="checkbox" checked={allSelected} disabled={readOnly} onChange={() => setSelected(allSelected ? new Set() : new Set(availableColumns.map((column) => column.sample.id)))} />{readOnly ? "Read only" : allSelected ? "Clear all" : "Select all"}</label>
        </div>
        {columns.map((column) => <div className="bulk-selector" key={`selected:${column.sample.id}`}>{column.run && <small>{selected.has(column.sample.id) ? "Included in common actions" : "Individual only"}</small>}</div>)}

        {rows.map((row, rowIndex) => {
          const section = sectionByStart.get(rowIndex);
          const entries = row.steps.flatMap((step, columnIndex) => step ? [{ step, column: columns[columnIndex] }] : []);
          const commonGroups = new Map<string, CommonCommentGroup>();
          entries.forEach(({ step, column }) => step.comments.filter((comment) => comment.scope === "common").forEach((comment) => {
            const key = comment.operationGroupId || comment.id;
            const existing = commonGroups.get(key);
            if (existing) existing.codes.push(column.sample.code); else commonGroups.set(key, { comment, codes: [column.sample.code] });
          }));
          const commonRecovery = recoverableFromComments([...commonGroups.values()].map(({ comment }) => comment));
          const readyCommonGroups = [...commonGroups.values()].filter(({ comment }) => (comment.status ?? "ready") === "ready");
          const commonTargets = entries.filter(({ column }) => selected.has(column.sample.id)).map(({ column, step }) => target(column, step));
          const hasCommonContent = readyCommonGroups.length > 0 || commonRecovery.length > 0;
          const commonCommentsOpen = commonEditor?.row === row.key;
          const draftSource = JSON.stringify(["common", ...row.steps.map((step, i) =>
            [columns[i].sample.id, columns[i].run?.id, step?.id])]);
          const rowTarget = entries.find(({column}) => selected.has(column.sample.id)) ?? entries[0];
          const rememberRow = () => {
            if (rowTarget) position.remember({ sampleId: rowTarget.column.sample.id, stepId: rowTarget.step.id });
          };
          const eligibleCount = entries.filter(({ column, step }) => selected.has(column.sample.id) && ["pending", "in_progress"].includes(step.status)).length;
          const recipeNumber = rows.slice(0, rowIndex + 1).filter((candidate) => candidate.kind === "template").length;
          const rowLeadStep = row.steps.find((step): step is RunStep => Boolean(step));
          const stepName = row.recipeStep?.plannedTitle || row.recipeStep?.title || rowLeadStep?.title || "Process step";
          const supportsCommonActions = row.kind === "template" || row.kind === "metrology";
          const commonCommentContext = row.kind === "metrology" ? "metrology" : "process-plan";
          return <Fragment key={row.key}>
            {section && <>
              <div className="run-grid-section-mobile-index recipe-column">Section {section.number}</div>
              <div className="run-grid-section-mobile-name" title={section.label}>{section.label}</div>
              <div className="run-grid-section-name recipe-column" title={section.label}>{section.label}</div>
              {columns.map((column, columnIndex) => {
                const progress = runGridSectionProgress(rows, section, columnIndex);
                const complete = progress.total > 0 && progress.completed === progress.total && !progress.blocked;
                const label = progress.total
                  ? `${section.label}: ${progress.completed} of ${progress.total} steps complete${progress.blocked ? "; blocked" : ""}`
                  : `${section.label}: no matching steps`;
                return <div
                  className={`run-grid-section-progress${progress.blocked ? " blocked" : ""}${complete ? " complete" : ""}${progress.total ? "" : " empty"}`}
                  key={`section:${section.key}:${column.sample.id}`}
                  role="progressbar"
                  aria-label={label}
                  aria-valuemin={0}
                  aria-valuemax={progress.total}
                  aria-valuenow={progress.completed}
                  title={label}
                  style={{ "--section-progress": `${progress.percent}%` } as React.CSSProperties}
                >
                  <span className="run-grid-section-progress-track">
                    {progress.total > 0 && <span className="run-grid-section-progress-label">{progress.percent}%</span>}
                  </span>
                </div>;
              })}
            </>}
            <div className="run-grid-row" style={{ display: "contents" }}>
            <div
              ref={(node) => {
                if (node) rowAnchors.current.set(row.key, node);
                else rowAnchors.current.delete(row.key);
              }}
              onPointerDown={rememberRow} onFocusCapture={rememberRow}
              className={`recipe-cell recipe-column${row.kind === "ad_hoc" ? " additional-step-recipe-cell" : ""}${row.kind === "metrology" ? " metrology-recipe-cell" : ""}`}
            >
              {row.kind !== "template" ? <div className={`recipe-step-heading additional-step-heading${row.kind === "metrology" ? " metrology-step-heading" : ""}`}><span>{row.kind === "metrology" ? "M" : "+"}</span><div><strong>{row.kind === "metrology" ? "Metrology" : "Additional step"}</strong><small>{row.kind === "metrology" ? rowLeadStep?.title : "Not part of the process template"}</small></div></div> : <>
              <div className="recipe-step-heading recipe-step-heading-desktop"><span>{recipeNumber}</span><div><strong>{row.recipeStep?.plannedTitle || row.recipeStep?.title}</strong>{row.recipeStep?.plannedToolName && <small>{row.recipeStep.plannedToolName}</small>}</div></div>
              {row.recipeStep && <button type="button" className="recipe-step-heading recipe-details-trigger" onClick={() => setRecipeDetails({ step: row.recipeStep!, number: recipeNumber })} aria-label={`View process-step details for ${row.recipeStep.plannedTitle || row.recipeStep.title}`} title={row.recipeStep.plannedTitle || row.recipeStep.title}><span className="recipe-step-number">{recipeNumber}</span><strong>{row.recipeStep.plannedTitle || row.recipeStep.title}</strong><svg className="recipe-details-chevron" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" focusable="false"><path d="m9 6 6 6-6 6" /></svg></button>}
              <div className="recipe-content-split recipe-desktop-details"><div>{row.recipeStep?.plannedParametersText && <div className="recipe-field"><small>Parameters</small><p>{row.recipeStep.plannedParametersText}</p></div>}{row.recipeStep?.plannedCommentsText && <div className="recipe-field"><small>Plan note</small><p>{row.recipeStep.plannedCommentsText}</p></div>}</div>{row.recipeStep && <DiagramGallery keys={row.recipeStep.plannedImageKeys} images={row.recipeStep.plannedImages} label={`Plan diagram for ${row.recipeStep.title}`} size="wide" />}</div>
              </>}
              {supportsCommonActions && <>
              {!readOnly && <div className="recipe-actions">
                <button type="button" className="button primary compact-button recipe-icon-action" title={pendingAction === `confirm:${row.key}` ? "Saving…" : `Confirm ${eligibleCount} selected sample step${eligibleCount === 1 ? "" : "s"} as done`} aria-label={pendingAction === `confirm:${row.key}` ? "Saving confirmed steps" : `Confirm ${eligibleCount} selected sample step${eligibleCount === 1 ? "" : "s"} as done`} aria-busy={pendingAction === `confirm:${row.key}`} disabled={!eligibleCount || pendingAction !== null} onClick={() => void confirmSteps(row.key, entries)}><ProcessingActionIcon name="done" /><span className="recipe-action-label">{pendingAction === `confirm:${row.key}` ? "Saving…" : `Done · ${eligibleCount}`}</span></button>
                <ProcessPlanCommentButton
                  commentCount={readyCommonGroups.length}
                  hasContent={hasCommonContent}
                  expanded={commonCommentsOpen}
                  disabled={!commonTargets.length && !(mobileRunGrid && hasCommonContent)}
                  context={commonCommentContext}
                  onClick={() => toggleCommonEditor(row.key)}
                />
              </div>}
              {readOnly && hasCommonContent && <div className="mobile-recipe-comment-action">
                <ProcessPlanCommentButton
                  commentCount={readyCommonGroups.length}
                  hasContent
                  expanded={commonCommentsOpen}
                  disabled={false}
                  context={commonCommentContext}
                  onClick={() => toggleCommonEditor(row.key)}
                />
              </div>}
              {!readOnly && !commonCommentsOpen && <SharedDraftHint source={draftSource} codes={sampleCodes} onOpen={() => toggleCommonEditor(row.key)} />}
              {!readOnly && commonCommentsOpen && createPortal(<CommentComposer
                label="Add to checked samples"
                draftSource={draftSource} draftSampleCodes={sampleCodes}
                sourceKey={`common-row:${row.key}`}
                context={{ kind: "run_steps", scope: "common", targets: commonTargets }}
                adaptiveToolbarLayout={!mobileRunGrid}
                onCancel={() => toggleCommonEditor(row.key)}
                onSubmitted={async affectedSampleIds => {
                  await onSaved(affectedSampleIds);
                  if (commonCommentCanFinish(commonEditor.host)) {
                    setCommonEditor(current => current === commonEditor ? null : current);
                  }
                }}
              />, commonEditor.host)}
              {!mobileRunGrid && <div className="process-plan-comment-inline">
                {!readOnly && commonCommentsOpen && <div ref={placeCommonEditor} />}
                {!readOnly && commonCommentsOpen && !commonTargets.length &&
                  <p className="muted">Check a sample to submit this comment.</p>}
                <CommentSubmissionRecovery localSourceKey={!readOnly && commonCommentsOpen && !mobileRunGrid ? `common-row:${row.key}` : undefined} submissions={commonRecovery} onSubmitted={onSaved} />
                {readyCommonGroups.length > 0 && <div className="common-comments">
                  <small>Common execution comments</small>
                  {readyCommonGroups.map(({ comment, codes }) => <CommentCard
                  key={comment.operationGroupId || comment.id}
                  comment={comment}
                  common
                  meta={`${codes.join(", ")} · ${comment.actorEmail || "Unknown user"} · ${new Date(comment.createdAt).toLocaleString()}`}
                  imageLabel="Common comment photo"
                  onChanged={readOnly ? undefined : onAttachmentChanged}
                  onDelete={() => { setDeleteError(""); setDeleteRequest({ kind: "comment", comment, common: true }); }}
                  onDeleteAsset={(comment.assetKey || comment.assetUrl) ? () => { setDeleteError(""); setDeleteRequest({ kind: "comment_asset", comment, common: true }); } : undefined}
                  />)}
                </div>}
              </div>}
              {mobileRunGrid && commonCommentsOpen && <ProcessPlanCommentDialog
                sourceKey={`common-row:${row.key}`}
                editorSlot={placeCommonEditor}
                stepName={stepName}
                commentContext={commonCommentContext}
                targets={commonTargets}
                comments={readyCommonGroups}
                recovery={commonRecovery}
                readOnly={readOnly}
                onClose={() => toggleCommonEditor(row.key)}
                onSubmitted={onSaved}
                onAttachmentChanged={onAttachmentChanged}
                onDelete={(comment) => { setDeleteError(""); setDeleteRequest({ kind: "comment", comment, common: true }); }}
                onDeleteAsset={(comment) => { setDeleteError(""); setDeleteRequest({ kind: "comment_asset", comment, common: true }); }}
              />}
              </>}
            </div>
            {columns.map((column, columnIndex) => {
              const step = row.steps[columnIndex];
              const cellKey = `${row.key}:${column.sample.id}`;
              return <div
                ref={(node) => {
                  if (node) stepCellAnchors.current.set(cellKey, node);
                  else stepCellAnchors.current.delete(cellKey);
                }}
                className={`sample-step-cell${step ? ` step-status-${step.status}` : " empty-cell"}${row.kind === "ad_hoc" ? " additional-step-cell" : ""}${row.kind === "metrology" ? " metrology-step-cell" : ""}${highlightedCellKey === cellKey ? " jump-current-highlight" : ""}`}
                {...(step ? {
                  tabIndex: -1, role: "group", "aria-current": cursor?.key === cellKey ? "step" as const : undefined,
                  "aria-label": `${column.sample.code} · ${step.title}`,
                  onFocusCapture: () => position.remember({ sampleId: column.sample.id, stepId: step.id }),
                  onPointerDown: () => position.remember({ sampleId: column.sample.id, stepId: step.id }),
                } : {})}
                key={cellKey}
              >
                {step ? renderStepContent(column, step) : <span className="not-applicable">—</span>}
              </div>;
            })}
            </div>
          </Fragment>;
        })}
      </div>
    </div>
    {drawer && <StepDrawer key={`${drawer.mode}:${drawer.mode === "edit" ? drawer.step.id : `${drawer.column.sample.id}:${drawer.afterStepId || "first"}`}`} state={drawer} onClose={() => setDrawer(null)} onSaved={() => onSaved([drawer.column.sample.id])} />}
    {metrologyDrawer && <MetrologyPickerDrawer key={`${metrologyDrawer.column.sample.id}:${metrologyDrawer.afterStepId || "first"}`} state={metrologyDrawer} onClose={() => setMetrologyDrawer(null)} onSaved={() => onSaved([metrologyDrawer.column.sample.id])} />}
    {recipeDetails && <RecipeDetailsSheet state={recipeDetails} onClose={closeRecipeDetails} />}
    {deleteRequest && <ConfirmDeleteDialog
      title={deleteRequest.kind === "comment" ? (deleteRequest.comment.submissionId ? "Move this Comment to trash?" : "Delete this comment?") : deleteRequest.kind === "comment_asset" ? "Delete this comment attachment?" : "Delete this run attachment?"}
      description={deleteRequest.kind === "comment"
        ? (deleteRequest.comment.submissionId ? `${deleteRequest.common ? "This common Comment will be hidden from every target. " : "This Comment will be hidden from this step. "}The Comment and its attachments are retained in Trash for 30 days; the audit history remains.` : deleteRequest.common ? "This common comment will be removed from every sample included when it was added. The audit history will remain." : "This comment will be removed from this sample step. The audit history will remain.")
        : deleteRequest.kind === "comment_asset"
          ? (deleteRequest.common ? "The attached image will be removed from every copy of this common comment; the text and audit history will remain." : "The attached image will be removed; the comment text and audit history will remain.")
          : "Only this attachment will be detached from the execution step. The Run, step, status, and textual Timeline history remain. Its bytes have a guaranteed 24-hour recovery window; later recovery depends on whether cleanup has begun."}
      summary={deleteRequest.kind === "execution_asset" ? deleteRequest.step.title : deleteRequest.comment.body.trim() || "Image attachment"}
      deleting={pendingAction !== null && pendingAction.startsWith("delete")}
      error={deleteError}
      appendIrreversibleWarning={deleteRequest.kind === "comment" && !deleteRequest.comment.submissionId}
      eyebrow={deleteRequest.kind === "comment" ? (deleteRequest.comment.submissionId ? "Move Comment to trash" : "Delete comment") : "Remove attachment"}
      confirmLabel={deleteRequest.kind === "comment" ? (deleteRequest.comment.submissionId ? "Move Comment to trash" : "Delete comment") : deleteRequest.kind === "execution_asset" ? "Delete run attachment" : "Remove attachment"}
      onCancel={() => { setDeleteRequest(null); setDeleteError(""); }}
      onConfirm={() => void confirmDelete()}
    />}
  </article>
  {typeof document !== "undefined" && !mobileRunGrid && jumpButton ? createPortal(jumpButton, document.body) : null}
  </>;
}

function StepCell({ column, step, assistantDraft, pendingAction, onDone, onVerifyMatched, onVerifyMismatch, commentContext, onCommentSubmitted, onAttachmentChanged, onDeleteComment, onDeleteCommentAsset, onDeleteExecutionAsset, onEdit, onAddFabrication, onAddMetrology, allowAdd, readOnly }: {
  column: RunGridColumn; step: RunStep; pendingAction: string | null;
  assistantDraft?: { label: string; reveal: () => void };
  onDone: () => void; onVerifyMatched: () => void; onVerifyMismatch: (note: string) => Promise<void>;
  commentContext: Extract<CreateCommentSubmissionInput["context"], { kind: "run_steps" }>;
  onCommentSubmitted: RefreshSamples;
  onAttachmentChanged: () => Promise<void>;
  onDeleteComment: (comment: RunStepComment) => void; onDeleteCommentAsset: (comment: RunStepComment) => void; onDeleteExecutionAsset: (selector: string | { assetId: string }) => void; onEdit: () => void;
  onAddFabrication: () => void; onAddMetrology: (returnFocusRef: RefObject<HTMLButtonElement | null>) => void; allowAdd: boolean; readOnly: boolean;
}) {
  const individualComments = step.comments.filter((comment) => comment.scope === "individual");
  const recoverableComments = recoverableFromComments(individualComments);
  const readyComments = individualComments.filter((comment) => (comment.status ?? "ready") === "ready");
  const [showStateActions, setShowStateActions] = useState(false);
  const [showAddActions, setShowAddActions] = useState(false);
  const addActionRef = useRef<HTMLButtonElement>(null);
  const [showMismatchDialog, setShowMismatchDialog] = useState(false);
  const actionsLocked = pendingAction !== null;
  const pendingForStep = pendingRunStepActionTargets(pendingAction, step.id);
  const lockedByAnotherStep = actionsLocked && !pendingForStep;
  const metrology = step.entryKind === "metrology";
  return <>
    <div className="cell-status-row">
      <div className={`cell-state cell-state-${step.status}`}><span className={step.status === "done" ? "done-mark" : "state-symbol"}><StepStatusIcon status={step.status} /></span><strong>{step.status.replace("_", " ")}</strong></div>
      <div className="cell-badges">{metrology ? <span className="change-badge metrology-badge">Metrology</span> : step.origin === "ad_hoc" && <span className="change-badge">Ad hoc</span>}{step.stateVerification && <span className={`verification-badge ${step.stateVerification.result}`}>{step.stateVerification.result === "matched" ? "Verified" : "Mismatch"} · {step.stateVerification.coveredRunStepIds.length}</span>}</div>
    </div>
    {!readOnly && <div className={`cell-actions${metrology ? " metrology-cell-actions" : ""}`}>
      <button type="button" className="done-action" aria-busy={pendingAction === `done:${step.id}`} data-background-locked={lockedByAnotherStep && step.status !== "done" || undefined} disabled={actionsLocked || step.status === "done"} onClick={onDone}>{pendingAction === `done:${step.id}` ? "Saving…" : "Done"}</button>
      <button type="button" data-background-locked={lockedByAnotherStep || undefined} disabled={actionsLocked} onClick={onEdit}>Correct</button>
      {allowAdd && <button ref={addActionRef} type="button" className="add-entry-action" title="Add after this entry" aria-label="Add after this entry" aria-expanded={showAddActions} data-background-locked={lockedByAnotherStep && column.run?.status === "active" || undefined} disabled={actionsLocked || column.run?.status !== "active"} onClick={() => { setShowStateActions(false); setShowAddActions((shown) => !shown); }}>Add ▾</button>}
      {!metrology && <button type="button" aria-busy={pendingAction === `verify:${step.id}`} data-background-locked={lockedByAnotherStep || undefined} disabled={actionsLocked} aria-expanded={showStateActions} onClick={() => { setShowAddActions(false); setShowStateActions((shown) => !shown); }}>{pendingAction === `verify:${step.id}` ? "Saving…" : "State ▾"}</button>}
    </div>}
    {!readOnly && showAddActions && <div className="state-action-panel add-action-panel"><button type="button" disabled={actionsLocked} onClick={() => { setShowAddActions(false); onAddFabrication(); }}>Fabrication</button><button type="button" disabled={actionsLocked} onClick={() => { setShowAddActions(false); onAddMetrology(addActionRef); }}>Metrology</button></div>}
    {!readOnly && showStateActions && <div className="state-action-panel"><button type="button" disabled={actionsLocked} onClick={() => { setShowStateActions(false); onVerifyMatched(); }}>State verified</button><button type="button" disabled={actionsLocked} onClick={() => { setShowStateActions(false); setShowMismatchDialog(true); }}>State mismatch</button></div>}
    {(step.origin === "ad_hoc" || metrology) && <strong className="ad-hoc-title">{step.title}</strong>}
    <div className="cell-content-split"><div><ActualDifferences step={step} /></div><DiagramGallery keys={step.executionImageKeys} images={step.executionImages} label={`Execution image for ${step.title}`} onDelete={onDeleteExecutionAsset} onDeleteNative={assetId => onDeleteExecutionAsset({ assetId })} /></div>
    {!readOnly && <CommentComposer label="Individual comment" context={commentContext} assistantDraft={assistantDraft} adaptiveToolbarLayout onSubmitted={onCommentSubmitted} />}
    <CommentSubmissionRecovery localSourceKey={!readOnly ? commentComposerSource(commentContext) : undefined} submissions={recoverableComments} onSubmitted={onCommentSubmitted} />
    <CommentList comments={readyComments} onDelete={onDeleteComment} onDeleteAsset={onDeleteCommentAsset} onChanged={readOnly ? undefined : onAttachmentChanged} />
    {showMismatchDialog && <StateMismatchDialog
      sampleCode={column.sample.code}
      stepTitle={step.plannedTitle || step.title}
      busy={pendingAction === `verify:${step.id}`}
      onCancel={() => setShowMismatchDialog(false)}
      onConfirm={async (note) => {
        await onVerifyMismatch(note);
        setShowMismatchDialog(false);
      }}
    />}
  </>;
}
