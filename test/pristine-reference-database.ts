import { copyFileSync, mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { backup, DatabaseSync } from "node:sqlite";
import { afterAll, beforeAll, expect } from "vitest";
import { applyReferenceTestMigrations, referenceTestDatabase } from "../worker/reference-test-support";
import { sqliteFixtureImage } from "./sqlite-fixture-image";

const throughMigration = "0018_fp2_native_file_runtime.sql";

/** Opt in per suite. Only the empty, deterministic prefix is shared.
 * Replaying the suffix in each copy gives migrations 0020 and 0021 their
 * own installation and recovery identities. Never copy a seeded case. */
export function useReferenceDatabaseCopies(): typeof referenceTestDatabase {
  let directory = "", pristine = "", nextCopy = 0;
  beforeAll(async () => {
    directory = mkdtempSync(join(tmpdir(), "reference-prefix-"));
    pristine = join(directory, "pristine.sqlite");
    const source = referenceTestDatabase({ throughMigration });
    try {
      const expected = sqliteFixtureImage(source);
      await backup(source, pristine);
      const image = new DatabaseSync(pristine, { readOnly: true });
      try {
        expect(sqliteFixtureImage(image)).toEqual(expected);
        expect(image.prepare("PRAGMA foreign_key_check").all()).toEqual([]);
        expect(image.prepare("PRAGMA quick_check").all()).toEqual([{ quick_check: "ok" }]);
      } finally { image.close(); }
    } finally { source.close(); }
  });
  afterAll(() => { if (directory) rmSync(directory, { recursive: true, force: true }); });

  return (options = {}) => {
    if (!pristine) throw new Error("The migrated test database is unavailable");
    if (options.throughMigration !== undefined && options.throughMigration < throughMigration) {
      return referenceTestDatabase(options);
    }
    const path = join(directory, `case-${nextCopy++}.sqlite`);
    copyFileSync(pristine, path);
    const copy = new DatabaseSync(path, { enableForeignKeyConstraints: true });
    try {
      applyReferenceTestMigrations(copy, { ...options, afterMigration: throughMigration });
      return copy;
    } catch (error) { copy.close(); throw error; }
  };
}
