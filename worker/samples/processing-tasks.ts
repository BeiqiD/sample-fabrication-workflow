import { HTTPException } from "hono/http-exception";
import { PROCESSING_TASK_STATUSES, type ProcessingTask, type ProcessingTaskPage } from "../../shared/types";
import { likeBindings, paginationMeta, readPagination, repeatedLikeSql, searchTokens } from "../directory-query";
import { configurationSqlInteger } from "../runtime/configuration-sql";
import type { ReadSqlDatabase, ReadSqlRow } from "../runtime/read-sql";
import { sampleReadText } from "./read-decoding";
import type { SampleReadQuery } from "./read-service";

const order = "priority, sample_code COLLATE NOCASE, sample_id, sequence_no, run_id, position, step_id";
const searchFields = "LOWER(sample_code || ' ' || sample_title || ' ' || run_name || ' ' || step_title || ' ' || COALESCE(tool_name,''))";
function task(row: ReadSqlRow): ProcessingTask {
  const status = PROCESSING_TASK_STATUSES.find(s => s === row.step_status);
  if (!status || row.entry_kind !== "metrology" && row.entry_kind !== "fabrication") {
    throw new TypeError("Invalid processing task");
  }
  return {
    sampleId: sampleReadText(row.sample_id, "task.sample_id"),
    sampleCode: sampleReadText(row.sample_code, "task.sample_code"),
    sampleTitle: sampleReadText(row.sample_title, "task.sample_title"),
    runId: sampleReadText(row.run_id, "task.run_id"),
    runName: sampleReadText(row.run_name, "task.run_name"),
    sequenceNo: configurationSqlInteger(row.sequence_no, "task.sequence_no"),
    stepId: sampleReadText(row.step_id, "task.step_id"),
    title: sampleReadText(row.step_title, "task.step_title"),
    toolName: row.tool_name === null ? null : sampleReadText(row.tool_name, "task.tool_name"),
    entryKind: row.entry_kind, status,
    updatedAt: sampleReadText(row.updated_at, "task.updated_at"),
  };
}

// Counts and the requested page come from one read snapshot. Select only
// navigation and display fields, never full records, media or note bodies.
export async function readProcessingTasks(db: ReadSqlDatabase, query: SampleReadQuery): Promise<ProcessingTaskPage> {
  const status = query("status") || "all";
  const filter = PROCESSING_TASK_STATUSES.find(s => s === status);
  const text = (query("q") || "").trim();
  const { page, pageSize, offset } = readPagination(query("page"), query("pageSize"), 25);
  if ((!filter && status !== "all") || text.length > 160 || !Number.isSafeInteger(offset)) {
    throw new HTTPException(400, { message: "Invalid processing task filter" });
  }
  const tokens = searchTokens(text);
  const result = await db.prepare(`
    WITH available AS (
      SELECT s.id AS sample_id, s.code AS sample_code, s.title AS sample_title,
        r.id AS run_id, r.sequence_no,
        CASE WHEN r.run_kind = 'metrology' THEN r.template_name_snapshot
          ELSE COALESCE(tv.name, r.template_name_snapshot) END AS run_name,
        rs.id AS step_id, COALESCE(rs.title, sd.name, 'Untitled step') AS step_title,
        COALESCE(rs.tool_name, sd.tool_name) AS tool_name,
        rs.entry_kind, rs.status AS step_status, rs.position, rs.updated_at,
        CASE rs.status WHEN 'blocked' THEN 0 WHEN 'in_progress' THEN 1 ELSE 2 END AS priority
      FROM samples s
      JOIN runs r ON r.sample_id = s.id AND r.status = 'active' AND r.deleted_at IS NULL
      JOIN run_steps rs ON rs.run_id = r.id AND rs.plan_status = 'current' AND rs.deleted_at IS NULL
      LEFT JOIN step_definitions sd ON sd.hash = rs.definition_hash
      LEFT JOIN run_plan_revisions rpr ON rpr.id = r.current_plan_revision_id
      LEFT JOIN template_versions tv ON tv.id = rpr.template_version_id
      WHERE s.deleted_at IS NULL AND rs.status IN ('blocked', 'in_progress', 'pending')
    ), matching AS (
      SELECT * FROM available ${tokens.length ? "WHERE " + repeatedLikeSql(searchFields, tokens) : ""}
    ), totals AS (
      SELECT COUNT(CASE WHEN step_status = 'blocked' THEN 1 END) AS blocked,
        COUNT(CASE WHEN step_status = 'in_progress' THEN 1 END) AS in_progress,
        COUNT(CASE WHEN step_status = 'pending' THEN 1 END) AS pending
      FROM matching
    ), task_page AS (
      SELECT * FROM matching ${filter ? "WHERE step_status = ?" : ""}
      ORDER BY ${order} LIMIT ? OFFSET ?
    )
    SELECT totals.*, task_page.* FROM totals LEFT JOIN task_page ON 1 = 1 ORDER BY ${order}
  `).bind(...likeBindings(tokens), ...(filter ? [filter] : []), pageSize, offset).all();
  const [row] = result.results;
  const counts = {
    blocked: configurationSqlInteger(row.blocked, "task.blocked"),
    in_progress: configurationSqlInteger(row.in_progress, "task.in_progress"),
    pending: configurationSqlInteger(row.pending, "task.pending"),
  };
  const total = filter ? counts[filter] : counts.blocked + counts.in_progress + counts.pending;
  return { counts, tasks: result.results.filter(r => r.step_id !== null).map(task), pagination: paginationMeta(total, page, pageSize) };
}
