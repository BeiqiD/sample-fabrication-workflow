import { DatabaseSync, type SQLInputValue, type StatementSync } from "node:sqlite";
import { afterEach, describe, expect, it, vi } from "vitest";
import { useReferenceDatabaseCopies } from "../test/pristine-reference-database";
import { sha256Hex } from "../shared/content-addressing";
import { runBlobGarbageCollection } from "./blob-lifecycle/gc";
import { reapStaleFabubloxImports } from "./fabublox-import-recovery";
import { encodeReferenceRouteId } from "../shared/reference-destinations";
import worker from "./index";
import {
  REFERENCE_FIXTURE_IDS,
  seedReferenceGraph,
  SqliteD1Database,
} from "./reference-test-support";
import type { Env } from "./types";

const referenceTestDatabase = useReferenceDatabaseCopies();
const IMPORT_NAMESPACE = JSON.stringify({
  kind: "local-r2", installationId: "b72529f0-273b-4b72-9fc7-155a93461d83", bucketName: "fixture-assets",
});

const executionContext = {
  waitUntil: () => undefined,
  passThroughOnException: () => undefined,
  props: {},
} as unknown as ExecutionContext;

const NOW = "2026-08-14T18:00:00.000Z";

function streamBytes(bytes: Uint8Array) {
  return new ReadableStream<Uint8Array>({
    start(controller) {
      controller.enqueue(bytes);
      controller.close();
    },
  });
}

function r2Object(bytes: Uint8Array, contentType = "application/octet-stream") {
  return {
    body: streamBytes(bytes),
    size: bytes.byteLength,
    httpEtag: '"integrity-etag"',
    writeHttpMetadata(headers: Headers) {
      headers.set("content-type", contentType);
    },
  };
}

class HookedD1Statement {
  constructor(
    private readonly owner: HookedD1Database,
    readonly sql: string,
    private readonly bindings: SQLInputValue[] = [],
  ) {}

  bind(...bindings: SQLInputValue[]) {
    return new HookedD1Statement(this.owner, this.sql, bindings);
  }

  private statement(): StatementSync {
    return this.owner.database.prepare(this.sql);
  }

  async first<T>() {
    return (this.statement().get(...this.bindings) as T | undefined) ?? null;
  }

  async all<T>() {
    return {
      success: true,
      results: this.statement().all(...this.bindings) as T[],
      meta: { changes: 0 },
    };
  }

  async run() {
    return this.execute();
  }

  execute() {
    this.owner.beforeExecute?.(this.sql, this.bindings);
    const statement = this.statement();
    if (/^\s*SELECT\b/i.test(this.sql)) {
      return { success: true, results: statement.all(...this.bindings), meta: { changes: 0 } };
    }
    const result = statement.run(...this.bindings);
    const response = {
      success: true,
      results: [],
      meta: { changes: Number(result.changes) },
    };
    this.owner.afterExecute?.(this.sql, this.bindings, response);
    return response;
  }
}

class HookedD1Database {
  constructor(
    readonly database: DatabaseSync,
    readonly beforeExecute?: (query: string, bindings: unknown[]) => void,
    readonly beforeBatch?: (statements: HookedD1Statement[]) => Promise<void> | void,
    readonly afterBatch?: (statements: HookedD1Statement[]) => Promise<void> | void,
    readonly afterExecute?: (
      query: string,
      bindings: unknown[],
      response: { success: boolean; results: unknown[]; meta: { changes: number } },
    ) => void,
  ) {}

  prepare(sql: string) {
    return new HookedD1Statement(this, sql);
  }

  async batch(statements: D1PreparedStatement[]) {
    const hookedStatements = statements as unknown as HookedD1Statement[];
    await this.beforeBatch?.(hookedStatements);
    this.database.exec("BEGIN");
    try {
      const results = hookedStatements.map((statement) => statement.execute());
      this.database.exec("COMMIT");
      await this.afterBatch?.(hookedStatements);
      return results;
    } catch (error) {
      this.database.exec("ROLLBACK");
      throw error;
    }
  }
}

afterEach(() => vi.unstubAllGlobals());

describe("quarantine-aware live delivery", () => {
  it("blocks quarantined R2 assets from ordinary and execution-image routes while export remains readable", async () => {
    const database = referenceTestDatabase();
    seedReferenceGraph(database);
    database.prepare(`
      INSERT INTO blob_integrity_quarantine (
        store_kind, provider, object_key, blob_record_id, reason,
        expected_byte_size, observed_byte_size, operation_id,
        detected_at, last_checked_at
      ) VALUES ('r2', 'r2', 'reference/private/execution.png',
        'reference-execution-asset', 'size_mismatch', 11, 99,
        'operation-live-r2', ?, ?)
    `).run(NOW, NOW);
    const bytes = Uint8Array.from([1, 2, 3, 4]);
    const get = vi.fn(async (key: string) =>
      key === "reference/private/execution.png" ? r2Object(bytes, "image/png") : null);
    const env = {
      AUTH_MODE: "disabled",
      R2_BOOTSTRAP_NAMESPACE: IMPORT_NAMESPACE,
      DB: new SqliteD1Database(database) as unknown as D1Database,
      ASSETS: { get } as unknown as R2Bucket,
    } satisfies Env;

    const ordinary = await worker.fetch(new Request(
      "https://app.test/api/assets/reference/private/execution.png",
    ), env, executionContext);
    const execution = await worker.fetch(new Request(
      `https://app.test/api/references/media/execution_image/${encodeReferenceRouteId(REFERENCE_FIXTURE_IDS.executionImage)}?step=${REFERENCE_FIXTURE_IDS.stepA}`,
    ), env, executionContext);
    expect(ordinary.status).toBe(404);
    expect(execution.status).toBe(404);
    expect(get).not.toHaveBeenCalled();

    const exported = await worker.fetch(new Request(
      "https://app.test/api/exports/r2/reference/private/execution.png",
    ), env, executionContext);
    expect(exported.status).toBe(200);
    expect(new Uint8Array(await exported.arrayBuffer())).toEqual(bytes);
    expect(get).toHaveBeenCalledTimes(1);
    database.close();
  });

  it("blocks a quarantined managed Comment attachment from live download while export still reads it", async () => {
    const database = referenceTestDatabase();
    database.exec(`
      INSERT INTO samples (id, code, title, created_at, updated_at)
      VALUES ('sample-managed-live', 'M-LIVE', 'Managed live sample', '${NOW}', '${NOW}');
      INSERT INTO managed_storage_objects (
        id, provider, object_key, original_name, mime_type, byte_size,
        sha256, status, actor_email, created_at
      ) VALUES (
        'managed-live-object', 'switchdrive', 'comments/live/file.bin', 'file.bin',
        'application/octet-stream', 9,
        'dddddddddddddddddddddddddddddddddddddddddddddddddddddddddddddddd',
        'ready', 'user@example.com', '${NOW}'
      );
      INSERT INTO comment_submissions (
        id, context_kind, sample_id, body, status, actor_email,
        created_at, updated_at, completed_at
      ) VALUES (
        'managed-live-submission', 'sample', 'sample-managed-live', 'Attachment',
        'ready', 'user@example.com', '${NOW}', '${NOW}', '${NOW}'
      );
      INSERT INTO comment_submission_items (
        id, submission_id, kind, status, position, filename, mime_type,
        byte_size, storage_object_id, created_at, updated_at
      ) VALUES (
        'managed-live-item', 'managed-live-submission', 'attachment', 'ready', 0,
        'file.bin', 'application/octet-stream', 9, 'managed-live-object',
        '${NOW}', '${NOW}'
      );
      INSERT INTO blob_integrity_quarantine (
        store_kind, provider, object_key, blob_record_id, reason,
        expected_byte_size, observed_byte_size, operation_id,
        detected_at, last_checked_at
      ) VALUES (
        'managed', 'switchdrive', 'comments/live/file.bin', 'managed-live-object',
        'size_mismatch', 9, 12, 'operation-live-managed', '${NOW}', '${NOW}'
      );
    `);
    const bytes = Uint8Array.from([9, 8, 7]);
    const fetchMock = vi.fn(async () => new Response(bytes, {
      status: 200,
      headers: {
        "content-type": "application/octet-stream",
        etag: '"managed-live"',
      },
    }));
    vi.stubGlobal("fetch", fetchMock);
    const env = {
      AUTH_MODE: "disabled",
      R2_BOOTSTRAP_NAMESPACE: IMPORT_NAMESPACE,
      DB: new SqliteD1Database(database) as unknown as D1Database,
      ASSETS: {} as R2Bucket,
      MANAGED_STORAGE_PROVIDER: "switchdrive",
      SWITCHDRIVE_WEBDAV_URL: "https://drive.switch.ch/remote.php/dav/files/user%40example.ch",
      SWITCHDRIVE_USERNAME: "user@example.ch",
      SWITCHDRIVE_APP_PASSWORD: "app-password",
    } satisfies Env;

    const live = await worker.fetch(new Request(
      "https://app.test/api/attachments/managed-live-item/download",
    ), env, executionContext);
    expect(live.status).toBe(404);
    expect(fetchMock).not.toHaveBeenCalled();

    const exported = await worker.fetch(new Request(
      "https://app.test/api/exports/attachments/managed-live-item",
    ), env, executionContext);
    expect(exported.status).toBe(200);
    expect(new Uint8Array(await exported.arrayBuffer())).toEqual(bytes);
    expect(fetchMock).toHaveBeenCalledTimes(1);
    database.close();
  });
  it("rejects a quarantined Sample thumbnail before creating the record", async () => {
    const database = referenceTestDatabase();
    database.exec(`
      INSERT INTO samples (id, code, title, status, location, pinned, created_at, updated_at)
      VALUES ('sample-thumbnail-route', 'TH-ROUTE', 'Thumbnail route', 'stored', NULL, 0,
        '${NOW}', '${NOW}');
      INSERT INTO assets (
        id, r2_key, original_name, mime_type, byte_size, status, sha256, created_at
      ) VALUES
        ('asset-route-primary', 'records/route-primary.bin', 'primary.bin',
          'application/octet-stream', 4, 'ready',
          '6666666666666666666666666666666666666666666666666666666666666666', '${NOW}'),
        ('asset-route-thumbnail', 'records/route-thumbnail.bin', 'thumbnail.bin',
          'application/octet-stream', 4, 'ready',
          '7777777777777777777777777777777777777777777777777777777777777777', '${NOW}');
      INSERT INTO blob_integrity_quarantine (
        store_kind, provider, object_key, blob_record_id, reason,
        expected_byte_size, observed_byte_size, operation_id,
        detected_at, last_checked_at
      ) VALUES (
        'r2', 'r2', 'records/route-thumbnail.bin', 'asset-route-thumbnail',
        'missing', 4, NULL, 'operation-thumbnail-route', '${NOW}', '${NOW}'
      );
    `);
    const env = {
      AUTH_MODE: 'disabled',
      R2_BOOTSTRAP_NAMESPACE: IMPORT_NAMESPACE,
      DB: new SqliteD1Database(database) as unknown as D1Database,
      ASSETS: {} as R2Bucket,
    } satisfies Env;

    const response = await worker.fetch(new Request(
      'https://app.test/api/samples/sample-thumbnail-route/records',
      {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({
          expectedUpdatedAt: NOW,
          status: 'stored',
          location: '',
          pinned: false,
          assetKey: 'records/route-primary.bin',
          thumbnailKey: 'records/route-thumbnail.bin',
        }),
      },
    ), env, executionContext);
    expect(response.status).toBe(400);
    expect(await response.json()).toEqual({
      error: 'One or more uploaded assets are unavailable',
    });
    expect(database.prepare(`
      SELECT COUNT(*) AS count FROM events WHERE sample_id = 'sample-thumbnail-route'
    `).get()).toEqual({ count: 0 });
    database.close();
  });

  it("maps SQL quarantine guards to a deterministic 409 response", async () => {
    const database = referenceTestDatabase();
    database.exec(`
      INSERT INTO samples (id, code, title, status, location, pinned, created_at, updated_at)
      VALUES ('sample-quarantine-error', 'Q-409', 'Quarantine mapping', 'stored', NULL, 0,
        '${NOW}', '${NOW}');
    `);
    const d1 = new HookedD1Database(database, (query) => {
      if (/^\s*INSERT INTO events\b/i.test(query)) {
        throw new Error('blob locator is quarantined');
      }
    });
    const env = {
      AUTH_MODE: 'disabled',
      R2_BOOTSTRAP_NAMESPACE: IMPORT_NAMESPACE,
      DB: d1 as unknown as D1Database,
      ASSETS: {} as R2Bucket,
    } satisfies Env;

    const response = await worker.fetch(new Request(
      'https://app.test/api/samples/sample-quarantine-error/records',
      {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({
          expectedUpdatedAt: NOW,
          status: 'stored',
          location: '',
          pinned: false,
          body: 'A record whose guarded relationship is rejected',
        }),
      },
    ), env, executionContext);
    expect(response.status).toBe(409);
    expect(await response.json()).toEqual({
      error: 'The selected file failed an integrity check. Upload a verified replacement.',
    });
    expect(database.prepare(`
      SELECT updated_at FROM samples WHERE id = 'sample-quarantine-error'
    `).get()).toEqual({ updated_at: NOW });
    database.close();
  });
});

describe("FabuBlox storage winner recovery", () => {
  it("reconciles a valid winner inserted after initial verification and before asset registration", async () => {
    const database = referenceTestDatabase();
    const workbookBytes = Uint8Array.from([80, 75, 3, 4, 20, 26, 8, 0]);
    const workbookBuffer = workbookBytes.buffer.slice(
      workbookBytes.byteOffset,
      workbookBytes.byteOffset + workbookBytes.byteLength,
    ) as ArrayBuffer;
    const workbookSha = await sha256Hex(workbookBuffer);
    const winnerKey = "race/winner.xlsx";
    const stored = new Map<string, Uint8Array>([[winnerKey, workbookBytes]]);
    const deletedKeys: string[] = [];
    let injected = false;
    const d1 = new HookedD1Database(database, (query, bindings) => {
      if (injected || !/^\s*INSERT INTO assets\b/i.test(query)
        || bindings.at(-1) !== workbookSha) return;
      injected = true;
      database.prepare(`
        INSERT INTO assets (
          id, r2_key, original_name, mime_type, byte_size,
          status, actor_email, created_at, sha256
        ) VALUES (
          'fabublox-race-winner', ?, 'race.xlsx',
          'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet', ?,
          'ready', 'winner@example.com', ?, ?
        )
      `).run(winnerKey, workbookBytes.byteLength, NOW, workbookSha);
    });
    const put = vi.fn(async (key: string, value: unknown) => {
      stored.set(key, new Uint8Array(await new Response(value as BodyInit).arrayBuffer()));
    });
    const remove = vi.fn(async (key: string) => {
      deletedKeys.push(key);
      stored.delete(key);
    });
    const head = vi.fn(async (key: string) => {
      const bytes = stored.get(key);
      return bytes ? r2Object(bytes) : null;
    });
    const env = {
      AUTH_MODE: "disabled",
      R2_BOOTSTRAP_NAMESPACE: IMPORT_NAMESPACE,
      DB: d1 as unknown as D1Database,
      ASSETS: {
        put,
        delete: remove,
        head,
        get: vi.fn(async (key: string) => {
          const bytes = stored.get(key);
          return bytes ? r2Object(bytes) : null;
        }),
        list: vi.fn(async () => ({ objects: [], truncated: false })),
      } as unknown as R2Bucket,
    } satisfies Env;
    const manifest = {
      schemaVersion: 2,
      title: "Race-safe imported process",
      source: {
        fileName: "race.xlsx",
        fileSha256: workbookSha,
        sheetName: "Process",
      },
      initialSubstrateStep: null,
      steps: [{
        localId: "step-1",
        sourceRow: 2,
        position: 0,
        stepNumber: "1",
        sectionName: null,
        name: "Lithography",
        toolName: null,
        parametersText: null,
        commentsText: null,
        imageIds: [],
        rawCells: {},
      }],
      images: [],
      initialStateImageIds: [],
      warnings: [],
    };
    const form = new FormData();
    form.set("workbook", new File([workbookBytes], "race.xlsx", {
      type: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
    }));
    form.set("manifest", new File([JSON.stringify(manifest)], "manifest.json", {
      type: "application/json",
    }));

    const response = await worker.fetch(new Request(
      "https://app.test/api/imports/fabublox",
      { headers: { "X-Import-Request-Id": crypto.randomUUID() }, method: "POST", body: form },
    ), env, executionContext);
    expect(response.status).toBe(201);
    expect(injected).toBe(true);
    const result = await response.json<{ id: string; templateVersionId: string }>();
    expect(database.prepare(`
      SELECT status, workbook_asset_key, template_version_id
      FROM imports WHERE id = ?
    `).get(result.id)).toEqual({
      status: "ready",
      workbook_asset_key: winnerKey,
      template_version_id: result.templateVersionId,
    });
    expect(database.prepare(`
      SELECT source_asset_key FROM template_versions WHERE id = ?
    `).get(result.templateVersionId)).toEqual({ source_asset_key: winnerKey });
    expect(database.prepare(`
      SELECT status, import_id FROM assets WHERE id = 'fabublox-race-winner'
    `).get()).toEqual({ status: "ready", import_id: null });
    expect(deletedKeys.some((key) => key.includes("/source/race.xlsx"))).toBe(false);
    expect(deletedKeys).not.toContain(winnerKey);
    expect(database.prepare(`
      SELECT COUNT(*) AS count FROM imports WHERE status = 'failed'
    `).get()).toEqual({ count: 0 });
    database.close();
  });

  it("recovers a committed finalization after its D1 response is lost", async () => {
    const database = referenceTestDatabase();
    const workbookBytes = Uint8Array.from([80, 75, 3, 4, 41, 42, 43, 44]);
    const workbookBuffer = workbookBytes.buffer.slice(
      workbookBytes.byteOffset,
      workbookBytes.byteOffset + workbookBytes.byteLength,
    ) as ArrayBuffer;
    const workbookSha = await sha256Hex(workbookBuffer);
    const stored = new Map<string, Uint8Array>();
    const deletedKeys: string[] = [];
    let finalizationCommittedResolve!: () => void;
    const finalizationCommitted = new Promise<void>((resolve) => {
      finalizationCommittedResolve = resolve;
    });
    let releaseLostResponse!: () => void;
    const lostResponseRelease = new Promise<void>((resolve) => {
      releaseLostResponse = resolve;
    });
    let injected = false;
    const d1 = new HookedD1Database(
      database,
      undefined,
      undefined,
      async (statements) => {
        if (injected || !statements.some((statement) =>
          statement.sql.includes("SET status = 'ready'")
          && statement.sql.includes('finalization_id'))) return;
        injected = true;
        finalizationCommittedResolve();
        await lostResponseRelease;
        throw new Error('injected D1 response loss after committed finalization');
      },
    );
    const put = vi.fn(async (key: string, value: unknown) => {
      stored.set(key, new Uint8Array(await new Response(value as BodyInit).arrayBuffer()));
    });
    const remove = vi.fn(async (key: string) => {
      deletedKeys.push(key);
      stored.delete(key);
    });
    const head = vi.fn(async (key: string) => {
      const bytes = stored.get(key);
      return bytes ? r2Object(bytes) : null;
    });
    const get = vi.fn(async (key: string) => {
      const bytes = stored.get(key);
      return bytes ? r2Object(bytes, 'image/png') : null;
    });
    const env = {
      AUTH_MODE: 'disabled',
      R2_BOOTSTRAP_NAMESPACE: IMPORT_NAMESPACE,
      DB: d1 as unknown as D1Database,
      ASSETS: {
        put,
        delete: remove,
        head,
        get,
        list: vi.fn(async () => ({ objects: [], truncated: false })),
      } as unknown as R2Bucket,
    } satisfies Env;
    const manifest = {
      schemaVersion: 2,
      title: 'Committed finalization recovery',
      source: {
        fileName: 'committed.xlsx',
        fileSha256: workbookSha,
        sheetName: 'Process',
      },
      initialSubstrateStep: null,
      steps: [{
        localId: 'step-1',
        sourceRow: 2,
        position: 0,
        stepNumber: '1',
        sectionName: null,
        name: 'Growth',
        toolName: null,
        parametersText: null,
        commentsText: null,
        imageIds: [],
        rawCells: {},
      }],
      images: [],
      initialStateImageIds: [],
      warnings: [],
    };
    const form = new FormData();
    form.set('workbook', new File([workbookBytes], 'committed.xlsx', {
      type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
    }));
    form.set('manifest', new File([JSON.stringify(manifest)], 'manifest.json', {
      type: 'application/json',
    }));

    const importResponsePromise = worker.fetch(new Request(
      'https://app.test/api/imports/fabublox',
      { headers: { "X-Import-Request-Id": crypto.randomUUID() }, method: 'POST', body: form },
    ), env, executionContext);
    await finalizationCommitted;

    const published = database.prepare(`
      SELECT a.id, a.r2_key
      FROM assets a
      JOIN imports i ON i.id = a.import_id
      WHERE i.status = 'ready' AND a.status = 'ready' AND a.sha256 = ?
    `).get(workbookSha) as { id: string; r2_key: string };
    const concurrent = await worker.fetch(new Request(
      'https://app.test/api/assets',
      {
        method: 'POST',
        headers: {
          "x-upload-request-id": crypto.randomUUID(),
          'content-type': 'image/png',
          'x-filename': 'concurrent.png',
        },
        body: workbookBytes,
      },
    ), env, executionContext);
    expect(concurrent.status).toBe(200);
    expect(await concurrent.json()).toEqual({
      id: published.id,
      key: published.r2_key,
      deduplicated: true,
    });
    expect((await worker.fetch(new Request(
      `https://app.test/api/assets/${published.r2_key}`,
    ), env, executionContext)).status).toBe(200);

    releaseLostResponse();
    const recovered = await importResponsePromise;
    expect(recovered.status).toBe(201);
    expect(deletedKeys).not.toContain(published.r2_key);
    expect(database.prepare(`
      SELECT status, finalization_id IS NOT NULL AS finalized
      FROM imports WHERE id = (SELECT import_id FROM assets WHERE id = ?)
    `).get(published.id)).toEqual({ status: 'ready', finalized: 1 });
    expect((await worker.fetch(new Request(
      `https://app.test/api/assets/${published.r2_key}`,
    ), env, executionContext)).status).toBe(200);
    database.close();
  });

  // Includes fresh schema migrations and the full publication/failure fixture.
  it("does not publish a pending import asset before a later metadata failure", async () => {
    const database = referenceTestDatabase();
    const workbookBytes = Uint8Array.from([80, 75, 3, 4, 91, 92, 93, 94]);
    const workbookBuffer = workbookBytes.buffer.slice(
      workbookBytes.byteOffset,
      workbookBytes.byteOffset + workbookBytes.byteLength,
    ) as ArrayBuffer;
    const workbookSha = await sha256Hex(workbookBuffer);
    const stored = new Map<string, Uint8Array>();
    const deletedKeys: string[] = [];
    let metadataReachedResolve!: () => void;
    const metadataReached = new Promise<void>((resolve) => {
      metadataReachedResolve = resolve;
    });
    let releaseMetadata!: () => void;
    const metadataRelease = new Promise<void>((resolve) => {
      releaseMetadata = resolve;
    });
    let blocked = false;
    const d1 = new HookedD1Database(database, undefined, async (statements) => {
      if (blocked || !statements.some((statement) =>
        statement.sql.includes('UPDATE imports SET template_version_id'))) return;
      blocked = true;
      metadataReachedResolve();
      await metadataRelease;
      throw new Error('injected FabuBlox metadata failure');
    });
    const put = vi.fn(async (key: string, value: unknown) => {
      stored.set(key, new Uint8Array(await new Response(value as BodyInit).arrayBuffer()));
    });
    const remove = vi.fn(async (key: string) => {
      deletedKeys.push(key);
      stored.delete(key);
    });
    const head = vi.fn(async (key: string) => {
      const bytes = stored.get(key);
      return bytes ? r2Object(bytes) : null;
    });
    const get = vi.fn(async (key: string) => {
      const bytes = stored.get(key);
      return bytes ? r2Object(bytes) : null;
    });
    const env = {
      AUTH_MODE: 'disabled',
      R2_BOOTSTRAP_NAMESPACE: IMPORT_NAMESPACE,
      DB: d1 as unknown as D1Database,
      ASSETS: {
        put,
        delete: remove,
        head,
        get,
        list: vi.fn(async () => ({ objects: [], truncated: false })),
      } as unknown as R2Bucket,
    } satisfies Env;
    const manifest = {
      schemaVersion: 2,
      title: 'Pending import isolation',
      source: {
        fileName: 'pending.xlsx',
        fileSha256: workbookSha,
        sheetName: 'Process',
      },
      initialSubstrateStep: null,
      steps: [{
        localId: 'step-1',
        sourceRow: 2,
        position: 0,
        stepNumber: '1',
        sectionName: null,
        name: 'Etch',
        toolName: null,
        parametersText: null,
        commentsText: null,
        imageIds: [],
        rawCells: {},
      }],
      images: [],
      initialStateImageIds: [],
      warnings: [],
    };
    const form = new FormData();
    form.set('workbook', new File([workbookBytes], 'pending.xlsx', {
      type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
    }));
    form.set('manifest', new File([JSON.stringify(manifest)], 'manifest.json', {
      type: 'application/json',
    }));

    const importResponsePromise = worker.fetch(new Request(
      'https://app.test/api/imports/fabublox',
      { headers: { "X-Import-Request-Id": crypto.randomUUID() }, method: 'POST', body: form },
    ), env, executionContext);
    await metadataReached;
    const pendingImport = database.prepare(`
      SELECT id FROM imports WHERE status = 'pending' ORDER BY created_at DESC LIMIT 1
    `).get() as { id: string };
    const pendingAsset = database.prepare(`
      SELECT id, r2_key FROM assets
      WHERE import_id = ? AND sha256 = ? AND status = 'pending'
    `).get(pendingImport.id, workbookSha) as { id: string; r2_key: string };

    const verificationReadCount = get.mock.calls.length;
    expect(verificationReadCount).toBeGreaterThan(0);
    const liveBeforeFailure = await worker.fetch(new Request(
      `https://app.test/api/assets/${pendingAsset.r2_key}`,
    ), env, executionContext);
    expect(liveBeforeFailure.status).toBe(404);
    expect(get).toHaveBeenCalledTimes(verificationReadCount);

    const putCountBeforeConcurrent = put.mock.calls.length;
    const concurrent = await worker.fetch(new Request(
      'https://app.test/api/assets',
      {
        method: 'POST',
        headers: {
          "x-upload-request-id": crypto.randomUUID(),
          'content-type': 'image/png',
          'x-filename': 'concurrent.png',
        },
        body: workbookBytes,
      },
    ), env, executionContext);
    expect(concurrent.status).toBe(503);
    expect(await concurrent.json()).toMatchObject({
      error: expect.stringContaining('pending FabuBlox import'),
    });
    expect(put).toHaveBeenCalledTimes(putCountBeforeConcurrent);

    releaseMetadata();
    const failedImport = await importResponsePromise;
    expect(failedImport.status).toBe(500);
    expect(database.prepare(`
      SELECT status FROM imports WHERE id = ?
    `).get(pendingImport.id)).toEqual({ status: 'failed' });
    expect(database.prepare(`
      SELECT status, sha256 FROM assets WHERE id = ?
    `).get(pendingAsset.id)).toEqual({ status: 'failed', sha256: null });
    expect(deletedKeys).not.toContain(pendingAsset.r2_key);
    expect(stored.has(pendingAsset.r2_key)).toBe(true);
    expect(database.prepare(`
      SELECT state FROM blob_gc_ledger
      WHERE store_kind = 'r2' AND provider = 'r2' AND object_key = ?
    `).get(pendingAsset.r2_key)).toEqual({ state: 'orphaned' });

    const liveAfterFailure = await worker.fetch(new Request(
      `https://app.test/api/assets/${pendingAsset.r2_key}`,
    ), env, executionContext);
    expect(liveAfterFailure.status).toBe(404);
    database.close();
  }, 15_000);

  it("keeps staged revisions private and rebuilds image relationships after finalization failure and retry", async () => {
    const database = referenceTestDatabase();
    const workbookBytes = Uint8Array.from([80, 75, 3, 4, 140, 141, 142, 143]);
    const imageBytes = Uint8Array.from([137, 80, 78, 71, 13, 10, 26, 10, 44, 45, 46]);
    const workbookBuffer = workbookBytes.buffer.slice(
      workbookBytes.byteOffset,
      workbookBytes.byteOffset + workbookBytes.byteLength,
    ) as ArrayBuffer;
    const imageBuffer = imageBytes.buffer.slice(
      imageBytes.byteOffset,
      imageBytes.byteOffset + imageBytes.byteLength,
    ) as ArrayBuffer;
    const workbookSha = await sha256Hex(workbookBuffer);
    const imageSha = await sha256Hex(imageBuffer);
    const title = "Atomic publication retry regression";
    const stored = new Map<string, Uint8Array>();
    const deletedKeys: string[] = [];

    let finalizationReachedResolve!: () => void;
    const finalizationReached = new Promise<void>((resolve) => {
      finalizationReachedResolve = resolve;
    });
    let releaseFinalization!: () => void;
    const finalizationRelease = new Promise<void>((resolve) => {
      releaseFinalization = resolve;
    });
    let failFinalization = true;
    const d1 = new HookedD1Database(database, undefined, async (statements) => {
      if (!failFinalization || !statements.some((statement) =>
        statement.sql.includes("SET status = 'ready'")
        && statement.sql.includes("finalization_id"))) return;
      failFinalization = false;
      finalizationReachedResolve();
      await finalizationRelease;
      throw new Error("injected FabuBlox finalization failure before commit");
    });

    const put = vi.fn(async (key: string, value: unknown) => {
      stored.set(key, new Uint8Array(await new Response(value as BodyInit).arrayBuffer()));
    });
    const remove = vi.fn(async (key: string) => {
      deletedKeys.push(key);
      stored.delete(key);
    });
    const head = vi.fn(async (key: string) => {
      const bytes = stored.get(key);
      return bytes ? r2Object(bytes) : null;
    });
    const get = vi.fn(async (key: string) => {
      const bytes = stored.get(key);
      return bytes ? r2Object(bytes, key.endsWith(".png") ? "image/png" : "application/octet-stream") : null;
    });
    const env = {
      AUTH_MODE: "disabled",
      R2_BOOTSTRAP_NAMESPACE: IMPORT_NAMESPACE,
      DB: d1 as unknown as D1Database,
      ASSETS: {
        put,
        delete: remove,
        head,
        get,
        list: vi.fn(async () => ({ objects: [], truncated: false })),
      } as unknown as R2Bucket,
    } satisfies Env;

    const manifest = {
      schemaVersion: 2,
      title,
      source: {
        fileName: "atomic-publication.xlsx",
        fileSha256: workbookSha,
        sheetName: "Process",
      },
      initialSubstrateStep: null,
      steps: [{
        localId: "step-1",
        sourceRow: 2,
        position: 0,
        stepNumber: "1",
        sectionName: null,
        name: "Image-bearing growth",
        toolName: null,
        parametersText: null,
        commentsText: null,
        imageIds: ["image-1"],
        rawCells: {},
      }],
      images: [{
        localId: "image-1",
        sourcePart: "xl/media/image1.png",
        mimeType: "image/png",
        assignedStepLocalId: "step-1",
        anchor: {},
      }],
      initialStateImageIds: [],
      warnings: [],
    };
    const importForm = () => {
      const form = new FormData();
      form.set("workbook", new File([workbookBytes], "atomic-publication.xlsx", {
        type: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
      }));
      form.set("manifest", new File([JSON.stringify(manifest)], "manifest.json", {
        type: "application/json",
      }));
      form.set("image:image-1", new File([imageBytes], "state.png", { type: "image/png" }));
      return form;
    };

    const firstImportPromise = worker.fetch(new Request(
      "https://app.test/api/imports/fabublox",
      { headers: { "X-Import-Request-Id": crypto.randomUUID() }, method: "POST", body: importForm() },
    ), env, executionContext);
    await finalizationReached;

    const pending = database.prepare(`
      SELECT id, template_version_id
      FROM imports
      WHERE status = 'pending' AND template_version_id IS NOT NULL
      ORDER BY created_at DESC LIMIT 1
    `).get() as { id: string; template_version_id: string };
    const pendingTemplate = database.prepare(`
      SELECT tv.id, ts.expected_state_hash
      FROM template_versions tv
      JOIN template_steps ts ON ts.template_version_id = tv.id
      WHERE tv.id = ?
    `).get(pending.template_version_id) as { id: string; expected_state_hash: string };
    const pendingImage = database.prepare(`
      SELECT id, r2_key
      FROM assets
      WHERE import_id = ? AND sha256 = ? AND status = 'pending'
    `).get(pending.id, imageSha) as { id: string; r2_key: string };

    const pendingSearch = await worker.fetch(new Request(
      "https://app.test/api/references/search",
      {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ query: title, types: ["recipe_revision"] }),
      },
    ), env, executionContext);
    expect(pendingSearch.status).toBe(200);
    expect((await pendingSearch.json() as {
      results: Array<{ target: { id: string } }>;
    }).results.some((result) => result.target.id === pending.template_version_id)).toBe(false);

    const pendingResolve = await worker.fetch(new Request(
      "https://app.test/api/references/resolve",
      {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ targets: [{ type: "recipe_revision", id: pending.template_version_id }] }),
      },
    ), env, executionContext);
    expect(pendingResolve.status).toBe(200);
    expect((await pendingResolve.json() as {
      results: Array<{ resolution: string }>;
    }).results[0]?.resolution).not.toBe("resolved");

    expect((await worker.fetch(new Request(
      `https://app.test/api/templates/${pending.template_version_id}`,
    ), env, executionContext)).status).toBe(404);
    expect((await worker.fetch(new Request(
      `https://app.test/api/templates/${pending.template_version_id}/clone`,
      { method: "POST" },
    ), env, executionContext)).status).toBe(404);
    expect((await worker.fetch(new Request(
      `https://app.test/api/templates/${pending.template_version_id}`,
      {
        method: "PATCH",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ name: `${title} changed`, version: 1 }),
      },
    ), env, executionContext)).status).toBe(404);

    expect(() => database.prepare(`
      UPDATE template_versions SET name = name WHERE id = ?
    `).run(pending.template_version_id)).toThrow("template version is not published");
    expect(() => database.prepare(`
      INSERT INTO state_representation_assets (state_hash, asset_id, position)
      VALUES (?, ?, 0)
    `).run(pendingTemplate.expected_state_hash, pendingImage.id))
      .toThrow("asset owning import is not ready");

    releaseFinalization();
    const firstImport = await firstImportPromise;
    expect(firstImport.status).toBe(500);

    expect(database.prepare(`
      SELECT status, template_version_id FROM imports WHERE id = ?
    `).get(pending.id)).toEqual({
      status: "failed",
      template_version_id: pending.template_version_id,
    });
    expect(database.prepare(`
      SELECT archived_at IS NOT NULL AS archived,
             deleted_at IS NOT NULL AS deleted,
             source_asset_key, initial_state_hash
      FROM template_versions WHERE id = ?
    `).get(pending.template_version_id)).toEqual({
      archived: 1,
      deleted: 1,
      source_asset_key: null,
      initial_state_hash: null,
    });
    expect(database.prepare(`
      SELECT COUNT(*) AS count FROM template_steps WHERE template_version_id = ?
    `).get(pending.template_version_id)).toEqual({ count: 0 });

    const failedAssets = database.prepare(`
      SELECT id, r2_key, status, sha256
      FROM assets WHERE import_id = ? ORDER BY r2_key
    `).all(pending.id) as Array<{
      id: string; r2_key: string; status: string; sha256: string | null;
    }>;
    expect(failedAssets).toHaveLength(3);
    expect(failedAssets.every((asset) => asset.status === "failed" && asset.sha256 === null)).toBe(true);
    expect(database.prepare(`
      SELECT COUNT(*) AS count
      FROM state_representation_assets
      WHERE asset_id IN (SELECT id FROM assets WHERE import_id = ?)
    `).get(pending.id)).toEqual({ count: 0 });
    expect(database.prepare(`
      SELECT COUNT(*) AS count
      FROM blob_retention_edges
      WHERE store_kind = 'r2' AND provider = 'r2'
        AND object_key IN (SELECT r2_key FROM assets WHERE import_id = ?)
    `).get(pending.id)).toEqual({ count: 0 });
    expect(database.prepare(`
      SELECT COUNT(*) AS count
      FROM blob_gc_ledger
      WHERE store_kind = 'r2' AND provider = 'r2'
        AND object_key IN (SELECT r2_key FROM assets WHERE import_id = ?)
        AND state = 'orphaned'
    `).get(pending.id)).toEqual({ count: 3 });
    expect(failedAssets.every((asset) => stored.has(asset.r2_key))).toBe(true);

    const retry = await worker.fetch(new Request(
      "https://app.test/api/imports/fabublox",
      { headers: { "X-Import-Request-Id": crypto.randomUUID() }, method: "POST", body: importForm() },
    ), env, executionContext);
    expect(retry.status).toBe(201);
    const retried = await retry.json() as { id: string; templateVersionId: string; version: number };

    const detail = await worker.fetch(new Request(
      `https://app.test/api/templates/${retried.templateVersionId}`,
    ), env, executionContext);
    expect(detail.status).toBe(200);
    const detailBody = await detail.json() as {
      template: { steps: Array<{ imageKeys: string[] }> };
    };
    expect(detailBody.template.steps[0]?.imageKeys).toHaveLength(1);
    const readyImageKey = detailBody.template.steps[0]!.imageKeys[0]!;
    expect(stored.has(readyImageKey)).toBe(true);

    const readyRelationship = database.prepare(`
      SELECT a.id AS asset_id, a.r2_key, ts.expected_state_hash
      FROM template_steps ts
      JOIN state_representation_assets sra ON sra.state_hash = ts.expected_state_hash
      JOIN assets a ON a.id = sra.asset_id
      JOIN imports i ON i.id = a.import_id
      WHERE ts.template_version_id = ? AND a.sha256 = ?
        AND a.status = 'ready' AND i.status = 'ready'
    `).get(retried.templateVersionId, imageSha) as {
      asset_id: string; r2_key: string; expected_state_hash: string;
    };
    expect(readyRelationship.r2_key).toBe(readyImageKey);
    expect(database.prepare(`
      SELECT COUNT(*) AS count FROM blob_retention_edges
      WHERE store_kind = 'r2' AND provider = 'r2' AND object_key = ?
    `).get(readyImageKey)).toEqual({ count: 1 });

    const readySearch = await worker.fetch(new Request(
      "https://app.test/api/references/search",
      {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ query: title, types: ["recipe_revision"] }),
      },
    ), env, executionContext);
    expect(readySearch.status).toBe(200);
    expect((await readySearch.json() as {
      results: Array<{ target: { id: string }; resolution: { resolution: string } }>;
    }).results).toEqual(expect.arrayContaining([
      expect.objectContaining({
        target: { type: "recipe_revision", id: retried.templateVersionId },
        resolution: expect.objectContaining({ resolution: "resolved" }),
      }),
    ]));

    const future = new Date(Date.now() + 8 * 24 * 60 * 60 * 1_000);
    const gc = await runBlobGarbageCollection(env, future);
    expect(gc.failures).toBe(0);
    for (const asset of failedAssets) {
      expect(deletedKeys).toContain(asset.r2_key);
      expect(stored.has(asset.r2_key)).toBe(false);
      expect(database.prepare(`
        SELECT state FROM blob_gc_ledger
        WHERE store_kind = 'r2' AND provider = 'r2' AND object_key = ?
      `).get(asset.r2_key)).toEqual({ state: "deleted" });
    }
    expect(deletedKeys).not.toContain(readyImageKey);
    expect(stored.has(readyImageKey)).toBe(true);
    expect((await worker.fetch(new Request(
      `https://app.test/api/templates/${retried.templateVersionId}`,
    ), env, executionContext)).status).toBe(200);
    database.close();
    // Full-schema staging, rollback, retry and GC exceed the default on constrained builders.
  }, 15_000);

});

describe("FabuBlox verified byte publication", () => {
  const workbookBytes = Uint8Array.from([80, 75, 3, 4, 21, 22, 23, 24]);

  async function importForm(imageCount = 0) {
    const workbookSha = await sha256Hex(workbookBytes.buffer as ArrayBuffer);
    const images = Array.from({ length: imageCount }, (_, index) => ({
      localId: `image-${index}`,
      sourcePart: `xl/media/image${index}.png`,
      mimeType: "image/png",
      assignedStepLocalId: "step-1",
      anchor: {},
    }));
    const manifest = {
      schemaVersion: 2,
      title: "Verified import bytes",
      source: { fileName: "verified.xlsx", fileSha256: workbookSha, sheetName: "Process" },
      initialSubstrateStep: null,
      steps: [{
        localId: "step-1", sourceRow: 2, position: 0, stepNumber: "1",
        sectionName: null, name: "Etch", toolName: null, parametersText: null,
        commentsText: null, imageIds: images.map((image) => image.localId), rawCells: {},
      }],
      images,
      initialStateImageIds: [],
      warnings: [],
    };
    const form = new FormData();
    form.set("workbook", new File([workbookBytes], "verified.xlsx"));
    form.set("manifest", new File([JSON.stringify(manifest)], "manifest.json", {
      type: "application/json",
    }));
    images.forEach((image, index) => {
      form.set(`image:${image.localId}`, new File([
        Uint8Array.from([137, 80, 78, 71, 13, 10, 26, 10, index]),
      ], `${image.localId}.png`, { type: "image/png" }));
    });
    return { form, workbookSha };
  }

  function storageFixture(database: DatabaseSync, options: {
    databaseAdapter?: D1Database;
    stored?: Map<string, Uint8Array>;
    failure?: "hash" | "size" | "missing" | "read" | "stream" | "lost_put";
  } = {}) {
    const stored = options.stored ?? new Map<string, Uint8Array>();
    const stagedCandidates = new Map<string, Record<string, unknown>>();
    let acceptedImport: Record<string, unknown> | undefined;
    let writesInFlight = 0;
    let maxWritesInFlight = 0;
    const put = vi.fn(async (key: string, value: unknown) => {
      // Provider writes cannot begin before the import owns a durable candidate.
      expect(database.prepare(`
        SELECT a.status AS asset_status, i.status AS import_status
        FROM assets a JOIN imports i ON i.id = a.import_id WHERE a.r2_key = ?
      `).get(key)).toEqual({ asset_status: "pending", import_status: "pending" });
      stagedCandidates.set(key, database.prepare("SELECT * FROM assets WHERE r2_key = ?").get(key)!);
      acceptedImport ??= database.prepare(`SELECT * FROM imports
        WHERE id = (SELECT import_id FROM assets WHERE r2_key = ?)`).get(key);
      writesInFlight += 1;
      maxWritesInFlight = Math.max(maxWritesInFlight, writesInFlight);
      try {
        const bytes = new Uint8Array(await new Response(value as BodyInit).arrayBuffer());
        stored.set(key, bytes);
        if (options.failure === "lost_put" && key.includes("/source/")) {
          throw new Error("secret provider acknowledgement was lost");
        }
      } finally {
        writesInFlight -= 1;
      }
    });
    const get = vi.fn(async (key: string) => {
      const bytes = stored.get(key);
      if (!bytes) return null;
      if (key.includes("/source/")) {
        if (options.failure === "missing") return null;
        if (options.failure === "read") throw new Error("secret provider GET failure");
        if (options.failure === "hash") {
          const changed = bytes.slice();
          changed[0] ^= 1;
          return r2Object(changed);
        }
        if (options.failure === "size") return r2Object(bytes.subarray(1));
        if (options.failure === "stream") {
          let pulled = false;
          return {
            ...r2Object(bytes),
            body: new ReadableStream<Uint8Array>({
              pull(controller) {
                if (!pulled) {
                  pulled = true;
                  controller.enqueue(bytes);
                } else {
                  controller.error(new Error("secret provider trailing stream failure"));
                }
              },
            }),
          };
        }
      }
      return r2Object(bytes);
    });
    const remove = vi.fn(async (key: string) => { stored.delete(key); });
    const env = {
      AUTH_MODE: "disabled",
      R2_BOOTSTRAP_NAMESPACE: IMPORT_NAMESPACE,
      DB: options.databaseAdapter ?? new SqliteD1Database(database) as unknown as D1Database,
      ASSETS: {
        put, get, delete: remove,
        head: vi.fn(async (key: string) => {
          const bytes = stored.get(key);
          return bytes ? r2Object(bytes) : null;
        }),
        list: vi.fn(async () => ({ objects: [], truncated: false })),
      } as unknown as R2Bucket,
    } satisfies Env;
    return { env, stored, put, get, remove, stagedCandidates,
      acceptedImport: () => acceptedImport, maxWrites: () => maxWritesInFlight };
  }

  it("verifies workbook, manifest and images before guarded publication with at most five writes in flight", async () => {
    const database = referenceTestDatabase();
    const fixture = storageFixture(database);
    const { form } = await importForm(6);
    const response = await worker.fetch(new Request("https://app.test/api/imports/fabublox", {
      headers: { "X-Import-Request-Id": crypto.randomUUID() }, method: "POST", body: form,
    }), fixture.env, executionContext);
    expect(response.status).toBe(201);
    expect(fixture.put).toHaveBeenCalledTimes(8);
    expect(fixture.get).toHaveBeenCalledTimes(8);
    expect(fixture.maxWrites()).toBeGreaterThan(1);
    expect(fixture.maxWrites()).toBeLessThanOrEqual(5);
    expect(database.prepare("SELECT COUNT(*) AS count FROM assets WHERE status = 'ready'").get())
      .toEqual({ count: 8 });
    expect(database.prepare("SELECT COUNT(*) AS count FROM imports WHERE status = 'ready'").get())
      .toEqual({ count: 1 });
    expect(fixture.remove).not.toHaveBeenCalled();
    database.close();
  });

  // Each failure variant includes fresh schema migrations and complete byte checks.
  it.each(["size", "missing", "lost_put"] as const)(
    "keeps %s destination failures unpublished and queues owned candidates without deleting or replaying bytes",
    async (failure) => {
      const database = referenceTestDatabase();
      const fixture = storageFixture(database, { failure });
      const { form } = await importForm();
      const response = await worker.fetch(new Request("https://app.test/api/imports/fabublox", {
        headers: { "X-Import-Request-Id": crypto.randomUUID() }, method: "POST", body: form,
      }), fixture.env, executionContext);
      expect(response.status).toBe(503);
      expect(await response.text()).not.toContain("secret provider");
      expect(database.prepare("SELECT status FROM imports").all()).toEqual([{ status: "failed" }]);
      expect(database.prepare("SELECT COUNT(*) AS count FROM template_versions WHERE name = 'Verified import bytes'").get()).toEqual({ count: 0 });
      const candidates = database.prepare("SELECT r2_key, status, sha256 FROM assets").all() as Array<{
        r2_key: string; status: string; sha256: string | null;
      }>;
      expect(candidates).toHaveLength(2);
      for (const candidate of candidates) {
        expect(candidate).toMatchObject({ status: "failed", sha256: null });
        expect(fixture.stored.has(candidate.r2_key)).toBe(true);
        expect(database.prepare("SELECT state FROM blob_gc_ledger WHERE object_key = ?")
          .get(candidate.r2_key)).toEqual({ state: "orphaned" });
        expect(fixture.put.mock.calls.filter(([key]) => key === candidate.r2_key)).toHaveLength(1);
      }
      const quarantined = database.prepare("SELECT object_key, reason FROM blob_integrity_quarantine").all();
      if (failure === "missing" || failure === "size") {
        expect(quarantined).toEqual([{
          object_key: candidates.find(candidate => candidate.r2_key.includes("/source/"))!.r2_key,
          reason: failure === "missing" ? "missing" : "size_mismatch",
        }]);
      } else {
        expect(quarantined).toEqual([]);
      }
      expect(fixture.remove).not.toHaveBeenCalled();
      database.close();
    },
    15_000,
  );

  it.each(["hash", "read", "stream"] as const)(
    "retains the accepted import and expected metadata after %s failure, then reconciles after provider repair without replay",
    async failure => {
      const database = referenceTestDatabase();
      const options: { failure?: typeof failure } = { failure };
      const fixture = storageFixture(database, options);
      const { form } = await importForm();
      const response = await worker.fetch(new Request("https://app.test/api/imports/fabublox", {
        headers: { "X-Import-Request-Id": crypto.randomUUID() }, method: "POST", body: form,
      }), fixture.env, executionContext);
      expect(response.status).toBe(503);
      expect(await response.text()).not.toContain("secret provider");
      const acceptedImport = fixture.acceptedImport()!;
      expect(acceptedImport).toMatchObject({ status: "pending", recovery_operation_id: null,
        finalization_id: null, completed_at: null, template_version_id: null });
      expect(typeof acceptedImport.operation_id).toBe("string");
      expect(typeof acceptedImport.lease_expires_at).toBe("string");
      expect(database.prepare("SELECT * FROM imports").all()).toEqual([acceptedImport]);
      const candidates = database.prepare("SELECT * FROM assets ORDER BY r2_key").all();
      const acceptedCandidates = [...fixture.stagedCandidates.values()]
        .sort((a, b) => String(a.r2_key).localeCompare(String(b.r2_key)));
      expect(candidates).toHaveLength(2);
      expect(candidates).toEqual(acceptedCandidates);
      for (const candidate of candidates) {
        const key = String(candidate.r2_key);
        expect(candidate).toMatchObject({ status: "pending", import_id: acceptedImport.id });
        const storedBytes = fixture.stored.get(key)!;
        expect(candidate.byte_size).toBe(storedBytes.byteLength);
        expect(candidate.sha256).toBe(await sha256Hex(storedBytes.buffer.slice(
          storedBytes.byteOffset, storedBytes.byteOffset + storedBytes.byteLength,
        ) as ArrayBuffer));
        expect(fixture.put.mock.calls.filter(([putKey]) => putKey === key)).toHaveLength(1);
      }
      expect(database.prepare("SELECT COUNT(*) AS count FROM template_versions WHERE name = 'Verified import bytes'").get())
        .toEqual({ count: 0 });
      expect(database.prepare("SELECT COUNT(*) AS count FROM blob_gc_ledger").get()).toEqual({ count: 0 });
      expect(database.prepare("SELECT COUNT(*) AS count FROM blob_integrity_quarantine").get()).toEqual({ count: 0 });
      expect(fixture.remove).not.toHaveBeenCalled();

      // These fixtures retain the correct uploaded bytes; repair removes the
      // failed/corrupt GET behavior. The ordinary expired-lease reaper must then
      // verify those exact bytes and converge through guarded cleanup.
      options.failure = undefined;
      const repaired = await reapStaleFabubloxImports(fixture.env,
        new Date(Date.parse(String(acceptedImport.lease_expires_at)) + 1));
      expect(repaired).toEqual({ staleImportsFailed: 1, staleImportAssetsReleased: 2,
        staleImportObjectsQueued: 2, staleImportRecoveryFailures: 0 });
      expect(database.prepare("SELECT status, operation_id, lease_expires_at FROM imports").all())
        .toEqual([{ status: "failed", operation_id: acceptedImport.operation_id, lease_expires_at: null }]);
      expect(database.prepare("SELECT recovery_operation_id FROM imports").get()!.recovery_operation_id).not.toBeNull();
      for (const candidate of candidates) {
        const key = String(candidate.r2_key);
        expect(database.prepare("SELECT status, sha256 FROM assets WHERE r2_key = ?").get(key))
          .toEqual({ status: "failed", sha256: null });
        expect(database.prepare("SELECT state FROM blob_gc_ledger WHERE object_key = ?").get(key))
          .toEqual({ state: "orphaned" });
        expect(fixture.stored.has(key)).toBe(true);
        expect(fixture.put.mock.calls.filter(([putKey]) => putKey === key)).toHaveLength(1);
      }
      expect(fixture.put).toHaveBeenCalledTimes(2);
      expect(fixture.remove).not.toHaveBeenCalled();
      expect(database.prepare("SELECT COUNT(*) AS count FROM blob_integrity_quarantine").get()).toEqual({ count: 0 });
      expect(database.prepare("SELECT COUNT(*) AS count FROM template_versions WHERE name = 'Verified import bytes'").get())
        .toEqual({ count: 0 });
      database.close();
    },
  );

  it.each(["initial", "registration_race"] as const)(
    "rejects a same-size corrupt %s winner without changing or deleting the historical object",
    async (stage) => {
      const database = referenceTestDatabase();
      const { form, workbookSha } = await importForm();
      const key = "historical/claimed-workbook.xlsx";
      const changedBytes = workbookBytes.slice();
      changedBytes[0] ^= 1;
      const stored = new Map([[key, changedBytes]]);
      const insertWinner = () => database.prepare(`
        INSERT INTO assets (
          id, r2_key, original_name, mime_type, byte_size,
          status, actor_email, created_at, sha256
        ) VALUES ('corrupt-import-winner', ?, 'claimed.xlsx', 'application/octet-stream', ?,
                  'ready', 'owner@example.com', ?, ?)
      `).run(key, workbookBytes.byteLength, NOW, workbookSha);
      let injected = false;
      const adapter = new HookedD1Database(database, (query, bindings) => {
        if (stage !== "registration_race" || injected
          || !/^\s*INSERT INTO assets\b/i.test(query) || bindings.at(-1) !== workbookSha) return;
        injected = true;
        insertWinner();
      });
      if (stage === "initial") insertWinner();
      const fixture = storageFixture(database, {
        stored, databaseAdapter: adapter as unknown as D1Database,
      });
      const response = await worker.fetch(new Request("https://app.test/api/imports/fabublox", {
        headers: { "X-Import-Request-Id": crypto.randomUUID() }, method: "POST", body: form,
      }), fixture.env, executionContext);
      expect(response.status).toBe(503);
      expect(fixture.get).toHaveBeenCalledWith(key);
      expect(fixture.put).not.toHaveBeenCalled();
      expect(fixture.remove).not.toHaveBeenCalled();
      expect(database.prepare("SELECT status, sha256 FROM assets WHERE id = 'corrupt-import-winner'").get())
        .toEqual({ status: "ready", sha256: workbookSha });
      expect(database.prepare("SELECT COUNT(*) AS count FROM template_versions WHERE name = 'Verified import bytes'").get()).toEqual({ count: 0 });
      expect(database.prepare("SELECT COUNT(*) AS count FROM blob_integrity_quarantine").get()).toEqual({ count: 0 });
      expect(fixture.stored.get(key)).toEqual(changedBytes);
      database.close();
    },
  );
});

describe("ordinary asset registration reconciliation", () => {
  it("keeps its own committed upload when the ready-promotion response is lost", async () => {
    const database = referenceTestDatabase();
    const bytes = Uint8Array.from([137, 80, 78, 71, 21, 22, 23, 24]);
    const stored = new Map<string, Uint8Array>();
    const deletedKeys: string[] = [];
    let lostResponseInjected = false;
    const d1 = new HookedD1Database(
      database,
      undefined,
      undefined,
      undefined,
      (query) => {
        if (!lostResponseInjected
          && /UPDATE\s+assets\s+SET\s+status\s*=\s*'ready'/i.test(query)) {
          lostResponseInjected = true;
          throw new Error("injected committed asset ready-promotion response loss");
        }
      },
    );
    const put = vi.fn(async (key: string, value: unknown) => {
      if (!(value instanceof ArrayBuffer)) {
        throw new Error("Expected an ArrayBuffer upload");
      }
      stored.set(key, new Uint8Array(value.slice(0)));
    });
    const remove = vi.fn(async (key: string) => {
      deletedKeys.push(key);
      stored.delete(key);
    });
    const head = vi.fn(async (key: string) => {
      const value = stored.get(key);
      return value ? r2Object(value, "image/png") : null;
    });
    const get = vi.fn(async (key: string) => {
      const value = stored.get(key);
      return value ? r2Object(value, "image/png") : null;
    });
    const env = {
      AUTH_MODE: "disabled",
      R2_BOOTSTRAP_NAMESPACE: IMPORT_NAMESPACE,
      DB: d1 as unknown as D1Database,
      ASSETS: {
        put,
        delete: remove,
        head,
        get,
        list: vi.fn(async () => ({ objects: [], truncated: false })),
      } as unknown as R2Bucket,
    } satisfies Env;

    const response = await worker.fetch(new Request(
      "https://app.test/api/assets",
      {
        method: "POST",
        headers: {
          "x-upload-request-id": crypto.randomUUID(),
          "content-type": "image/png",
          "x-filename": "committed.png",
        },
        body: bytes,
      },
    ), env, executionContext);
    expect(response.status).toBe(201);
    const registered = await response.json() as {
      id: string;
      key: string;
      deduplicated: boolean;
    };
    expect(registered.deduplicated).toBe(false);
    expect(lostResponseInjected).toBe(true);
    expect(deletedKeys).not.toContain(registered.key);
    expect(stored.get(registered.key)).toEqual(bytes);
    expect(database.prepare(`
      SELECT id, r2_key, status
      FROM assets WHERE id = ?
    `).get(registered.id)).toEqual({
      id: registered.id,
      r2_key: registered.key,
      status: "ready",
    });

    const live = await worker.fetch(new Request(
      `https://app.test/api/assets/${registered.key}`,
    ), env, executionContext);
    expect(live.status).toBe(200);
    expect(new Uint8Array(await live.arrayBuffer())).toEqual(bytes);
    database.close();
  });
});
