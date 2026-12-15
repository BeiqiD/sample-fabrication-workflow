import type { ResearchRoot } from "../../shared/contracts/research-package-api";

const consumerColumns = ["kind", "id", "sub", "slot", "alias_id", "file_id", "expected_purpose"] as const;

export const PACKAGE_SNAPSHOT_ROOTS_SQL = `WITH RECURSIVE
 capture AS MATERIALIZED(SELECT ? AS roots_json,? AS job_id,? AS captured_at),
 roots AS MATERIALIZED(SELECT json_extract(value,'$.kind') kind,json_extract(value,'$.id') id FROM capture,json_each(roots_json))`;

/** Tables reached directly by one scope key. A key can select multiple rows
 * (all Steps belonging to a Run, for example). */
const scopeSources = {
  selected_samples: ["selected_sample", "samples", "id"],
  selected_runs: ["selected_run", "runs", "id"],
  selected_run_steps: ["selected_step", "run_steps", "id"],
  selected_run_plan_revisions: ["selected_run", "run_plan_revisions", "run_id"],
  selected_run_step_plan_links: ["plan", "run_step_plan_links", "run_plan_revision_id"],
  selected_comment_targets: ["selected_step", "comment_submission_targets", "run_step_id"],
  selected_comment_occurrences: ["selected_step", "run_step_comments", "run_step_id"],
  selected_comments: ["selected_comment", "comment_submissions", "id"],
  selected_comment_items: ["selected_comment", "comment_submission_items", "submission_id"],
  selected_execution_images: ["selected_step", "run_step_assets", "run_step_id"],
  selected_proposals: ["verification", "recipe_change_proposals", "source_verification_id"],
  selected_families: ["family", "recipe_families", "id"],
  selected_definitions: ["definition", "step_definitions", "hash"],
  selected_recipe_revisions: ["recipe", "template_versions", "id"],
  selected_template_steps: ["recipe", "template_steps", "template_version_id"],
  selected_states: ["state", "state_representations", "hash"],
  selected_state_assets: ["state", "state_representation_assets", "state_hash"],
  selected_metrology_references: ["recipe", "metrology_template_references", "template_version_id"],
  selected_events: ["full_sample", "events", "sample_id"],
  selected_verifications: ["verification", "state_verifications", "id"],
  selected_verification_steps: ["verification", "state_verification_steps", "verification_id"],
  selected_attachment_derivatives: ["derivative", "attachment_derivatives", "id"],
  selected_source_imports: ["recipe", "imports", "template_version_id"],
} as const;
type ScopedSource = keyof typeof scopeSources;
export interface ScopedProjection {
  table: ScopedSource;
  fields: readonly string[];
  condition?: string;
}

function scopedTableSql(table: ScopedSource) {
  const [kind, source, key] = scopeSources[table];
  return `${table} AS MATERIALIZED(SELECT s.* FROM ${source} s JOIN scope i ON i.kind='${kind}' AND i.id=s.${key})`;
}

export function isScopedSource(table: string): table is ScopedSource {
  return Object.hasOwn(scopeSources, table);
}

/** Project several record kinds or File slots in one pass over scope.
 * Only the active slot receives a non-NULL join key. The presence check uses
 * that key, so rows with NULL fields and distinct slots on one row survive.
 * Both the columns and expressions (using the source alias s) are internal. */
export function scopedRowsSql(name: string, columns: readonly string[], rows: readonly ScopedProjection[]) {
  if (!rows.length || rows.length > 62 || !columns.length || rows.some(row => row.fields.length !== columns.length)) {
    throw new Error("Invalid scoped projection");
  }
  const slot = `${name}_slot`;
  const qualify = (expression: string, i: number) => expression.replaceAll(/\bs\./g, `t${i}.`);
  const choose = (expressions: string[]) => `CASE b.slot ${expressions.map((expression, i) => `WHEN ${i} THEN ${qualify(expression, i)}`).join(" ")} END`;
  const branches = rows.map(({ table }, i) => `('${scopeSources[table][0]}',${i})`);
  const joins = rows.map(({ table }, i) => {
    const [, source, key] = scopeSources[table];
    return `LEFT JOIN ${source} t${i} ON t${i}.${key}=CASE WHEN b.slot=${i} THEN x.id END`;
  });
  const present = rows.map(({ table, condition }) => `s.${scopeSources[table][2]} IS NOT NULL${condition ? " AND (" + condition + ")" : ""}`);
  return `${slot}(kind,slot) AS MATERIALIZED(VALUES ${branches.join(",")}),
    ${name}(${columns.join(",")}) AS MATERIALIZED(
      SELECT ${columns.map((_, j) => choose(rows.map(row => row.fields[j]))).join(",\n        ")}
      FROM scope x JOIN ${slot} b ON b.kind=x.kind
        ${joins.join("\n        ")}
      WHERE ${choose(present)})`;
}

/** Each scope role determines which records are reachable. For instance,
 * a context Sample cannot pull in its other Runs, a predecessor cannot pull in
 * unrelated verifications, and an incidental Comment cannot select more Runs.
 * UNION deduplicates (role,id) including shared definitions and cycles.
 *
 * Each rule is a keyed lookup from the current id to zero or more child ids.
 * The rules are closed over schema identifiers. One rule is active at a time,
 * keeping the recursive term below D1's compound SELECT limit. Downstream
 * queries join this one set instead of expanding the same CTE tree per path.
 */
type ScopeRule = readonly [from: string, to: string, table: string, key: string, value: string, guard?: string];
const contextRules: ScopeRule[] = [
  ["source:sample", "full_sample", "samples", "id", "id"],
  ["full_sample", "selected_sample", "samples", "id", "id"],
  ["full_sample", "source:run", "runs", "sample_id", "id"],
  ["full_sample", "verification", "state_verifications", "sample_id", "id"],
  ["source:comment_occurrence", "source:run_step", "run_step_comments", "id", "run_step_id"],
  ["source:execution_image", "source:run_step", "run_step_assets", "id", "run_step_id"],
  ["source:run_step", "source:run", "run_steps", "id", "run_id"],
  ["source:comment_attachment", "source:comment", "comment_submission_items", "id", "submission_id"],
  ["source:comment", "explicit_comment", "comment_submissions", "id", "id"],
  ["explicit_comment", "source:run", "comment_submission_targets", "submission_id", "run_id"],
  ["explicit_comment", "selected_sample", "comment_submissions", "id", "sample_id", "context_kind='sample'"],
  ["source:run", "base_run", "runs", "id", "id"],
  ["base_run", "base_step", "run_steps", "run_id", "id"],
  ["base_step", "verification", "state_verifications", "after_run_step_id", "id"],
  ["base_run", "selected_run", "runs", "id", "id"],
  ["verification", "verification", "state_verifications", "id", "previous_verification_id"],
  ["verification", "verification_step", "state_verifications", "id", "after_run_step_id"],
  ["verification", "verification_step", "state_verification_steps", "verification_id", "run_step_id"],
  ["verification", "verification_plan", "state_verifications", "id", "run_plan_revision_id"],
  ["verification_step", "selected_run", "run_steps", "id", "run_id"],
  ["verification_plan", "selected_run", "run_plan_revisions", "id", "run_id"],
  ["selected_run", "selected_run", "runs", "id", "predecessor_run_id"],
  ["selected_run", "selected_sample", "runs", "id", "sample_id"],
  ["selected_run", "selected_step", "run_steps", "run_id", "id"],
];

const recordRules: ScopeRule[] = [
  ["full_sample", "selected_comment", "comment_submissions", "sample_id", "id", "context_kind='sample'"],
  ["explicit_comment", "selected_comment", "comment_submissions", "id", "id"],
  ["selected_step", "selected_comment", "run_step_comments", "run_step_id", "submission_id"],
  ["selected_step", "selected_comment", "comment_submission_targets", "run_step_id", "submission_id"],
  ["selected_comment", "item_file", "comment_submission_items", "submission_id", "file_id"],
  ["selected_comment", "item_asset", "comment_submission_items", "submission_id", "asset_id"],
  ["item_file", "derivative", "attachment_derivatives", "derived_file_id", "id"],
  ["item_asset", "derivative", "attachment_derivatives", "derived_asset_id", "id"],

  ["recipe", "family", "template_versions", "id", "recipe_family_id"],
  ["selected_run", "family", "runs", "id", "recipe_family_id"],
  ["verification", "family", "recipe_change_proposals", "source_verification_id", "recipe_family_id"],
  ["selected_step", "definition", "run_steps", "id", "definition_hash"],
  ["recipe", "definition", "template_steps", "template_version_id", "definition_hash"],
  ["selected_run", "plan", "run_plan_revisions", "run_id", "id"],
  ["selected_run", "source:recipe_revision", "runs", "id", "template_version_id"],
  ["selected_run", "source:recipe_revision", "run_plan_revisions", "run_id", "template_version_id"],
  ["verification", "source:recipe_revision", "recipe_change_proposals", "source_verification_id", "source_template_version_id"],
  ["source:metrology_reference", "source:recipe_revision", "metrology_template_references", "id", "template_version_id"],
  ["selected_step", "step_template", "run_steps", "id", "template_step_id"],
  ["step_template", "source:recipe_revision", "template_steps", "id", "template_version_id"],
  ["source:recipe_revision", "recipe", "template_versions", "id", "id"],
  ["selected_sample", "state", "samples", "id", "inherited_state_hash"],
  ["selected_run", "state", "runs", "id", "initial_state_hash"],
  ["recipe", "state", "template_versions", "id", "initial_state_hash"],
  ["selected_step", "state", "run_steps", "id", "expected_state_hash"],
  ["recipe", "state", "template_steps", "template_version_id", "expected_state_hash"],
  ["verification", "state", "state_verifications", "id", "expected_state_hash"],
];

function scopeSql(includeRecords: boolean) {
  // Two seeds and at most two recursive terms fit workerd's five-term limit.
  // Splitting context from record lookups also keeps each join below 64 tables.
  const groups = includeRecords ? [contextRules, recordRules] : [contextRules];
  const terms = groups.map((rules, group) => {
    const routes = rules.map(([from, to], i) => `('${from}','${to}',${i})`);
    const joins = rules.map(([, , table, key, , guard], i) => {
      const filter = guard ? ` AND e${i}.${guard}` : "";
      return `LEFT JOIN ${table} e${i} ON e${i}.${key}=CASE WHEN r.edge=${i} THEN s.id END${filter}`;
    });
    // Only the active edge can match. A NULL foreign key ends this path.
    const id = `COALESCE(${rules.map(([, , , , value], i) => `e${i}.${value}`).join(",")})`;
    return {
      routes: `routes_${group}(parent,child,edge) AS MATERIALIZED(VALUES ${routes.join(",")})`,
      step: `SELECT r.child,${id} FROM scope s JOIN routes_${group} r ON r.parent=s.kind
        ${joins.join("\n        ")} WHERE ${id} IS NOT NULL`,
    };
  });
  return `${terms.map(term => term.routes).join(",\n ")},
   scope(kind,id) AS MATERIALIZED(
    SELECT 'source:sample',id FROM roots WHERE kind='sample'
    UNION SELECT 'source:'||target_type,target_id FROM selected_references WHERE tombstoned_at IS NULL
    UNION ${terms.map(term => term.step).join("\n    UNION ")})`;
}

function contextClosureSql(includeRecords: boolean) {
  return `${PACKAGE_SNAPSHOT_ROOTS_SQL},
 selected_projects AS MATERIALIZED(SELECT p.* FROM projects p JOIN roots r ON r.kind='project' AND r.id=p.id),
 selected_project_items AS MATERIALIZED(SELECT i.* FROM project_items i JOIN selected_projects p ON p.id=i.project_id),
 selected_references AS MATERIALIZED(SELECT DISTINCT r.* FROM reference_targets r JOIN selected_project_items i ON i.reference_target_id=r.id),
 ${scopeSql(includeRecords)},
 ${(["selected_samples", "selected_runs", "selected_run_steps"] as const).map(scopedTableSql).join(",\n ")}`;
}

export const PACKAGE_SNAPSHOT_CONTEXT_CLOSURE_SQL = contextClosureSql(false);
// Keep eligibility per binding. A report may include multiple aliases of one
// usable File, while a data package requires every binding to be usable.
// Preview counts derivations from the eligible set. Serialization uses both
// endpoints of the already pinned inventory in the same transaction.
export const PACKAGE_SNAPSHOT_CLOSURE_SQL = `${contextClosureSql(true)},
 ${scopedTableSql("selected_comment_items")},
 selected_project_contents AS MATERIALIZED(SELECT c.* FROM project_contents c JOIN selected_projects p ON p.id=c.project_id),
 selected_project_attachments AS MATERIALIZED(SELECT a.* FROM project_content_attachments a JOIN selected_project_contents c ON c.id=a.project_content_id),
 selected_project_placements AS MATERIALIZED(SELECT p.* FROM project_map_placements p JOIN selected_project_items i ON i.id=p.project_item_id),
 selected_project_edges AS MATERIALIZED(SELECT e.* FROM project_edges e JOIN selected_projects p ON p.id=e.project_id),
 ${scopedRowsSql("scoped_consumers", consumerColumns, [
   { table: "selected_attachment_derivatives", fields: ["'attachment_derivative'", "s.id", "''", "'derived'", "'asset:'||s.derived_asset_id", "s.derived_file_id", "'derived_preview'"],
     condition: "s.derived_asset_id IS NOT NULL OR s.derived_file_id IS NOT NULL" },
   { table: "selected_state_assets", fields: ["'state_representation_asset'", "s.state_hash", "s.asset_id", "'primary'", "'asset:'||s.asset_id", "s.file_id", "'embedded_content'"] },
   { table: "selected_execution_images", fields: ["'run_step_asset'", "s.id", "''", "'primary'", "'asset:'||s.asset_id", "s.file_id", "NULL"] },
   { table: "selected_metrology_references", fields: ["'metrology_template_reference'", "s.id", "''", "'primary'", "'asset:'||s.asset_id", "s.file_id", "NULL"] },
   { table: "selected_comment_occurrences", fields: ["'run_step_comment'", "s.id", "''", "'primary'", "'asset:'||s.asset_id", "s.file_id", "'embedded_content'"],
     condition: "s.asset_id IS NOT NULL OR s.file_id IS NOT NULL" },
   { table: "selected_verifications", fields: ["'state_verification'", "s.id", "''", "'evidence'", "'asset:'||s.evidence_asset_id", "s.evidence_file_id", "'embedded_content'"],
     condition: "s.evidence_asset_id IS NOT NULL OR s.evidence_file_id IS NOT NULL" },
   { table: "selected_comment_items", fields: ["'comment_submission_item'", "s.id", "''", "'primary'", "COALESCE('asset:'||s.asset_id,'managed:'||s.storage_object_id)", "s.file_id",
     "CASE WHEN s.kind='attachment' THEN 'research_source' WHEN s.kind='comment_image' AND s.related_item_id IS NOT NULL THEN 'derived_preview' ELSE 'embedded_content' END"],
     condition: "s.asset_id IS NOT NULL OR s.storage_object_id IS NOT NULL OR s.file_id IS NOT NULL" },
   { table: "selected_events", fields: ["'event'", "s.id", "''", "'primary'", "'asset:'||json_extract(s.metadata_json,'$.assetId')", "s.asset_file_id", "'embedded_content'"],
     condition: "s.asset_file_id IS NOT NULL OR NULLIF(trim(s.asset_key),'') IS NOT NULL" },
   { table: "selected_events", fields: ["'event'", "s.id", "''", "'thumbnail'", "'asset:'||json_extract(s.metadata_json,'$.thumbnailAssetId')", "s.thumbnail_file_id", "'derived_preview'"],
     condition: "s.thumbnail_file_id IS NOT NULL OR(json_valid(s.metadata_json) AND json_type(s.metadata_json,'$.thumbnailKey')='text' AND NULLIF(trim(json_extract(s.metadata_json,'$.thumbnailKey')),'') IS NOT NULL)" },
   { table: "selected_source_imports", fields: ["'import'", "s.id", "''", "'workbook'", "NULL", "s.workbook_file_id", "'provenance'"],
     condition: "s.workbook_file_id IS NOT NULL OR NULLIF(trim(s.workbook_asset_key),'') IS NOT NULL" },
   { table: "selected_source_imports", fields: ["'import'", "s.id", "''", "'manifest'", "NULL", "s.manifest_file_id", "'provenance'"],
     condition: "s.manifest_file_id IS NOT NULL OR NULLIF(trim(s.manifest_asset_key),'') IS NOT NULL" },
   { table: "selected_recipe_revisions", fields: ["'template_version'", "s.id", "''", "'source'", "NULL", "s.source_file_id", "'provenance'"],
     condition: "s.source_file_id IS NOT NULL OR NULLIF(trim(s.source_asset_key),'') IS NOT NULL" },
 ])},
 required_consumers AS MATERIALIZED(
   SELECT * FROM scoped_consumers
   UNION ALL SELECT 'project_content_attachment',project_content_id,'','primary',COALESCE('asset:'||asset_id,'managed:'||storage_object_id),file_id,NULL FROM selected_project_attachments),
 base_bindings AS MATERIALIZED(SELECT c.*,CASE WHEN c.file_id IS NOT NULL THEN 'resolved'
   WHEN d.decision='admitted_unresolved' THEN 'admitted_unresolved' ELSE 'legacy_pending' END resolution_state FROM required_consumers c
   LEFT JOIN file_consumer_migration_decisions d ON d.consumer_kind=c.kind AND d.consumer_id=c.id AND d.consumer_sub_id=c.sub AND d.file_slot=c.slot),
 selected_derived_file_ids AS MATERIALIZED(SELECT f.id file_id FROM files f JOIN base_bindings b ON b.file_id=f.id
    WHERE (b.kind='comment_submission_item' AND b.expected_purpose='derived_preview') OR (b.kind='event' AND b.slot='thumbnail')
      OR b.kind IN('attachment_derivative','run_step_asset','metrology_template_reference','project_content_attachment')),
 imported_claims AS MATERIALIZED(SELECT r.record_kind,r.record_json,m.destination_id,
   derived.result_file_id derived_file_id,derived.candidate_asset_id derived_asset_id,derived.purpose derived_purpose,
   original.result_file_id source_file_id,original.candidate_asset_id source_asset_id,original.purpose source_purpose
   FROM research_package_records r JOIN research_package_jobs j ON j.id=r.job_id AND j.kind='import' AND j.state='completed' AND j.phase='done'
   JOIN research_package_identity_maps m ON m.job_id=j.id AND m.entity_kind=r.record_kind AND m.source_id=r.source_id
   JOIN research_package_files derived ON derived.job_id=j.id AND derived.entry_kind='payload' AND derived.state='published'
     AND derived.logical_file_id=json_extract(r.record_json,'$.data.derivedPackageFileId')
   LEFT JOIN research_package_files original ON original.job_id=j.id AND original.entry_kind='payload' AND original.state='published'
     AND original.logical_file_id=json_extract(r.record_json,'$.data.sourcePackageFileId')
   WHERE r.record_kind IN('fileDerivation','attachmentDerivative') AND derived.purpose='derived_preview'
     AND derived.result_file_id IN(SELECT file_id FROM selected_derived_file_ids)
     AND (r.record_kind='attachmentDerivative' OR original.result_file_id IS NOT NULL)),
 claim_slots(slot) AS MATERIALIZED(VALUES('derived'),('source')),
 required_bindings AS MATERIALIZED(SELECT * FROM base_bindings
   UNION ALL SELECT 'package_claim',c.destination_id,'',k.slot,'asset:'||iif(k.slot='derived',c.derived_asset_id,c.source_asset_id),
     iif(k.slot='derived',c.derived_file_id,c.source_file_id),iif(k.slot='derived',c.derived_purpose,c.source_purpose),'resolved'
   FROM imported_claims c JOIN claim_slots k ON k.slot='derived' OR c.source_file_id IS NOT NULL),
 evaluated_bindings AS MATERIALIZED(SELECT b.file_id,b.alias_id,
   b.resolution_state='resolved' AND EXISTS(SELECT 1 FROM file_usable_publications f WHERE f.file_id=b.file_id AND f.access_scope='system'
     AND (b.expected_purpose IS NULL OR b.expected_purpose=f.purpose)) usable
   FROM required_bindings b),
 file_aliases AS MATERIALIZED(SELECT file_id,alias_id,max(usable) usable,sum(1-usable) unavailable
   FROM evaluated_bindings GROUP BY file_id,alias_id),
 file_inventory AS MATERIALIZED(SELECT *,max(usable) OVER(PARTITION BY file_id) selected FROM file_aliases),
 selected_files AS MATERIALIZED(SELECT DISTINCT file_id FROM evaluated_bindings WHERE usable),
 selected_representations AS MATERIALIZED(SELECT f.*,b.alias_id FROM file_inventory b JOIN file_publications f ON f.file_id=b.file_id WHERE b.selected),
 pinned_derivations AS MATERIALIZED(SELECT d.* FROM file_derivations d WHERE d.source_file_id IN(SELECT source_file_id FROM captured_files)
    AND d.derived_file_id IN(SELECT source_file_id FROM captured_files)),
 selected_derivations AS MATERIALIZED(SELECT d.* FROM file_derivations d JOIN selected_files s ON s.file_id=d.source_file_id JOIN selected_files f ON f.file_id=d.derived_file_id),
 selected_assets AS MATERIALIZED(SELECT a.* FROM assets a WHERE a.id IN(SELECT substr(alias_id,7) FROM required_bindings WHERE substr(alias_id,1,6)='asset:')),
 selected_managed AS MATERIALIZED(SELECT m.* FROM managed_storage_objects m WHERE m.id IN(SELECT storage_object_id FROM selected_comment_items)
   OR m.id IN(SELECT storage_object_id FROM selected_project_attachments)),
 captured_files AS MATERIALIZED(SELECT * FROM research_package_files WHERE job_id=(SELECT job_id FROM capture) AND entry_kind='source')`;

export function packageCaptureBindings(roots: ResearchRoot[], jobId: string, createdAt: string): [string, string, string] {
  return [JSON.stringify(roots), jobId, createdAt];
}
