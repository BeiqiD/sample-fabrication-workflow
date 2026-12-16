import { copyFileSync, mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { backup, DatabaseSync } from "node:sqlite";
import { afterAll, beforeAll, expect } from "vitest";
import { applyReferenceTestMigrations, referenceTestDatabase } from "../worker/reference-test-support";
import { sqliteFixtureImage } from "./sqlite-fixture-image";

const storageProfiles = "0017_fp2_native_storage_profiles.sql";
const nativeFiles = "0018_fp2_native_file_runtime.sql";

export async function saveVerifiedImage(source: DatabaseSync, path: string) {
  expect(source.isTransaction).toBe(false);
  const expected = sqliteFixtureImage(source);
  await backup(source, path);
  const image = new DatabaseSync(path, { readOnly: true });
  try {
    expect(sqliteFixtureImage(image)).toEqual(expected);
    expect(image.prepare("PRAGMA foreign_key_check").all()).toEqual([]);
    expect(image.prepare("PRAGMA quick_check").all()).toEqual([{ quick_check: "ok" }]);
  } finally { image.close(); }
}

/** Opt in per suite. Only the empty, deterministic prefix is shared.
 * Replaying the suffix in each copy gives migrations 0020 and 0021 their
 * own installation and recovery identities. Never copy a seeded case. */
export function useReferenceDatabaseCopies({ includeStorageProfiles = false } = {}): typeof referenceTestDatabase {
  let directory = "", nextCopy = 0;
  beforeAll(async () => {
    directory = mkdtempSync(join(tmpdir(), "reference-prefix-"));
    const source = referenceTestDatabase({ throughMigration: storageProfiles });
    try {
      if (includeStorageProfiles) await saveVerifiedImage(source, join(directory, "profiles.sqlite"));
      applyReferenceTestMigrations(source, { afterMigration: storageProfiles, throughMigration: nativeFiles });
      await saveVerifiedImage(source, join(directory, "native.sqlite"));
    } finally { source.close(); }
  });
  afterAll(() => { if (directory) rmSync(directory, { recursive: true, force: true }); });

  return (options = {}) => {
    if (!directory) throw new Error("The migrated test database is unavailable");
    const profilesOnly = includeStorageProfiles && options.throughMigration === storageProfiles;
    if (!profilesOnly && options.throughMigration !== undefined && options.throughMigration < nativeFiles) {
      return referenceTestDatabase(options);
    }
    const path = join(directory, `case-${nextCopy++}.sqlite`);
    copyFileSync(join(directory, profilesOnly ? "profiles.sqlite" : "native.sqlite"), path);
    const copy = new DatabaseSync(path, { enableForeignKeyConstraints: true });
    try {
      if (!profilesOnly) applyReferenceTestMigrations(copy, { ...options, afterMigration: nativeFiles });
      return copy;
    } catch (error) { copy.close(); throw error; }
  };
}
