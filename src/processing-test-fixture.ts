import type { ProcessingSampleDetail, SampleRun, StepStatus } from "../shared/types";

const at = "2026-10-10T14:00:00.000Z";
export function processingDetail(id: string, revision = 0, status: StepStatus = "pending"): ProcessingSampleDetail {
  const run: SampleRun = {
    id: `run-${id}`, recipeFamilyId: "family-a", templateVersionId: "template-a",
    templateName: "Process family", templateType: "process", templateVersion: 1,
    runKind: "process", status: "active", currentPlanRevisionId: `plan-${id}`,
    planRevisionNumber: 1, predecessorRunId: null, anchorStepId: null, sequenceNo: 1,
    runGroupId: "group-a", initialStateHash: null, initialStateImageKeys: [],
    createdAt: at, completedAt: null,
    steps: [{
      id: `step-${id}`, templateStepId: "template-step-a", logicalStepKey: "step-key-a",
      sectionName: null, definitionHash: null, expectedStateHash: null, position: 0, planPosition: 0,
      origin: "template", entryKind: "fabrication", planStatus: "current", title: "Etch", status,
      notes: "Original note", toolName: null, parametersText: null, commentsText: null,
      deviationNote: null, plannedTitle: "Etch", plannedToolName: null, plannedParametersText: null,
      plannedCommentsText: null, plannedImageKeys: [], executionImageKeys: [], comments: [],
      actualizedAt: status === "done" ? at : null, verificationIds: [], stateVerification: null,
      createdAt: at, updatedAt: at,
    }],
  };
  return {
    id, code: id.toUpperCase(), title: `${id} revision ${revision}`, status: "active",
    location: null, parentId: null, inheritedStateHash: null, pinned: false,
    createdAt: at, updatedAt: at, latestWorkflowName: "Process family", latestWorkflowVersion: 1,
    latestRunStatus: "active", currentStepTitle: "Etch", currentStateStepTitle: null,
    currentStateThumbnailKey: null, runs: [run], stateVerifications: [],
  };
}
