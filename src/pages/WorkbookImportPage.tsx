import { lazy, Suspense } from "react";
import { Link, useLocation, useNavigate, useSearchParams } from "react-router-dom";
import { templateDetailPath, templateDirectorySearch } from "../lib/templateRoutes";
import { settingsDestinations } from "../lib/settingsDestinations";
import "../settings-tasks.css";

const FabubloxImporter = lazy(() => import("../components/FabubloxImporter")
  .then(module => ({ default: module.FabubloxImporter })));

export function WorkbookImportPage() {
  const navigate = useNavigate();
  const { state } = useLocation();
  const [searchParams] = useSearchParams();
  // Only the empty Processing picker supplies this entry. Never take a
  // redirect URL from the workbook, a query parameter, or history state.
  const sampleId = state?.workbookSampleId;
  const workspace = typeof sampleId === "string" && /^[a-zA-Z0-9_-]{1,128}$/.test(sampleId)
    ? `/processing/${sampleId}` : null;
  return <div className="page workbook-import-page">
    <div className="page-heading"><div><h1>{settingsDestinations.workbook.label}</h1>
      <p className="lead">{workspace
        ? "After import, you’ll return to your sample to choose a template. You’ll confirm before starting a run."
        : "Bring an existing FabuBlox process into the workspace, then review its template and continue processing here."}</p></div></div>
    <Suspense fallback={<p className="muted" role="status">Loading workbook importer…</p>}>
      <FabubloxImporter onImported={async result => {
        if (workspace) navigate(`${workspace}?action=start`, { replace: true, state: state.directory });
        else navigate(templateDetailPath(result.templateVersionId, "process"));
      }} />
    </Suspense>
    <div className="settings-related-tools"><p>Continue in the workspace</p>
      <nav aria-label="Workspace destinations">
        <Link to={`/templates${templateDirectorySearch(searchParams)}`}>Template library</Link>{" · "}
        {workspace ? <Link to={workspace} state={state.directory}>Return to sample</Link> : <Link to="/processing">Processing</Link>}
      </nav>
    </div>
  </div>;
}
