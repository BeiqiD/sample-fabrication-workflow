import { createHash } from "node:crypto";
import { copyFileSync, mkdtempSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { DatabaseSync } from "node:sqlite";
import { expect, it } from "vitest";
import { saveVerifiedImage } from "../../test/pristine-reference-database";
import { SqliteD1Database } from "../reference-test-support";
import { RECOVERY_MIGRATIONS } from "./trusted-schema";
import { installLegacySystemBackupHolds } from "./backup-holds-legacy-test-support";
import { installSystemBackupHolds } from "./backup-snapshot";
import { installPortableSystemBackupHolds } from "./portable-backup-holds";

it("preserves frozen seven-source UNION results on actual populated 22-migration files for both V1 and current hold readers", async () => {
  const directory = mkdtempSync(join(tmpdir(), "historical-hold-equivalence-"));
  const at = "2026-10-10T12:00:00.000Z", results = [];
  const prefix = "0018_fp2_native_file_runtime.sql";
  const empty = join(directory, "empty.sqlite");
  const identities = [];
  try {
    expect(RECOVERY_MIGRATIONS).toHaveLength(22);
    expect(RECOVERY_MIGRATIONS[17].name).toBe(prefix);
    for (const [index, installer] of [installLegacySystemBackupHolds, installSystemBackupHolds, installPortableSystemBackupHolds].entries()) {
      const path = join(directory, `${index}.sqlite`);
      if (index > 0) copyFileSync(empty, path);
      const native = new DatabaseSync(path);
      try {
        native.exec("PRAGMA foreign_keys=ON");
        for (const migration of RECOVERY_MIGRATIONS) {
          const sql = readFileSync(new URL(`../../migrations/${migration.name}`, import.meta.url), "utf8");
          expect(createHash("sha256").update(sql).digest("hex")).toBe(migration.sha256);
          // Only the first file builds the empty prefix. Every reader runs
          // 0019–0022 and receives its own installation identities and data.
          if (index > 0 && migration.name <= prefix) continue;
          if (migration.name !== "0001_v3_baseline.sql") {
            native.exec(sql);
            if (migration.name === prefix) await saveVerifiedImage(native, empty);
            continue;
          }
          // Only the empty baseline batches its original DDL commits. Later
          // migration PRAGMA/rebuild boundaries retain original autocommit.
          native.exec("BEGIN");
          try { native.exec(sql); native.exec("COMMIT"); }
          catch (error) {
            try { native.exec("ROLLBACK"); }
            catch (rollbackError) { throw new AggregateError([error, rollbackError], "Fixture baseline and rollback failed"); }
            throw error;
          }
        }
        expect(native.prepare("SELECT count(*) n FROM sqlite_schema WHERE name='local_accounts'").get()?.n).toBe(0);
        identities.push(native.prepare(`SELECT p.installation_id AS research, r.installation_id AS recovery, r.incarnation
          FROM research_package_source_identity p, system_recovery_runtime r`).get()!);
        native.prepare("INSERT INTO samples(id,code,title,created_at,updated_at) VALUES('kept','KEPT','Retained',?,?)").run(at, at);
        native.prepare("INSERT INTO system_recovery_jobs(id,request_id,actor,kind,state,phase,input_json,accepted_at,updated_at) VALUES('proof','proof','admin@example.test','backup','queued','snapshot','{}',?,?)").run(at, at);
        for (const key of ["Kept-Source", "kept-source", "claimed-source"])
          native.prepare("INSERT INTO assets(id,r2_key,original_name,mime_type,byte_size,status,created_at) VALUES(?,?,'source.bin','application/octet-stream',4,'ready',?)").run(key, key, at);
        native.prepare("INSERT INTO events(id,sample_id,kind,asset_key,metadata_json,created_at) VALUES('duplicate','kept','image','kept-source','{}',?)").run(at);
        native.prepare("INSERT INTO blob_gc_ledger(store_kind,provider,object_key,state,operation_id,orphaned_at,deletion_started_at,deleted_at,attempt_count,updated_at) VALUES('r2','r2','claimed-source','deleted','old-claim',?,?,?,1,?)").run(at, at, at, at);
        expect(native.prepare("SELECT first_state FROM file_shadow_legacy_deletion_claims WHERE object_key='claimed-source'").get()?.first_state).toBe("deleted");
        const db = new SqliteD1Database(native) as unknown as D1Database;
        await db.batch(installer(db, "proof", at)); await db.batch(installer(db, "proof", at));
        results.push(native.prepare("SELECT job_id,store_kind,provider,object_key,released_at FROM system_recovery_legacy_holds ORDER BY object_key").all());
        expect(native.prepare("PRAGMA foreign_key_check").all()).toEqual([]);
      } finally { native.close(); }
    }
    const expected = ["Kept-Source", "kept-source"].map(object_key => ({ job_id: "proof", store_kind: "r2", provider: "r2", object_key, released_at: null }));
    expect(results).toEqual([expected, expected, expected]);
    for (const key of ["research", "recovery", "incarnation"]) {
      const values = identities.map(row => row[key]);
      for (const value of values) expect(value).toMatch(/^[0-9a-f]{32}$/);
      expect(new Set(values).size).toBe(3);
    }
  } finally { rmSync(directory, { recursive: true, force: true }); }
}, 20_000);
