import { type FormEvent, useEffect, useRef, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { DEFAULT_SAMPLE_STATUS, SAMPLE_CREATION_STATUSES, SAMPLE_STATUS_LABELS, type SampleStatus } from "../../shared/types";
import { PageHeading } from "../components/PageHeading";
import { api } from "../lib/api";
import { useSampleDirectoryReturn } from "../lib/sample-directory-navigation";
import "../sample-identity-form.css";

// Match the create endpoint. Preserve the whole paste so a permanent code
// can never be silently shortened to another valid identifier.
const fields = [
  ["code", "Sample code", 100], ["title", "Sample name", 200],
  ["location", "Location", 500], ["description", "Description", 10_000],
] as const;
type Field = typeof fields[number][0];
type Problem = { field?: Field; message: string };

export function NewSamplePage() {
  const navigate = useNavigate();
  const directory = useSampleDirectoryReturn("/samples");
  const [saving, setSaving] = useState(false);
  const formRef = useRef<HTMLFormElement>(null);
  const [problem, setProblem] = useState<Problem | null>(null);

  useEffect(() => {
    if (problem?.field && (document.activeElement === document.body || formRef.current?.contains(document.activeElement))) {
      formRef.current?.querySelector<HTMLElement>('[aria-invalid="true"]')?.focus();
    }
  }, [problem]);

  function fieldProps(field: Field) {
    if (problem?.field !== field) return {};
    return { "aria-invalid": true, "aria-describedby": "sample-creation-error", onChange: () => setProblem(null) };
  }

  function errorFor(field?: Field) {
    return problem && problem.field === field && <p id="sample-creation-error" className="error-banner" role="alert">{problem.message}</p>;
  }

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (saving) return;
    const form = new FormData(event.currentTarget);
    const draft = {
      code: String(form.get("code")),
      title: String(form.get("title")),
      description: String(form.get("description")),
      location: String(form.get("location")),
      status: String(form.get("status")) as SampleStatus,
    };
    for (const [field, label, limit] of fields) {
      const required = field === "code" || field === "title";
      const value = required ? draft[field].trim() : draft[field];
      if (required && !value) {
        setProblem({ field, message: `${label} can’t be blank.` });
        return;
      }
      if (value.length > limit) {
        setProblem({ field, message: `${label} is ${value.length} characters long. Use ${limit} or fewer.` });
        return;
      }
    }
    setSaving(true);
    setProblem(null);
    try {
      const { id } = await api.createSample(draft);
      navigate(`/samples/${id}`, { state: directory.origin });
    } catch (error) {
      const message = error instanceof Error && error.message ? error.message : "Could not confirm sample creation.";
      setProblem(message === `Sample code ${draft.code.trim()} already exists`
        ? { field: "code", message: "This sample code is already in use. Choose a different code." }
        : { message });
      setSaving(false);
    }
  }

  return <div className="page form-page">
    <PageHeading title="New sample" description="Choose a unique sample code. You can edit the name later, but the code is permanent." />
    <form className="card form-grid sample-identity-form" ref={formRef} onSubmit={submit} aria-busy={saving}>
      <div>
        <label>Sample code<input name="code" required disabled={saving} placeholder="e.g. SOD-2026-014" {...fieldProps("code")} /></label>
        {errorFor("code")}
      </div>
      <div>
        <label>Sample name<input name="title" required disabled={saving} placeholder="What is this sample?" {...fieldProps("title")} /></label>
        {errorFor("title")}
      </div>
      <div className="sample-creation-status">
        <label>Status<select name="status" defaultValue={DEFAULT_SAMPLE_STATUS} disabled={saving} aria-describedby="sample-status-hint">
          {SAMPLE_CREATION_STATUSES.map((status) => <option value={status} key={status}>{SAMPLE_STATUS_LABELS[status]}</option>)}
        </select></label>
        <p id="sample-status-hint" className="card-meta">Choose Active to see this sample in Processing right away. Find stored samples under All.</p>
      </div>
      <div>
        <label>Location<input name="location" disabled={saving} placeholder="Box, lab, or tool" {...fieldProps("location")} /></label>
        {errorFor("location")}
      </div>
      <div>
        <label>Description<textarea name="description" rows={5} disabled={saving} placeholder="Optional starting context" {...fieldProps("description")} /></label>
        {errorFor("description")}
      </div>
      {errorFor()}
      {saving && <p className="visually-hidden" role="status">Creating sample…</p>}
      <div className="form-actions"><Link {...directory.backLink} className="button" aria-disabled={saving} tabIndex={saving ? -1 : undefined} onClick={(event) => { if (saving) event.preventDefault(); }}>Cancel</Link><button className="button primary" disabled={saving}>{saving ? "Creating…" : "Create sample"}</button></div>
    </form>
  </div>;
}
