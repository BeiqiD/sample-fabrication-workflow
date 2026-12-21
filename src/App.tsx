import { lazy, Suspense, useEffect, useState } from "react";
import { Link, Navigate, NavLink, Route, Routes, useLocation } from "react-router-dom";
import { REFERENCE_ROUTE_PATTERN } from "../shared/reference-destinations";
import { workbookImportPath } from "./lib/templateRoutes";
import { SampleDirectoryHistory } from "./lib/sample-directory-navigation";
import { ActionIcon } from "./components/ActionIcon";
import { NavigationIcon, type NavigationIconName } from "./components/NavigationIcon";
import { LocalAuthenticationGate, LocalSessionAction } from "./components/LocalAuthenticationGate";
import { AssistantHost } from "./components/AssistantHost";
import { NoteDraftGuard } from "./components/NoteDraftGuard";
import { RouteErrorBoundary } from "./components/RouteErrorBoundary";
import "./reference-search.css";

const SamplesPage = lazy(() => import("./pages/SamplesPage").then((module) => ({ default: module.SamplesPage })));
const NewSamplePage = lazy(() => import("./pages/NewSamplePage").then((module) => ({ default: module.NewSamplePage })));
const SamplePage = lazy(() => import("./pages/SamplePage").then((module) => ({ default: module.SamplePage })));
// The standalone Search route remains a development/integration browser. Project
// owns the primary navigation destination from Phase 3B onward.
const SearchPage = lazy(() => import("./pages/SearchPage").then((module) => ({ default: module.SearchPage })));
const ProjectsPage = lazy(() => import("./pages/ProjectsPage").then((module) => ({ default: module.ProjectsPage })));
const ProjectPage = lazy(() => import("./pages/ProjectPage").then((module) => ({ default: module.ProjectPage })));
const TemplatesPage = lazy(() => import("./pages/TemplatesPage").then((module) => ({ default: module.TemplatesPage })));
const SettingsLayout = lazy(() => import("./components/SettingsLayout").then((module) => ({ default: module.SettingsLayout })));
const SettingsPage = lazy(() => import("./pages/SettingsPage").then((module) => ({ default: module.SettingsPage })));
const McpPage = lazy(() => import("./pages/McpPage").then(module => ({ default: module.McpPage })));
const WorkbookImportPage = lazy(() => import("./pages/WorkbookImportPage").then((module) => ({ default: module.WorkbookImportPage })));
const ExportPage = lazy(() => import("./pages/ExportPage").then((module) => ({ default: module.ExportPage })));
const ResearchPackagesPage = lazy(() => import("./pages/ResearchPackagesPage").then((module) => ({ default: module.ResearchPackagesPage })));
const SystemRecoveryPage = lazy(() => import("./pages/SystemRecoveryPage").then((module) => ({ default: module.SystemRecoveryPage })));
const StorageConfigurationPage = lazy(() => import("./pages/StorageConfigurationPage").then((module) => ({ default: module.StorageConfigurationPage })));
const StorageSettingsPage = lazy(() => import("./pages/StorageSettingsPage").then((module) => ({ default: module.StorageSettingsPage })));
const FileMigrationsPage = lazy(() => import("./pages/FileMigrationsPage").then((module) => ({ default: module.FileMigrationsPage })));
const FileShadowPilotPage = lazy(() => import("./pages/FileShadowPilotPage").then((module) => ({ default: module.FileShadowPilotPage })));
const FileEvidencePage = lazy(() => import("./pages/FileEvidencePage").then((module) => ({ default: module.FileEvidencePage })));
const FileAuthorityPage = lazy(() => import("./pages/FileAuthorityPage").then((module) => ({ default: module.FileAuthorityPage })));
const TemplatePage = lazy(() => import("./pages/TemplatePage").then((module) => ({ default: module.TemplatePage })));
const MetrologyTemplatePage = lazy(() => import("./pages/MetrologyTemplatePage").then((module) => ({ default: module.MetrologyTemplatePage })));
const ProcessingPage = lazy(() => import("./pages/ProcessingPage").then((module) => ({ default: module.ProcessingPage })));
const ProcessingWorkspacePage = lazy(() => import("./pages/ProcessingWorkspacePage").then((module) => ({ default: module.ProcessingWorkspacePage })));
const SampleTimelinePage = lazy(() => import("./pages/SampleTimelinePage").then((module) => ({ default: module.SampleTimelinePage })));
const ReferencePage = lazy(() => import("./pages/ReferencePage").then((module) => ({ default: module.ReferencePage })));

const primaryNavigation: Array<{ to: string; label: string; icon: NavigationIconName }> = [
  { to: "/processing", label: "Processing", icon: "processing" },
  { to: "/samples", label: "Samples", icon: "samples" },
  { to: "/projects", label: "Projects", icon: "projects" },
  { to: "/templates", label: "Templates", icon: "templates" },
  { to: "/settings", label: "Settings", icon: "settings" },
];

function LegacyWorkbookImportRedirect() {
  const { search } = useLocation();
  return <Navigate to={workbookImportPath(new URLSearchParams(search))} replace />;
}

export function App() {
  const location = useLocation();
  const [assistantAnchor, setAssistantAnchor] = useState<HTMLSpanElement | null>(null);
  const navigationPath = location.pathname.replace(/\/+$/, "").toLowerCase();
  const settingsActive = navigationPath === "/settings" || navigationPath.startsWith("/settings/")
    || navigationPath === "/export" || navigationPath.startsWith("/maintenance/");
  const [theme, setTheme] = useState<"light" | "dark">(() => {
    try {
      const saved = window.localStorage.getItem("sample-workflow-theme");
      if (saved === "light" || saved === "dark") return saved;
    } catch { /* A blocked preference store must not prevent sign-in or route recovery. */ }
    return window.matchMedia("(prefers-color-scheme: dark)").matches ? "dark" : "light";
  });

  useEffect(() => {
    document.documentElement.dataset.theme = theme;
    try { window.localStorage.setItem("sample-workflow-theme", theme); }
    catch { /* Theme changes remain available for this mounted application. */ }

    const themeColor = document.querySelector<HTMLMetaElement>('meta[name="theme-color"]');
    const canvasColor = getComputedStyle(document.documentElement).getPropertyValue("--canvas").trim();
    if (themeColor && canvasColor) themeColor.content = canvasColor;
  }, [theme]);

  return (
    <div className="app-shell">
      <a className="skip-link" href="#main-content">Skip to main content</a>
      <header className="topbar">
        <NavLink to="/processing" className="brand" aria-label="Sample Fabrication Workflow" title="Sample Fabrication Workflow">
          <span className="brand-mark"><NavigationIcon name="brand" /></span>
          <span className="brand-title">Sample Fabrication Workflow</span>
        </NavLink>
        <div className="topbar-actions">
          <nav aria-label="Primary navigation">
            {primaryNavigation.map(({ to, label, icon }) => to === "/settings"
              ? <Link key={to} to={to} aria-label={label} title={label} className={settingsActive ? "active" : undefined}
                aria-current={settingsActive ? "page" : undefined}>
                <NavigationIcon name={icon} /><span className="nav-link-label">{label}</span>
              </Link>
              : <NavLink key={to} to={to} aria-label={label} title={label}>
                <NavigationIcon name={icon} /><span className="nav-link-label">{label}</span>
              </NavLink>)}
          </nav>
          <span className="assistant-anchor" ref={setAssistantAnchor} />
          <LocalSessionAction />
          <button
            type="button"
            className="theme-toggle"
            aria-label={`Switch to ${theme === "light" ? "night" : "light"} mode`}
            title={`Switch to ${theme === "light" ? "night" : "light"} mode`}
            onClick={() => setTheme((current) => current === "light" ? "dark" : "light")}
          >
            <ActionIcon name={theme === "light" ? "moon" : "sun"} />
            <small>{theme === "light" ? "Night" : "Light"}</small>
          </button>
        </div>
      </header>
      <main id="main-content" tabIndex={-1}>
        <LocalAuthenticationGate verifyRemoteIdentity>
        <AssistantHost anchor={assistantAnchor}>
        <SampleDirectoryHistory>
        <RouteErrorBoundary resetKey={location.pathname}>
          <Suspense fallback={<div className="page route-loading"><p className="muted">Loading…</p></div>}>
          <Routes>
            <Route path="/" element={<Navigate to="/processing" replace />} />
            <Route path={REFERENCE_ROUTE_PATTERN} element={<ReferencePage />} />
            <Route path="/processing" element={<ProcessingPage />} />
            <Route path="/processing/:sampleId" element={<NoteDraftGuard processing><ProcessingWorkspacePage /></NoteDraftGuard>} />
            <Route path="/samples" element={<SamplesPage />} />
            <Route path="/samples/new" element={<NewSamplePage />} />
            <Route path="/samples/:sampleId/timeline" element={<SampleTimelinePage />} />
            <Route path="/samples/:sampleId" element={<NoteDraftGuard><SamplePage /></NoteDraftGuard>} />
            <Route path="/projects" element={<ProjectsPage />} />
            <Route path="/projects/:projectId" element={<ProjectPage />} />
            <Route path="/search" element={<SearchPage />} />
            <Route path="/templates" element={<TemplatesPage />} />
            <Route path="/templates/metrology/:templateId" element={<MetrologyTemplatePage />} />
            <Route path="/templates/:templateId" element={<TemplatePage />} />
            <Route path="/imports/fabublox" element={<LegacyWorkbookImportRedirect />} />
            <Route element={<SettingsLayout />}>
            <Route path="/settings" element={<SettingsPage />} />
            <Route path="/settings/mcp" element={<McpPage />} />
            <Route path="/settings/import-workbook" element={<WorkbookImportPage />} />
            <Route path="/export" element={<ExportPage />} />
            <Route path="/settings/data" element={<ResearchPackagesPage />} />
            <Route path="/settings/data/system" element={<SystemRecoveryPage />} />
            <Route path="/settings/storage" element={<StorageSettingsPage />} />
            <Route path="/settings/storage/configuration" element={<StorageConfigurationPage />} />
            <Route path="/settings/storage/migrations" element={<FileMigrationsPage />} />
            <Route path="/maintenance/file-shadow" element={<FileShadowPilotPage />} />
            <Route path="/maintenance/file-evidence" element={<FileEvidencePage />} />
            <Route path="/maintenance/file-authority" element={<FileAuthorityPage />} />
            </Route>
          </Routes>
          </Suspense>
        </RouteErrorBoundary>
        </SampleDirectoryHistory>
        </AssistantHost>
        </LocalAuthenticationGate>
      </main>
    </div>
  );
}
