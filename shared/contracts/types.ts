export const SAMPLE_STATUSES = ["active", "stored", "consumed", "lost"] as const;
export type SampleStatus = typeof SAMPLE_STATUSES[number];
export const DEFAULT_SAMPLE_STATUS: SampleStatus = "stored";
export const SAMPLE_CREATION_STATUSES: readonly SampleStatus[] = Object.freeze([
  DEFAULT_SAMPLE_STATUS,
  ...SAMPLE_STATUSES.filter((status) => status !== DEFAULT_SAMPLE_STATUS),
]);
export const SAMPLE_STATUS_LABELS: Readonly<Record<SampleStatus, string>> = {
  active: "Active",
  stored: "Stored",
  consumed: "Consumed",
  lost: "Lost",
};
export function isSampleStatus(value: unknown): value is SampleStatus {
  return typeof value === "string" && (SAMPLE_STATUSES as readonly string[]).includes(value);
}
export type StepStatus = "pending" | "in_progress" | "done" | "skipped" | "blocked";
type EventKind = "comment" | "image" | "location" | "status" | "created" | "step" | "run" | "plan" | "verification";
export const MAX_SPLIT_PIECES = 32;

/** A ready asset's authorized media route. Native File placements retain a
 * NULL legacy key and are addressed by their real asset identifier. */
export interface FileAssetMediaRef { assetId: string; fileId: string | null; url: string }

export interface SampleSummary {
  id: string;
  code: string;
  title: string;
  status: SampleStatus;
  location: string | null;
  parentId: string | null;
  inheritedStateHash: string | null;
  pinned: boolean;
  createdAt: string;
  updatedAt: string;
  latestWorkflowName: string | null;
  latestWorkflowVersion: number | null;
  latestRunStatus: SampleRun["status"] | null;
  currentStepTitle: string | null;
  currentStateStepTitle: string | null;
  currentStateThumbnailKey: string | null;
  currentStateThumbnailUrl?: string | null;
}

export interface PaginationMeta {
  page: number;
  pageSize: number;
  total: number;
  totalPages: number;
}

export interface SampleListFacets {
  active: number;
  complete: number;
  cancelled: number;
  all: number;
}

export interface SampleListResponse {
  samples: SampleSummary[];
  pagination: PaginationMeta;
  facets?: SampleListFacets;
}

export const SAMPLE_DIRECTORY_SORTS = [
  "relevance",
  "active-updated-desc",
  "updated-desc",
  "updated-asc",
  "created-desc",
  "created-asc",
  "code-asc",
  "code-desc",
] as const;
export type SampleDirectorySort = typeof SAMPLE_DIRECTORY_SORTS[number];

export interface SampleDirectoryFilterOptions {
  locations: string[];
  parents: Array<{ id: string; code: string; title: string }>;
  workflows: string[];
}

export interface SampleEvent {
  id: string;
  sampleId: string;
  kind: EventKind;
  body: string | null;
  assetKey: string | null;
  assetId?: string;
  fileId?: string;
  assetUrl?: string;
  thumbnailUrl?: string;
  metadata: Record<string, unknown>;
  actorEmail: string | null;
  createdAt: string;
}

export const PROCESSING_TASK_STATUSES = ["blocked", "in_progress", "pending"] as const;
export type ProcessingTaskStatus = typeof PROCESSING_TASK_STATUSES[number];
export interface ProcessingTask {
  sampleId: string;
  sampleCode: string;
  sampleTitle: string;
  runId: string;
  runName: string;
  sequenceNo: number;
  stepId: string;
  title: string;
  toolName: string | null;
  entryKind: RunStep["entryKind"];
  status: ProcessingTaskStatus;
  updatedAt: string;
}
export interface ProcessingTaskPage {
  tasks: ProcessingTask[];
  counts: Record<ProcessingTaskStatus, number>;
  pagination: PaginationMeta;
}

export interface ProcessingSampleDetail extends SampleSummary {
  runs: SampleRun[];
  stateVerifications: StateVerification[];
}

export interface SampleDetail extends ProcessingSampleDetail {
  description: string | null;
  createdAt: string;
  parent: Pick<SampleSummary, "id" | "code" | "title"> | null;
  children: Array<Pick<SampleSummary, "id" | "code" | "title">>;
  events: SampleEvent[];
  comments?: CommentSubmission[];
}

export interface RunStep {
  id: string;
  templateStepId: string | null;
  logicalStepKey: string | null;
  sectionName: string | null;
  definitionHash: string | null;
  expectedStateHash: string | null;
  position: number;
  planPosition: number | null;
  origin: "template" | "ad_hoc";
  entryKind: "fabrication" | "metrology";
  planStatus: "current" | "superseded";
  title: string;
  status: StepStatus;
  notes: string | null;
  toolName: string | null;
  parametersText: string | null;
  commentsText: string | null;
  deviationNote: string | null;
  plannedTitle: string | null;
  plannedToolName: string | null;
  plannedParametersText: string | null;
  plannedCommentsText: string | null;
  plannedImageKeys: string[];
  executionImageKeys: string[];
  plannedImages?: FileAssetMediaRef[];
  executionImages?: FileAssetMediaRef[];
  comments: RunStepComment[];
  actualizedAt: string | null;
  verificationIds: string[];
  stateVerification: StateVerification | null;
  createdAt: string;
  updatedAt: string;
}

export interface StateVerification {
  id: string;
  sampleId: string;
  afterRunStepId: string;
  previousVerificationId: string | null;
  runPlanRevisionId: string | null;
  expectedStateHash: string | null;
  result: "matched" | "mismatched";
  note: string | null;
  status: "valid" | "stale";
  actorEmail: string | null;
  createdAt: string;
  coveredRunStepIds: string[];
}

export interface RunStepComment {
  id: string;
  scope: "common" | "individual";
  operationGroupId: string | null;
  body: string;
  assetKey: string | null;
  assetUrl?: string;
  submissionId?: string | null;
  status?: CommentSubmissionStatus;
  images?: CommentImage[];
  attachments?: CommentAttachment[];
  actorEmail: string | null;
  createdAt: string;
}

export type CommentSubmissionStatus = "draft" | "uploading" | "ready" | "failed" | "cancelled";
export type CommentSubmissionItemStatus = "pending" | "uploading" | "ready" | "failed" | "cancelled";

export interface CommentImage {
  id: string;
  filename: string;
  mimeType: string;
  byteSize: number;
  originalFilename: string;
  originalMimeType: string;
  originalByteSize: number;
  assetKey: string | null;
  assetId?: string;
  fileId?: string;
  assetUrl?: string;
  status: CommentSubmissionItemStatus;
  error: string | null;
  relatedAttachmentId: string | null;
}

export interface UploadedCommentAttachment {
  id: string;
  kind: "file";
  title: string;
  description: string | null;
  filename: string;
  mimeType: string;
  byteSize: number;
  sha256: string | null;
  downloadUrl: string | null;
  status: CommentSubmissionItemStatus;
  error: string | null;
  relatedCommentImageId: string | null;
}

export interface LinkedCommentAttachment {
  id: string;
  kind: "link";
  title: string;
  description: string | null;
  url: string;
  status: CommentSubmissionItemStatus;
  error: string | null;
}

export type CommentAttachment = UploadedCommentAttachment | LinkedCommentAttachment;

export interface CommentSubmission {
  id: string;
  contextKind: "sample" | "run_steps";
  scope: "common" | "individual" | null;
  body: string;
  status: CommentSubmissionStatus;
  error: string | null;
  images: CommentImage[];
  attachments: CommentAttachment[];
  actorEmail: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface CommentImageSubmissionItemInput {
  id: string;
  kind: "comment_image";
  filename: string;
  mimeType: string;
  byteSize: number;
  originalFilename: string;
  originalMimeType: string;
  originalByteSize: number;
  relatedAttachmentId?: string;
}

export interface CommentFileSubmissionItemInput {
  id: string;
  kind: "attachment";
  filename: string;
  mimeType: string;
  byteSize: number;
  title?: string;
  relatedCommentImageId?: string;
}

export interface CommentLinkSubmissionItemInput {
  id: string;
  kind: "link";
  url: string;
  title: string;
  description?: string;
}

export type CommentSubmissionItemInput =
  | CommentImageSubmissionItemInput
  | CommentFileSubmissionItemInput
  | CommentLinkSubmissionItemInput;

export type CreateCommentSubmissionInput = {
  id: string;
  body: string;
  items: CommentSubmissionItemInput[];
} & ({
  context: {
    kind: "sample";
    sampleId: string;
    expectedUpdatedAt: string;
  };
} | {
  context: {
    kind: "run_steps";
    scope: "common" | "individual";
    targets: RunStepTarget[];
  };
});

export interface ManagedStorageStatus {
  provider: string | null;
  available: boolean;
  authentication: "service_binding" | "oauth" | "not_configured";
  message: string;
  diagnostic?: {
    httpStatus: number;
    // Native Response.redirected: whether a redirect was actually followed.
    // A manual 3xx response has classification "redirect" and redirected false.
    redirected: boolean;
    classification: "authentication_required" | "forbidden" | "redirect" | "upstream_error";
    basicChallenge: boolean;
    providerReason?: "not_authenticated" | "forbidden";
  };
}

export interface RunStepTarget {
  sampleId: string;
  runId: string;
  stepId: string;
  expectedUpdatedAt: string;
}

export interface CreateRunStepCommentsInput {
  scope: RunStepComment["scope"];
  body: string;
  targets: RunStepTarget[];
  assetKey?: string;
}

export interface ConfirmRunStepsInput {
  targets: RunStepTarget[];
}

export interface RunStepAssetPresentationInput {
  filename: string;
  mimeType: string;
  byteSize: number;
}

export interface UpdateRunStepInput {
  status: StepStatus;
  title: string;
  toolName: string;
  parametersText: string;
  commentsText: string;
  deviationNote: string;
  notes: string;
  expectedUpdatedAt: string;
  assetKey?: string;
  assetId?: string;
  assetMetadata?: RunStepAssetPresentationInput;
}

export interface CreateRunStepInput {
  afterStepId?: string;
  title: string;
  toolName: string;
  parametersText: string;
  commentsText: string;
  deviationNote: string;
  assetKey?: string;
  assetId?: string;
  assetMetadata?: RunStepAssetPresentationInput;
}

export interface SampleRun {
  id: string;
  recipeFamilyId: string;
  templateVersionId: string;
  templateName: string;
  templateType: "process" | "module" | "recipe";
  templateVersion: number;
  runKind: "process" | "metrology";
  status: "active" | "complete" | "cancelled" | "superseded";
  currentPlanRevisionId: string | null;
  planRevisionNumber: number;
  predecessorRunId: string | null;
  anchorStepId: string | null;
  sequenceNo: number;
  runGroupId: string;
  initialStateHash: string | null;
  initialStateImageKeys: string[];
  initialStateImages?: FileAssetMediaRef[];
  createdAt: string;
  completedAt: string | null;
  steps: RunStep[];
}

export interface RunStartPreview {
  successor: boolean;
  sampleUpdatedAt: string;
  expectedLatestRunId: string | null;
  comparison: "same" | "different" | "no_previous_structure" | "not_comparable";
  canConfirm: boolean;
  blockingReason: string | null;
  comparisonTarget: {
    kind: "initial_substrate" | "matched_step";
    key: string;
    stateHash: string | null;
    imageKeys: string[];
    images?: FileAssetMediaRef[];
    stepId: string | null;
    stepTitle: string;
  } | null;
  template: {
    id: string;
    name: string;
    version: number;
    initialSubstrateStep: InitialSubstrateStep | null;
  };
  sampleCurrentState: {
    hash: string | null;
    stepTitle: string | null;
    imageKeys: string[];
    images?: FileAssetMediaRef[];
  };
}

export interface SubstrateTransitionConfirmation {
  confirmed: true;
  expectedSampleUpdatedAt: string;
  expectedPreviousStateHash: string | null;
  expectedTemplateStructureKey: string | null;
  expectedTemplateStateHash: string | null;
  expectedLatestRunId: string | null;
  expectedCurrentPlanRevisionId?: string;
}

export interface StartProcessRunInput {
  templateVersionId: string;
  substrateConfirmation?: SubstrateTransitionConfirmation;
}

export interface CreateMetrologyRunEntryInput {
  templateVersionId: string;
  afterStepId?: string;
}

export interface StartMetrologyRunInput {
  templateVersionId: string;
}

export interface FinishProcessRunInput {
  expectedSampleUpdatedAt: string;
  confirmSkipUnfinishedSteps?: boolean;
}

export interface DeleteRunInput {
  expectedSampleUpdatedAt: string;
}

export interface PlanUpdatePreview {
  compatible: boolean;
  blockingReason: string | null;
  currentTemplateVersionId: string;
  nextTemplateVersionId: string;
  canReopen: boolean;
  substrateTransition: RunStartPreview;
  preservedCount: number;
  additionCount: number;
  skippedAdditionCount: number;
  supersededCount: number;
  historicalDifferences: Array<{
    kind: "modified_executed_step" | "removed_executed_step";
    existingStepId: string;
    templateStepId?: string;
  }>;
}

export interface ApplyPlanUpdateInput {
  templateVersionId: string;
  reason?: string;
  substrateConfirmation: SubstrateTransitionConfirmation;
}

export interface CreateStateVerificationInput {
  result: "matched" | "mismatched";
  note: string;
  expectedUpdatedAt: string;
  completeStep?: boolean;
  assetKey?: string;
  assetId?: string;
}

export interface CreateSampleInput {
  code: string;
  title: string;
  description?: string;
  location?: string;
  status?: SampleStatus;
}

export interface SplitSamplePieceInput {
  code: string;
  title: string;
  description?: string;
  location: string;
  status: SampleStatus;
}

export interface SplitSampleInput {
  expectedUpdatedAt: string;
  parentStatusAfter: "active" | "consumed";
  pieces: SplitSamplePieceInput[];
}

export interface UpdateSampleInput {
  title?: string;
  description?: string;
  status?: SampleStatus;
  location?: string;
  pinned?: boolean;
  expectedUpdatedAt: string;
}

export interface DeleteSampleInput {
  confirmationCode: string;
  expectedUpdatedAt: string;
}

export interface SampleDeletionImpact {
  runs: number;
  steps: number;
  events: number;
  verifications: number;
  childrenDetached: number;
}

export interface CreateRecordInput {
  status: SampleStatus;
  location: string;
  pinned: boolean;
  expectedUpdatedAt: string;
  body?: string;
  assetKey?: string;
  assetId?: string;
  thumbnailKey?: string;
  thumbnailAssetId?: string;
}

export type BlobExportOutcome =
  | "packaged"
  | "missing"
  | "provider_unavailable"
  | "metadata_not_ready"
  | "download_failed"
  | "size_mismatch"
  | "hash_mismatch";

export interface BlobExportOccurrence {
  sourceType: string;
  sourceId: string;
  occurrenceType: string;
  occurrenceId: string;
  retentionReason: string;
  retainUntil: string | null;
}

export interface FullExportBlobEntry {
  locatorId: string;
  storeKind: "r2" | "managed";
  provider: string;
  objectKey: string;
  blobRecordIds: string[];
  filename: string;
  expectedByteSize: number | null;
  expectedSha256: string | null;
  sourceOccurrences: BlobExportOccurrence[];
  downloadUrl: string | null;
  initialOutcome: Exclude<BlobExportOutcome, "packaged"> | null;
}

export interface FullExportManifest {
  schemaVersion: 7;
  exportedAt: string;
  tables: Record<string, Array<Record<string, unknown>>>;
  blobs: FullExportBlobEntry[];
}

export interface FabubloxSection {
  localId: string;
  sourceRow: number;
  name: string;
}

export interface FabubloxStep {
  localId: string;
  sourceRow: number;
  position: number;
  stepNumber: string | null;
  sectionName: string | null;
  name: string;
  toolName: string | null;
  parametersText: string | null;
  commentsText: string | null;
  imageIds: string[];
  rawCells: Record<string, unknown>;
}

export type InitialSubstrateStep = FabubloxStep;

interface FabubloxImage {
  localId: string;
  sourcePart: string;
  mimeType: string;
  widthPx: number | null;
  heightPx: number | null;
  anchor: {
    row: number;
    col: number;
    rowOffsetEmu?: number;
    colOffsetEmu?: number;
  };
  assignedStepLocalId: string | null;
}

export interface ParsedFabubloxImage extends FabubloxImage {
  data: Uint8Array;
}

export interface ImportWarning {
  code: string;
  message: string;
  sourceRow?: number;
}

export interface FabubloxImportPreview {
  schemaVersion: 2;
  title: string;
  source: {
    fileName: string;
    fileSha256: string;
    sheetName: string;
  };
  detected: {
    headerRow: number;
    layerStackColumn: number | null;
    /** Internal export-layout adapter identity, independent of manifest schema. */
    formatId?: string;
  };
  sections: FabubloxSection[];
  initialSubstrateStep: InitialSubstrateStep | null;
  steps: FabubloxStep[];
  images: ParsedFabubloxImage[];
  initialStateImageIds: string[];
  unassignedImageIds: string[];
  warnings: ImportWarning[];
}
