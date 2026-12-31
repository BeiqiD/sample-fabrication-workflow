import { useEffect, useState } from "react";
import type { StepLocation } from "../lib/processing-memory";
import type { RunGridColumn } from "../lib/runGrid";
import { ActionIcon } from "./ActionIcon";
import { ReportButton } from "./ExperimentReport";
import { RunComparison } from "./RunComparison";

export function RunReviewTools({ columns, reveal }: { columns: RunGridColumn[]; reveal: (point: StepLocation) => void }) {
  const [panel, setPanel] = useState<"compare" | null>(null);
  const [target, setTarget] = useState<StepLocation | null>(null);
  const onClose = () => setPanel(null);
  function onReveal(point: StepLocation) {
    setTarget(point);
    onClose();
  }
  // The modal must release its focus trap before focusing a grid cell.
  useEffect(() => {
    if (!panel && target) {
      setTarget(null);
      reveal(target);
    }
  }, [panel, target, reveal]);
  return <div className="run-review-tools" role="group" aria-label="Review workspace">
    <button type="button" className="button compact-button" aria-haspopup="dialog" onClick={() => setPanel("compare")}>
      <ActionIcon name="split" />Compare
    </button>
    <ReportButton columns={columns} />
    {panel === "compare" && <RunComparison {...{columns, onReveal, onClose}} />}
  </div>;
}
