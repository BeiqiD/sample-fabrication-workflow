import { expect, it } from "vitest";
import { processingDetail } from "../processing-test-fixture";
import { compareRuns, currentSteps } from "./processing-review";

function column(id: string) {
  const sample = processingDetail(id);
  return { sample, run: sample.runs[0] };
}

it("pairs logical steps across revisions and shows per-field differences and deviations", () => {
  const a = column("a"), b = column("b");
  b.run.templateVersionId = "template-b";
  const [step] = b.run.steps;
  step.templateStepId = "new";
  expect(compareRuns([a,b])[0].different).toBe(false);
  Object.assign(step, { title: "Alternate", status: "done", plannedToolName:"Tool A", toolName:"Tool B",
    parametersText:"405 nm", plannedParametersText:"405 nm", notes:"Review", commentsText:"0.81",
    deviationNote:"Changed lamp", executionImageKeys:["a"], stateVerification: {result:"mismatched", status:"stale", note:"Review"} });
  const [row] = compareRuns([a,b]);
  expect(row.steps[1]).toBe(step);
  expect(row.values.filter(f => f.different).map(f => f.label)).toEqual([
    "Status", "Step", "Tool", "Parameters", "Instructions / results", "Notes", "Deviation", "State check", "Run diagrams",
  ]);
  expect(row.values.find(f => f.label === "Tool")?.values[1]).toEqual({ value:"Tool B", plan:"Tool A", modified:true });
  expect(row.values.find(f => f.label === "State check")?.values[1]?.value).toMatch(/Stale · Mismatch/);
  const [solo] = compareRuns([b]);
  expect(solo.values.filter(f => f.different).map(f => f.label)).toEqual(["Step", "Tool", "Instructions / results", "Deviation"]);
});

it("preserves extras and ambiguous keys separately even with identical names, and drops retired steps", () => {
  const a = column("a"), b = column("b");
  const step = b.run.steps[0];
  b.run.steps.push({ ...step, id:"extra", position:9, logicalStepKey:"other" },
    { ...step, id:"inserted", position:3, origin:"ad_hoc" },
    { ...step, id:"measurement", position:2, entryKind:"metrology", origin:"ad_hoc" },
    { ...step, id:"old", planStatus:"superseded" });
  expect(currentSteps(b.run).map(s => s.id)).toEqual(["step-b","measurement","inserted","extra"]);
  expect(b.run.steps[1].id).toBe("extra");
  const rows = compareRuns([a,b]);
  expect(rows.map(r => r.missing)).toEqual([false,true,true,true]);
  expect(rows[1].unplanned).toBe(true);
  b.run.steps.push({ ...step, id:"duplicate" });
  expect(compareRuns([a,b]).map(r => r.steps.filter(Boolean).length)).toEqual([1,1,1,1,1,1]);
  expect(compareRuns([a,{...b,run:null}])[0].steps[1]).toBeNull();
});

it("never pairs by ordinal, title or an unrelated process family", () => {
  const a = column("a"), b = column("b");
  a.run.steps[0].logicalStepKey = b.run.steps[0].logicalStepKey = null;
  expect(compareRuns([a,b])).toHaveLength(1);
  b.run.templateVersionId = "other";
  expect(compareRuns([a,b])).toHaveLength(2);
  a.run.steps[0].logicalStepKey = b.run.steps[0].logicalStepKey = "k";
  b.run.recipeFamilyId = "other";
  expect(compareRuns([a,b])).toHaveLength(2);
});

it("includes only published notes and photo counts, without signed links or actor addresses", () => {
  const a = column("a");
  const base = { scope:"common" as const, actorEmail:"private@example.invalid", createdAt:"", operationGroupId:null, assetKey:null };
  a.run.steps[0].comments = [
    {...base, id:"a", body:"Public observation", assetUrl:"/api/assets/private-link"},
    {...base, id:"b", body:"Unsent text", status:"failed"},
    {...base, id:"c", body:"Unsent text", status:"uploading"},
    {...base, id:"d", body:"Finished", status:"ready"},
  ];
  const [row] = compareRuns([a]);
  const text = JSON.stringify(row.values);
  expect(text).toContain("Common · Public observation · 1 photo");
  expect(text).toContain("Finished");
  expect(text).not.toMatch(/Unsent|private/);
});
