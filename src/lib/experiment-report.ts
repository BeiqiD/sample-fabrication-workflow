import type { FileAssetMediaRef, ProcessingSampleDetail, RunStep, SampleRun } from "../../shared/types";
import { nativeAssetUrl } from "../../shared/contracts/r2-upload";
import { commentImageUrl } from "./asset-media";
import { checkLabel, currentSteps, savedComments, stepLabel } from "./processing-review";
import { runStepIsModified } from "./runSteps";
import type { SampleNote } from "./sampleNotes";

export interface ReportSource {
  sample: ProcessingSampleDetail;
  runs: SampleRun[];
  sampleNotes?: SampleNote[];
}

export interface ReportFigure {
  caption: string;
  url: string | null;
  data?: string;
}

export interface ReportDraft {
  text: string;
  figures: ReportFigure[];
}

export interface ReportOptions {
  plans: boolean;
  comments: boolean;
  images: boolean;
}

export const reportTextLimit = 2_000_000;
const inline = (value: string) => value.replace(/[\r\n]+/g, " ").trim();

export function createExperimentReport(sources: ReportSource[], options: ReportOptions, at = new Date()): ReportDraft {
  const lines: string[] = [];
  const figures: ReportFigure[] = [];
  let size = 0;
  function add(...items: string[]) {
    for (const item of items) {
      size += item.length + 1;
      if (size > reportTextLimit) throw new Error("Report is too long. Choose fewer runs or leave out comments.");
      lines.push(item);
    }
  }
  function field(label: string, value?: string | null) {
    if (!value?.trim()) return;
    // Keep line breaks without allowing record text to create headings or
    // refer to unrelated figures in the generated document.
    add("- " + label + " · " + value.trim().replace(/\r\n?|\n/g, "\n  "));
  }
  function picture(caption: string, url: string | null) {
    if (!options.images) return;
    const index = figures.push({ caption: inline(caption), url });
    add("[[Figure " + index + "]]");
  }
  function diagrams(label: string, keys: string[], images: FileAssetMediaRef[] = []) {
    if (!options.images) return;
    for (const key of keys) picture(label, "/api/assets/" + key);
    for (const image of images) picture(label, image.url === nativeAssetUrl(image.assetId) ? image.url : null);
  }
  function observation(label: string, note: Pick<SampleNote, "body" | "createdAt"> & Partial<Pick<SampleNote, "images" | "attachments" | "assetKey" | "submissionId">> & { assetUrl?: string }) {
    field(label + " · " + note.createdAt, note.body || "Media observation");
    const images = note.images?.filter(image => image.status === "ready") ?? [];
    for (const image of images) picture(label, image.assetId && image.assetUrl !== nativeAssetUrl(image.assetId) ? null : commentImageUrl(image));
    if (!images.length && !note.submissionId && (note.assetKey || note.assetUrl)) {
      picture(label, commentImageUrl({ assetKey: note.assetKey ?? null, assetUrl: note.assetUrl }));
    }
    const count = note.attachments?.filter(a => a.status === "ready").length;
    if (count) field("Other attachments", count + " · available in the source record");
  }
  function entry(step: RunStep, number: number) {
    const measuring = step.entryKind === "metrology";
    add("", "#### " + number + ". " + inline(step.title));
    field("Status", [stepLabel[step.status], measuring ? "Metrology" : step.origin === "ad_hoc" ? "Additional step" : step.sectionName]
      .filter(Boolean).join(" · "));
    field("Recorded", step.actualizedAt);
    field("Tool", step.toolName);
    field("Parameters", step.parametersText);
    field(measuring ? "Measurement" : "Instructions / results", step.commentsText);
    field("Notes", step.notes);
    field("Deviation", step.deviationNote);
    if (options.plans && step.origin === "template" && runStepIsModified(step)) {
      field("Planned step", step.plannedTitle);
      field("Planned tool", step.plannedToolName);
      field("Planned parameters", step.plannedParametersText);
      field("Planned instructions", step.plannedCommentsText);
    }
    if (step.stateVerification) field("State check", checkLabel(step) + " · " + step.stateVerification.createdAt);
    if (options.plans) diagrams("Plan · " + step.title, step.plannedImageKeys, step.plannedImages);
    diagrams("Execution · " + step.title, step.executionImageKeys, step.executionImages);
    if (options.comments) for (const note of savedComments(step)) {
      observation((note.scope === "common" ? "Common" : "Individual") + " comment", note);
    }
  }

  add("# Experiment report", "", "Prepared " + at.toISOString() + " · " + sources.length
    + (sources.length === 1 ? " sample" : " samples"), "", "## Summary");
  for (const { sample, runs } of sources) {
    const steps = runs.flatMap(currentSteps);
    const count = (kind: RunStep["status"]) => steps.filter(s => s.status === kind).length;
    field(inline(sample.code), runs.length + (runs.length === 1 ? " run" : " runs") + " · " + count("done")
      + " done · " + count("skipped") + " skipped · " + count("blocked") + " blocked · " + count("in_progress")
      + " in progress · " + count("pending") + " pending");
  }
  for (const { sample, runs, sampleNotes } of sources) {
    add("", "## " + inline(sample.code) + " · " + inline(sample.title));
    field("Location", sample.location);
    for (const note of sampleNotes ?? []) {
      if (note.kind === "sample_record" && note.status === "ready") observation("Sample note", note);
    }
    for (const run of runs) {
      add("", "### Run " + run.sequenceNo + " · " + inline(run.templateName));
      field("Run", [run.runKind === "process" ? "Process v" + run.templateVersion : "Metrology",
        "plan r" + run.planRevisionNumber, run.status].join(" · "));
      field("Started", run.createdAt);
      field("Completed", run.completedAt);
      diagrams("Initial structure · " + sample.code, run.initialStateImageKeys, run.initialStateImages);
      const steps = currentSteps(run);
      if (!steps.length) add("No current steps recorded.");
      steps.forEach((step, index) => entry(step, index + 1));
    }
  }
  add("", "## Conclusions and next steps", "");
  return { text: lines.join("\n"), figures };
}
